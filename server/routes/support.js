import express from 'express';
import multer from 'multer';
import { handleWithRetry, logger } from '../utils/process.js';
import { z } from 'zod';

export default function registerSupportRoutes({ app, supabaseAdmin, storageBucket = 'support-attachments' }) {
  const router = express.Router();
  const upload = multer({ dest: 'uploads/' });

  function ok(data) { return { ok: true, ...data }; }
  function fail(message) { return { ok: false, error: message }; }

  function getBearer(req) {
    const auth = req.headers.authorization || '';
    const token = auth.replace('Bearer ', '');
    return token || null;
  }

  async function requireUser(req, res, next) {
    try {
      const token = getBearer(req);
      if (!token) return res.status(401).json(fail('Unauthorized'));
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      req.user = data.user;
      next();
    } catch (e) {
      return res.status(401).json(fail('Unauthorized'));
    }
  }

  async function isAdmin(user) {
    if (!user) return false;
    if ((user.email || '').toLowerCase() === 'henokasenay100@gmail.com') return true;
    const { data } = await supabaseAdmin.from('user_roles').select('role').eq('user_id', user.id);
    const roles = (data || []).map(r => r.role);
    return roles.includes('admin') || roles.includes('owner');
  }

  // Create ticket
  router.post('/tickets', requireUser, express.json(), async (req, res) => {
    try {
      const schema = z.object({
        subject: z.string().min(3),
        project_id: z.string().optional(),
        message: z.string().min(5),
        priority: z.enum(['low','normal','high','urgent']).optional().default('normal'),
        language: z.enum(['en','de']).optional().default('en')
      });
      const parsed = schema.safeParse(req.body||{});
      if (!parsed.success) return res.status(400).json(fail('Invalid payload'));
      const { subject, project_id, message, priority, language } = parsed.data;

      // Rate limit: max 5 tickets per last 24h
      const since = new Date(Date.now() - 24*60*60*1000).toISOString();
      const { count } = await supabaseAdmin
        .from('support_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', req.user.id)
        .gt('created_at', since);
      if ((count || 0) >= 5) {
        await logger.warn('ticket rate-limited', { reason: 'limit_exceeded' }, { userId: req.user.id, route: '/api/support/tickets' });
        return res.status(429).json(fail('Too many requests'));
      }
      const result = await handleWithRetry(async () => {
        const { data: profile } = await supabaseAdmin.from('profiles').select('id,email').eq('id', req.user.id).single();
        const { data: ins, error } = await supabaseAdmin
          .from('support_tickets')
          .insert({ company_id: req.user.id, user_id: req.user.id, email: profile?.email || req.user.email, subject, message, project_id: project_id || null, priority, language, source: 'web' })
          .select('id')
          .single();
        if (error) throw error;
        // Queue emails
        await supabaseAdmin.from('email_queue').insert([
          { user_id: req.user.id, email: profile?.email || req.user.email, subject: `We received your request — Ticket #${ins.id}`, body: 'Thanks for reaching out. Our team will get back to you shortly.' },
          { user_id: req.user.id, email: 'support@asenaytech.com', subject: `New Support Ticket #${ins.id}`, body: `${subject}\n\n${message}` },
        ]);
        return ins.id;
      }, { retries: 3, baseDelayMs: 1000 });
      if (!result.ok) return res.status(500).json(fail(result.error));
      return res.json(ok({ ticketId: result.data }));
    } catch (e) { await logger.error('[support] create error', { error: String(e?.message||e) }, { userId: req.user?.id, route: '/api/support/tickets' }); return res.status(500).json(fail('Server error')); }
  });

  // Upload attachments
  router.post('/tickets/:ticketId/attachments', requireUser, upload.array('files', 5), async (req, res) => {
    try {
      const ticketId = req.params.ticketId;
      const files = req.files || [];
      const allowed = ['image/png','image/jpeg','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      let total = 0;
      for (const f of files) {
        if (!allowed.includes(f.mimetype)) return res.status(400).json(fail('Invalid file type'));
        total += f.size;
      }
      if (total > 5*1024*1024) return res.status(400).json(fail('Attachments exceed 5MB total'));

      for (const f of files) {
        const op = async () => {
          const buf = await (await import('fs/promises')).readFile(f.path);
          const storagePath = `${req.user.id}/tickets/${ticketId}/${Date.now()}-${f.originalname}`;
          const { error: upErr } = await supabaseAdmin.storage.from(storageBucket).upload(storagePath, buf, { contentType: f.mimetype });
          if (upErr) throw upErr;
          await supabaseAdmin.from('support_attachments').insert({ ticket_id: ticketId, storage_path: storagePath, filename: f.originalname, content_type: f.mimetype, size: f.size, uploaded_by: req.user.id });
          await (await import('fs/promises')).unlink(f.path);
          return true;
        };
        const r = await handleWithRetry(op, { retries: 3, baseDelayMs: 1000 });
        if (!r.ok) throw new Error(r.error);
      }
      res.json(ok({ uploaded: files.length }));
    } catch (e) {
      await logger.error('[support] upload error', { error: String(e?.message||e) }, { userId: req.user?.id, route: '/api/support/tickets/:ticketId/attachments' });
      res.status(500).json(fail('Upload failed'));
    }
  });

  // User ticket list (with last message preview)
  router.get('/tickets', requireUser, async (req, res) => {
    try {
      const { data: rows } = await supabaseAdmin
        .from('support_tickets')
        .select('id,subject,status,priority,created_at')
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });

      const tickets = [];
      for (const tk of (rows || [])) {
        const { data: last } = await supabaseAdmin
          .from('support_messages')
          .select('body, created_at')
          .eq('ticket_id', tk.id)
          .order('created_at', { ascending: false })
          .limit(1);
        const lastMsg = (last && last[0]?.body) || '';
        tickets.push({ ...tk, last_message: lastMsg });
      }
      res.json(ok({ tickets }));
    } catch (e) { await logger.error('[support] list error', { error: String(e?.message||e) }, { userId: req.user?.id, route: '/api/support/tickets' }); res.status(500).json(fail('Server error')); }
  });

  // Ticket detail with signed attachment URLs
  router.get('/tickets/:ticketId', requireUser, async (req, res) => {
    try {
      const id = req.params.ticketId;
      const { data: ticket } = await supabaseAdmin.from('support_tickets').select('*').eq('id', id).single();
      if (!ticket || ticket.user_id !== req.user.id) return res.status(404).json(fail('Not found'));
      const { data: msgs } = await supabaseAdmin.from('support_messages').select('*').eq('ticket_id', id).order('created_at');
      const { data: atts } = await supabaseAdmin.from('support_attachments').select('*').eq('ticket_id', id);
      const links = [];
      for (const a of (atts||[])) {
        const { data: signed } = await supabaseAdmin.storage.from(storageBucket).createSignedUrl(a.storage_path, 1800);
        links.push({ ...a, url: signed?.signedUrl });
      }
      res.json(ok({ ticket, messages: msgs||[], attachments: links }));
    } catch (e) { await logger.error('[support] detail error', { error: String(e?.message||e) }, { userId: req.user?.id, route: '/api/support/tickets/:ticketId' }); res.status(500).json(fail('Server error')); }
  });

  // User post reply to ticket
  router.post('/tickets/:ticketId/messages', requireUser, express.json(), async (req, res) => {
    try {
      const id = req.params.ticketId;
      const { body } = req.body || {};
      if (!body || String(body).trim().length < 1) return res.status(400).json(fail('Invalid body'));
      // Ensure ticket belongs to user
      const { data: tk } = await supabaseAdmin.from('support_tickets').select('id,user_id,status').eq('id', id).single();
      if (!tk || tk.user_id !== req.user.id) return res.status(404).json(fail('Not found'));
      if (['resolved','closed'].includes(tk.status)) return res.status(400).json(fail('Ticket closed'));
      const r = await handleWithRetry(async () => {
        await supabaseAdmin.from('support_messages').insert({ ticket_id: id, user_id: req.user.id, body, is_internal: false });
        await supabaseAdmin.from('support_tickets').update({ updated_at: new Date().toISOString() }).eq('id', id);
        return true;
      }, { retries: 3, baseDelayMs: 1000 });
      if (!r.ok) return res.status(500).json(fail(r.error));
      res.json(ok({}));
    } catch (e) { await logger.error('[support] admin list error', { error: String(e?.message||e) }, { route: '/api/admin/support/tickets' }); res.status(500).json(fail('Server error')); }
  });

  // Admin routes
  router.get('/admin/tickets', async (req, res) => {
    try {
      const token = getBearer(req);
      const { data, error } = await supabaseAdmin.auth.getUser(token||'');
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      const admin = await isAdmin(data.user);
      if (!admin) return res.status(403).json(fail('Forbidden'));
      const { data: rows } = await supabaseAdmin.from('support_tickets').select('id,subject,email,status,priority,assigned_to,created_at');
      res.json(ok({ tickets: rows || [] }));
    } catch (e) { await logger.error('[support] admin detail error', { error: String(e?.message||e) }, { route: '/api/admin/support/tickets/:id' }); res.status(500).json(fail('Server error')); }
  });

  router.get('/admin/tickets/:id', async (req, res) => {
    try {
      const token = getBearer(req);
      const { data, error } = await supabaseAdmin.auth.getUser(token||'');
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      const admin = await isAdmin(data.user);
      if (!admin) return res.status(403).json(fail('Forbidden'));
      const id = req.params.id;
      const { data: ticket } = await supabaseAdmin.from('support_tickets').select('*').eq('id', id).single();
      const { data: msgs } = await supabaseAdmin.from('support_messages').select('*').eq('ticket_id', id).order('created_at');
      const { data: atts } = await supabaseAdmin.from('support_attachments').select('*').eq('ticket_id', id);
      const links = [];
      for (const a of (atts||[])) {
        const { data: signed } = await supabaseAdmin.storage.from(storageBucket).createSignedUrl(a.storage_path, 1800);
        links.push({ ...a, url: signed?.signedUrl });
      }
      res.json(ok({ ticket, messages: msgs||[], attachments: links }));
    } catch (e) { await logger.error('[support] admin reply error', { error: String(e?.message||e) }, { route: '/api/admin/support/tickets/:id/messages' }); res.status(500).json(fail('Server error')); }
  });

  router.post('/admin/tickets/:id/messages', express.json(), async (req, res) => {
    try {
      const token = getBearer(req);
      const { data, error } = await supabaseAdmin.auth.getUser(token||'');
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      const admin = await isAdmin(data.user);
      if (!admin) return res.status(403).json(fail('Forbidden'));
      const id = req.params.id;
      const { body, is_internal } = req.body || {};
      if (!body) return res.status(400).json(fail('Invalid body'));
      await supabaseAdmin.from('support_messages').insert({ ticket_id: id, user_id: null, body, is_internal: !!is_internal });
      if (!is_internal) {
        const { data: ticket } = await supabaseAdmin.from('support_tickets').select('email').eq('id', id).single();
        if (ticket?.email) await supabaseAdmin.from('email_queue').insert({ email: ticket.email, subject: `Update on ticket #${id}`, body });
      }
      res.json(ok({ ok: true }));
    } catch (e) { await logger.error('[support] admin patch error', { error: String(e?.message||e) }, { route: '/api/admin/support/tickets/:id' }); res.status(500).json(fail('Server error')); }
  });

  router.patch('/admin/tickets/:id', express.json(), async (req, res) => {
    try {
      const token = getBearer(req);
      const { data, error } = await supabaseAdmin.auth.getUser(token||'');
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      const admin = await isAdmin(data.user);
      if (!admin) return res.status(403).json(fail('Forbidden'));
      const id = req.params.id;
      const allowedStatus = ['open','in_progress','waiting','resolved','closed'];
      const allowedPrio = ['low','normal','high','urgent'];
      const patch = {};
      const { status, assigned_to, priority } = req.body || {};
      if (status && allowedStatus.includes(status)) patch.status = status;
      if (priority && allowedPrio.includes(priority)) patch.priority = priority;
      if (assigned_to) patch.assigned_to = assigned_to;
      await supabaseAdmin.from('support_tickets').update(patch).eq('id', id);
      res.json(ok({ ok: true }));
    } catch (e) { console.error(e); res.status(500).json(fail('Server error')); }
  });

  // Admin: upload attachments
  router.post('/admin/tickets/:id/attachments', upload.array('files', 5), async (req, res) => {
    try {
      const token = getBearer(req);
      const { data, error } = await supabaseAdmin.auth.getUser(token||'');
      if (error || !data?.user) return res.status(401).json(fail('Unauthorized'));
      const admin = await isAdmin(data.user);
      if (!admin) return res.status(403).json(fail('Forbidden'));

      const id = req.params.id;
      const files = req.files || [];
      const allowed = ['image/png','image/jpeg','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      let total = 0;
      for (const f of files) {
        if (!allowed.includes(f.mimetype)) return res.status(400).json(fail('Invalid file type'));
        total += f.size;
      }
      if (total > 5*1024*1024) return res.status(400).json(fail('Attachments exceed 5MB total'));

      for (const f of files) {
        const buf = await (await import('fs/promises')).readFile(f.path);
        const storagePath = `${data.user.id}/tickets/${id}/${Date.now()}-${f.originalname}`;
        const { error: upErr } = await supabaseAdmin.storage.from(storageBucket).upload(storagePath, buf, { contentType: f.mimetype });
        if (upErr) throw upErr;
        await supabaseAdmin.from('support_attachments').insert({ ticket_id: id, storage_path: storagePath, filename: f.originalname, content_type: f.mimetype, size: f.size, uploaded_by: data.user.id });
        await (await import('fs/promises')).unlink(f.path);
      }
      res.json(ok({ uploaded: files.length }));
    } catch (e) { console.error(e); res.status(500).json(fail('Upload failed')); }
  });

  app.use('/api/support', router);
}
