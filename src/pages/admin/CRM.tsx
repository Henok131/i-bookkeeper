import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

export default function AdminCRM() {
  const [rows, setRows] = useState<any[]>([]);
  const [filters, setFilters] = useState<{ location?: string; plan?: string; start?: string; end?: string }>({});

  const load = async () => {
    let q = supabase
      .from('profiles')
      .select('id, email, company_name, phone, location, subscription_tier, created_at, crm_notes')
      .order('created_at', { ascending: false });
    if (filters.location) q = q.ilike('location', `%${filters.location}%`);
    if (filters.plan) q = q.eq('subscription_tier', filters.plan);
    if (filters.start) q = q.gte('created_at', filters.start);
    if (filters.end) q = q.lte('created_at', filters.end);
    const { data } = await q;
    setRows(data || []);
  };

  useEffect(()=>{ load(); },[]);

  const exportCsv = () => {
    const header = 'email,company_name,phone,location,plan,signup_date\n';
    const body = rows.map((r:any)=>[r.email,r.company_name||'',r.phone||'',r.location||'',r.subscription_tier||'free',r.created_at].join(',')).join('\n');
    const blob = new Blob([header+body], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download='crm.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const saveNotes = async (id:string, notes:string) => {
    await supabase.from('profiles').update({ crm_notes: notes }).eq('id', id);
    load();
  };

  return (
    <Card>
      <CardHeader><CardTitle>{t('crm.title')}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <Input placeholder={t('crm.location')} value={filters.location||''} onChange={(e)=>setFilters({...filters, location: e.target.value})} />
          <Input placeholder={t('crm.plan')} value={filters.plan||''} onChange={(e)=>setFilters({...filters, plan: e.target.value})} />
          <Input type="date" value={filters.start||''} onChange={(e)=>setFilters({...filters, start: e.target.value})} />
          <Input type="date" value={filters.end||''} onChange={(e)=>setFilters({...filters, end: e.target.value})} />
          <button className="border rounded px-3" onClick={load}>{t('crm.apply')}</button>
        </div>
        <div className="flex gap-2">
          <button className="border rounded px-3" onClick={exportCsv}>{t('crm.export_csv')}</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2 text-left">{t('crm.email')}</th><th className="p-2">{t('crm.company')}</th><th className="p-2">{t('crm.phone')}</th><th className="p-2">{t('crm.location')}</th><th className="p-2">{t('crm.plan')}</th><th className="p-2">{t('crm.signup_date')}</th><th className="p-2">{t('crm.notes')}</th></tr></thead>
            <tbody>
              {rows.map((r:any)=>(
                <tr key={r.id} className="border-b">
                  <td className="p-2">{r.email}</td>
                  <td className="p-2">{r.company_name || '-'}</td>
                  <td className="p-2">{r.phone || '-'}</td>
                  <td className="p-2">{r.location || '-'}</td>
                  <td className="p-2">{r.subscription_tier || 'free'}</td>
                  <td className="p-2">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="p-2">
                    <InlineNotes id={r.id} initial={r.crm_notes || ''} onSave={saveNotes} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function InlineNotes({ id, initial, onSave }: { id: string; initial: string; onSave: (id:string, notes:string)=>void }) {
  const [val, setVal] = useState<string>(initial);
  const [editing, setEditing] = useState<boolean>(false);
  return (
    <div>
      {!editing ? (
        <div className="flex items-center gap-2">
          <div className="text-xs opacity-80">{val || '—'}</div>
          <button className="text-xs underline" onClick={()=>setEditing(true)}>Edit</button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <input className="border rounded px-2 py-1 text-xs" value={val} onChange={(e)=>setVal(e.target.value)} />
          <button className="text-xs underline" onClick={()=>{onSave(id,val); setEditing(false);}}>Save</button>
          <button className="text-xs underline" onClick={()=>{setVal(initial); setEditing(false);}}>Cancel</button>
        </div>
      )}
    </div>
  );
}
