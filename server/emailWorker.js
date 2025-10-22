import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';
import { handleWithRetry, logger } from '../src/utils/process.ts';

dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || '';
const FROM_EMAIL = process.env.SENDGRID_FROM || 'noreply@bookkeeping.asenaytech.com';

async function sendEmail({ to, subject, html }) {
  const attempt = async () => {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SENDGRID_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: FROM_EMAIL, name: 'i-Bookkeeper' },
        subject,
        content: [{ type: 'text/html', value: html }]
      })
    });
    if (!res.ok) throw new Error(`SendGrid error: ${await res.text()}`);
    return true;
  };
  const r = await handleWithRetry(attempt, { retries: 3, baseDelayMs: 1000 });
  if (!r.ok) throw new Error(r.error);
}

function renderTemplate(subject, body) {
  // Placeholder templating; expand to read HTML files or use stored templates
  return `<div style="font-family:Arial,sans-serif;padding:16px">
<h2>${subject}</h2>
<p>${body}</p>
<hr/>
<p style="font-size:12px;color:#888">i-Bookkeeper</p>
</div>`;
}

export async function processQueueOnce() {
  const { data: items } = await supabase
    .from('email_queue')
    .select('id,user_id,email,subject,body,retries,sent_at')
    .is('sent_at', null)
    .lt('retries', 3)
    .order('created_at', { ascending: true })
    .limit(20);
  for (const q of (items||[])) {
    try {
      const html = renderTemplate(q.subject || 'Notification', q.body || '');
      await sendEmail({ to: q.email, subject: q.subject || 'Notification', html });
      await supabase.from('email_queue').update({ sent_at: new Date().toISOString() }).eq('id', q.id);
      await supabase.from('email_logs').insert({ queue_id: q.id, status: 'sent' });
    } catch (e) {
      logger.error('email send failed', { queueId: q.id, error: String(e?.message || e) });
      await supabase.from('email_queue').update({ retries: (q.retries||0)+1 }).eq('id', q.id);
      await supabase.from('email_logs').insert({ queue_id: q.id, status: 'failed', error: e.message });
    }
  }
}

// Allow running standalone: node server/emailWorker.js
if (import.meta.url === `file://${process.argv[1]}`) {
  processQueueOnce().then(()=>{
    console.log('Email worker processed');
    process.exit(0);
  });
}
