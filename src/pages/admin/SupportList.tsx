import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import { useI18n } from "@/hooks/useI18n";
import { Link } from "react-router-dom";

 type AdminTicket = {
  id: string;
  subject: string;
  email: string;
  status: string;
  priority: string;
  assigned_to: string | null;
  created_at: string;
};

export default function AdminSupportList() {
  const [rows, setRows] = useState<AdminTicket[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const { locale } = useI18n();

  useEffect(() => { load(); }, []);

  const load = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return;
    const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/admin/tickets`, { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json();
    if (res.ok && json?.ok) setRows(json.tickets || []);
  };

  const filtered = useMemo(() => rows.filter(r => {
    if (status && r.status !== status) return false;
    if (priority && r.priority !== priority) return false;
    if (start && new Date(r.created_at) < new Date(start)) return false;
    if (end && new Date(r.created_at) > new Date(end)) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!(`${r.subject}`.toLowerCase().includes(q) || `${r.email}`.toLowerCase().includes(q))) return false;
    }
    return true;
  }), [rows, status, priority, start, end, search]);

  const exportCSV = () => {
    const header = ["id","subject","email","status","priority","assigned_to","created_at"];
    const lines = [header.join(","), ...filtered.map(r => [r.id, JSON.stringify(r.subject), r.email, r.status, r.priority, r.assigned_to||"", r.created_at].join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `support_tickets_${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const statusBadge = (s: string) => <Badge variant={(s==='resolved'||s==='closed')? 'secondary':'default'} className="capitalize">{s.replace('_',' ')}</Badge>;
  const priorityBadge = (p: string) => <Badge variant={(p==='high'||p==='urgent')? 'destructive':'default'} className="capitalize">{p}</Badge>;

  const formatDate = (iso: string) => {
    try { return new Date(iso).toLocaleString(locale || 'en'); } catch { return iso; }
  };

  const isNew = (r: AdminTicket) => {
    const created = new Date(r.created_at).getTime();
    return r.status === 'open' && (Date.now() - created) < 24*60*60*1000;
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('support.admin_title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
            <Input placeholder={t('support.ticket_subject')} value={search} onChange={(e)=>setSearch(e.target.value)} className="md:col-span-2" />
            <select value={status} onChange={(e)=>setStatus(e.target.value)} className="border rounded px-2 py-2">
              <option value="">{t('support.status')}</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting">Waiting</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <select value={priority} onChange={(e)=>setPriority(e.target.value)} className="border rounded px-2 py-2">
              <option value="">{t('support.priority')}</option>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <Input type="date" value={start} onChange={(e)=>setStart(e.target.value)} />
            <Input type="date" value={end} onChange={(e)=>setEnd(e.target.value)} />
            <div className="flex items-center justify-end">
              <Button variant="outline" onClick={exportCSV}>{t('support.export_csv')}</Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left">Ticket ID</th>
                  <th className="p-2 text-left">{t('support.ticket_subject')}</th>
                  <th className="p-2 text-left">Email</th>
                  <th className="p-2">{t('support.status')}</th>
                  <th className="p-2">{t('support.priority')}</th>
                  <th className="p-2">{t('support.assigned_to')}</th>
                  <th className="p-2 text-right">{t('support.created_at')}</th>
                  <th className="p-2 text-right"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td className="p-4 text-center text-muted-foreground" colSpan={8}>{t('support.no_tickets_found')}</td></tr>
                )}
                {filtered.map((r)=> (
                  <tr key={r.id} className="border-b">
                    <td className="p-2 font-mono text-xs">{r.id}</td>
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        <span>{r.subject}</span>
                        {isNew(r) && <Badge variant="secondary">{t('support.new_tickets')}</Badge>}
                      </div>
                    </td>
                    <td className="p-2">{r.email}</td>
                    <td className="p-2 text-center">{statusBadge(r.status)}</td>
                    <td className="p-2 text-center">{priorityBadge(r.priority)}</td>
                    <td className="p-2 text-center">{r.assigned_to || '-'}</td>
                    <td className="p-2 text-right whitespace-nowrap">{formatDate(r.created_at)}</td>
                    <td className="p-2 text-right"><Button size="sm" variant="outline" asChild><Link to={`/admin/support/${r.id}`}>{t('support.view_ticket')}</Link></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
