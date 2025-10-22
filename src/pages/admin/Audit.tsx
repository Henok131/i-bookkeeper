import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function AdminAudit() {
  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState<{ user?: string; action?: string; start?: string; end?: string }>({});

  const load = async () => {
    let q = supabase.from('audit_logs').select('created_at, user_id, action_type, table_name, row_id').order('created_at', { ascending: false }).limit(500);
    if (filter.user) q = q.eq('user_id', filter.user);
    if (filter.action) q = q.eq('action_type', filter.action);
    if (filter.start) q = q.gte('created_at', filter.start);
    if (filter.end) q = q.lte('created_at', filter.end);
    const { data } = await q;
    setRows(data || []);
  };

  useEffect(()=>{ load(); },[]);

  return (
    <Card>
      <CardHeader><CardTitle>Audit Logs</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <Input placeholder="User ID" value={filter.user||''} onChange={(e)=>setFilter({...filter, user:e.target.value})} />
          <Input placeholder="Action" value={filter.action||''} onChange={(e)=>setFilter({...filter, action:e.target.value})} />
          <Input type="date" value={filter.start||''} onChange={(e)=>setFilter({...filter, start:e.target.value})} />
          <Input type="date" value={filter.end||''} onChange={(e)=>setFilter({...filter, end:e.target.value})} />
          <button className="border rounded px-3" onClick={load}>Apply</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2">Time</th><th className="p-2">User</th><th className="p-2">Action</th><th className="p-2">Table</th><th className="p-2">Row</th></tr></thead>
            <tbody>
              {rows.map((r:any, i:number)=>(
                <tr key={i} className="border-b">
                  <td className="p-2">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="p-2">{r.user_id}</td>
                  <td className="p-2">{r.action_type}</td>
                  <td className="p-2">{r.table_name}</td>
                  <td className="p-2">{r.row_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <a className="underline text-xs" href="#" onClick={(e)=>{e.preventDefault();
            const header = 'created_at,user_id,action_type,table_name,row_id\n';
            const body = rows.map((r:any)=>[r.created_at,r.user_id,r.action_type,r.table_name,r.row_id].join(',')).join('\n');
            const blob = new Blob([header+body], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href=url; a.download='audit.csv'; a.click(); URL.revokeObjectURL(url);
          }}>Export CSV</a>
        </div>
      </CardContent>
    </Card>
  );
}
