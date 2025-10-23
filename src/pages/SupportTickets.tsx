import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useI18n } from "@/hooks/useI18n";
import { Link } from "react-router-dom";

type Ticket = {
  id: string;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
  last_message?: string;
};

type Message = {
  id: string;
  ticket_id: string;
  user_id: string | null; // null means staff reply
  body: string;
  is_internal: boolean;
  created_at: string;
};

export default function SupportTickets() {
  const [userId, setUserId] = useState<string>("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [reply, setReply] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const { locale } = useI18n();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const uid = session?.user?.id || "";
      setUserId(uid);
      if (!uid) return;
      loadTickets();
    });
  }, []);

  const loadTickets = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/tickets`, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setTickets(json.tickets || []);
        if ((json.tickets || []).length > 0) selectTicket(json.tickets[0].id);
      }
    } catch (e) {}
  };

  const selectTicket = async (id: string) => {
    setActiveId(id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/tickets/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setMessages(json.messages || []);
        setAttachments(json.attachments || []);
        setTimeout(() => threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight }), 0);
      }
    } catch (e) {}
  };

  const activeTicket = useMemo(() => tickets.find((t) => t.id === activeId), [tickets, activeId]);

  const sendReply = async () => {
    if (!reply.trim() || !activeId) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Unauthorized");
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/tickets/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: reply })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error || t('support.reply_error'));
      setReply("");
      toast.success(t('support.reply_success'));
      await selectTicket(activeId);
      setTimeout(() => threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' }), 50);
    } catch (e: any) {
      toast.error(e.message || t('support.reply_error'));
    } finally {
      setSending(false);
    }
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString(locale || 'en'); } catch { return iso; }
  };

  const statusBadge = (status: string) => (
    <Badge variant={(status === 'resolved' || status === 'closed') ? 'secondary' : 'default'} className="capitalize">{status.replace('_',' ')}</Badge>
  );

  const priorityBadge = (p: string) => {
    let color: any = 'default';
    if (p === 'high') color = 'destructive';
    if (p === 'urgent') color = 'destructive';
    return <Badge variant={color} className="capitalize">{p}</Badge>;
  };

  if (!userId) {
    return <div className="p-6">Please sign in to view tickets.</div>;
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t('support.my_tickets')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left">{t('support.ticket_subject')}</th>
                  <th className="p-2">{t('support.ticket_status')}</th>
                  <th className="p-2">{t('support.ticket_priority')}</th>
                  <th className="p-2 text-right">{t('support.ticket_created')}</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((tk) => (
                  <tr key={tk.id} className={`border-b cursor-pointer hover:bg-muted/50 ${activeId===tk.id?'bg-muted/30':''}`} onClick={() => selectTicket(tk.id)}>
                    <td className="p-2">
                      <div className="font-medium">{tk.subject}</div>
                      {tk.last_message && (
                        <div className="text-xs text-muted-foreground line-clamp-1">{tk.last_message}</div>
                      )}
                    </td>
                    <td className="p-2 text-center">{statusBadge(tk.status)}</td>
                    <td className="p-2 text-center">{priorityBadge(tk.priority)}</td>
                    <td className="p-2 text-right whitespace-nowrap">{formatDate(tk.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <Button variant="outline" asChild>
              <Link to="/support">{t('support.go_back')}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{activeTicket ? activeTicket.subject : t('support.ticket_message')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeTicket && (activeTicket.status === 'resolved' || activeTicket.status === 'closed') && (
            <div className="text-xs px-3 py-2 bg-emerald-50 dark:bg-emerald-900/20 rounded border border-emerald-200 dark:border-emerald-900">
              {t('support.resolved')}
            </div>
          )}

          <div ref={threadRef} className="max-h-[50vh] overflow-auto space-y-2 pr-1">
            {messages.map((m) => (
              <div key={m.id} className={`p-2 rounded border ${m.user_id ? 'bg-background' : 'bg-muted'}`}>
                <div className="text-[10px] opacity-60 mb-1">
                  {m.user_id ? 'You' : 'Staff'} · {formatDate(m.created_at)}
                </div>
                <div className="whitespace-pre-wrap text-sm">{m.body}</div>
              </div>
            ))}
            {attachments.length > 0 && (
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

          {activeTicket && (activeTicket.status === 'open' || activeTicket.status === 'waiting' || activeTicket.status === 'in_progress') && (
            <div className="space-y-2">
              <label className="text-xs opacity-70">{t('support.reply')}</label>
              <Textarea rows={4} value={reply} onChange={(e)=>setReply(e.target.value)} placeholder={t('support.reply_placeholder')} />
              <div className="flex justify-end">
                <Button onClick={sendReply} disabled={sending}>{sending ? t('support.sending') : t('support.send')}</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
