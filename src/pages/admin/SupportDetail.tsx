import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useI18n } from "@/hooks/useI18n";

export default function AdminSupportDetail() {
  const { id } = useParams();
  const [ticket, setTicket] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assignee, setAssignee] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const { locale } = useI18n();

  useEffect(()=>{ if (id) load(); }, [id]);

  const formatDate = (iso?: string) => { try { return new Date(iso||'').toLocaleString(locale||'en'); } catch { return iso||''; } };
  const statusBadge = (s: string) => <Badge variant={(s==='resolved'||s==='closed')? 'secondary':'default'} className="capitalize">{s?.replace('_',' ')}</Badge>;

  const load = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token; if (!token) return;
    const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/admin/tickets/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setTicket(json.ticket);
      setMessages(json.messages||[]);
      setAttachments(json.attachments||[]);
      setStatus(json.ticket?.status||'');
      setPriority(json.ticket?.priority||'');
      setAssignee(json.ticket?.assigned_to||'');
      setTimeout(()=>threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight }),0);
    }
  };

  const sendReply = async () => {
    if (!reply.trim()) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) throw new Error('Unauthorized');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/admin/tickets/${id}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: reply, is_internal: internal })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error||'Failed');
      setReply(""); setInternal(false);
      toast.success(t('support.reply_success'));
      await load();
    } catch(e:any) {
      toast.error(e.message || t('support.reply_error'));
    } finally { setSending(false); }
  };

  const updateTicket = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token; if (!token) return;
    const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/admin/tickets/${id}`, {
      method: 'PATCH', headers: { 'Content-Type':'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status, priority, assigned_to: assignee || null })
    });
    const json = await res.json();
    if (res.ok && json?.ok) { toast.success('Updated'); await load(); }
  };

  const uploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files||[]);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) throw new Error('Unauthorized');
      const form = new FormData(); files.forEach(f=>form.append('files', f));
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/admin/tickets/${id}/attachments`, { method:'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Upload failed');
      toast.success('Uploaded'); await load();
    } catch(e:any) { toast.error(e.message || 'Upload failed'); } finally { setUploading(false); }
  };

  if (!ticket) return <div className="p-6">Loading...</div>;

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle>{ticket.subject}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-sm">
            {statusBadge(ticket.status)}
            <Badge variant={(ticket.priority==='high'||ticket.priority==='urgent')?'destructive':'default'} className="capitalize">{ticket.priority}</Badge>
          </div>
          <div ref={threadRef} className="max-h-[60vh] overflow-auto space-y-2 pr-1">
            {messages.map((m:any)=> (
              <div key={m.id} className={`p-2 rounded border ${m.user_id? 'bg-background':'bg-muted'}`}>
                <div className="text-[10px] opacity-60 mb-1">{m.user_id? 'User':'Staff'} · {formatDate(m.created_at)} {m.is_internal && <em>(internal)</em>}</div>
                <div className="whitespace-pre-wrap text-sm">{m.body}</div>
              </div>
            ))}
            {attachments.length>0 && (
              <div className="pt-2 border-t mt-2">
                <div className="text-xs opacity-70 mb-1">Attachments</div>
                <div className="flex flex-col gap-1 text-xs">
                  {attachments.map((a:any)=> (
                    <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="underline">{a.filename}</a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs opacity-70">{t('support.reply_placeholder')}</label>
            <Textarea rows={4} value={reply} onChange={(e)=>setReply(e.target.value)} placeholder={t('support.reply_placeholder')} />
            <div className="flex items-center justify-between">
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={internal} onChange={(e)=>setInternal(e.target.checked)} /> {t('support.internal_note')}</label>
              <Button onClick={sendReply} disabled={sending}>{sending ? t('support.sending') : t('support.reply_send')}</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('support.ticket_metadata')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="text-sm space-y-1">
            <div><strong>Email:</strong> {ticket.email}</div>
            <div><strong>ID:</strong> {ticket.id}</div>
            <div><strong>{t('support.created_at')}:</strong> {formatDate(ticket.created_at)}</div>
            {ticket.closed_at && <div><strong>Closed:</strong> {formatDate(ticket.closed_at)}</div>}
            <div><strong>Source:</strong> {ticket.source}</div>
          </div>
          <div className="space-y-2">
            <label className="text-xs opacity-70">{t('support.update_status')}</label>
            <select value={status} onChange={(e)=>setStatus(e.target.value)} className="w-full border rounded px-3 py-2 bg-transparent">
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting">Waiting</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs opacity-70">{t('support.update_priority')}</label>
            <select value={priority} onChange={(e)=>setPriority(e.target.value)} className="w-full border rounded px-3 py-2 bg-transparent">
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs opacity-70">{t('support.update_assignee')}</label>
            <Input value={assignee} onChange={(e)=>setAssignee(e.target.value)} placeholder="user_id or email" />
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={updateTicket}>Save</Button>
          </div>
          <div className="space-y-2">
            <label className="text-xs opacity-70">{t('support.upload_attachment')}</label>
            <Input type="file" multiple onChange={uploadAttachment} disabled={uploading} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
