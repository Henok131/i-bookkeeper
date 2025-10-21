import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function BankTransactions() {
  const [userId, setUserId] = useState<string>("");
  const [rows, setRows] = useState<any[]>([]);
  const [vendor, setVendor] = useState<string>("");
  const [start, setStart] = useState<string>("");
  const [end, setEnd] = useState<string>("");

  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || "")); },[]);

  useEffect(()=>{ if (userId) load(); },[userId]);

  const load = async () => {
    let q = supabase.from('bank_transactions').select('*').eq('company_id', userId).order('date',{ascending:false});
    if (vendor) q = q.ilike('description', `%${vendor}%`);
    if (start) q = q.gte('date', start);
    if (end) q = q.lte('date', end);
    const { data } = await q;
    setRows(data || []);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Bank Transactions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <Input placeholder="Filter by vendor" value={vendor} onChange={(e)=>setVendor(e.target.value)} />
            <Input type="date" value={start} onChange={(e)=>setStart(e.target.value)} />
            <Input type="date" value={end} onChange={(e)=>setEnd(e.target.value)} />
            <button className="border rounded px-3" onClick={load}>Apply</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Description</th><th className="p-2 text-right">Amount</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {rows.map((r:any)=>(
                  <tr key={r.id} className="border-b">
                    <td className="p-2">{r.date}</td>
                    <td className="p-2">{r.description || r.vendor || ''}</td>
                    <td className="p-2 text-right">${Number(r.amount).toFixed(2)}</td>
                    <td className="p-2">{r.matched_journal_id ? 'Matched' : 'Unmatched'}</td>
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
