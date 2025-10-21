import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function AdminBilling() {
  const [rows, setRows] = useState<any[]>([]);
  const [plan, setPlan] = useState<string>("");
  const [status, setStatus] = useState<string>("");

  const load = async () => {
    let q = supabase.from('profiles').select('email, stripe_customer_id, subscription_tier, subscription_status, subscription_ends_at').order('email');
    if (plan) q = q.eq('subscription_tier', plan);
    if (status) q = q.eq('subscription_status', status);
    const { data } = await q;
    setRows(data || []);
  };

  useEffect(()=>{ load(); },[]);

  const exportCsv = () => {
    const header = 'email,stripe_customer_id,subscription_tier,subscription_status,subscription_ends_at\n';
    const body = rows.map((r:any)=>[r.email,r.stripe_customer_id,r.subscription_tier,r.subscription_status,r.subscription_ends_at].join(',')).join('\n');
    const blob = new Blob([header+body], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download='billing.csv'; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader><CardTitle>Billing</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <Input placeholder="Filter by plan (starter/pro/enterprise)" value={plan} onChange={(e)=>setPlan(e.target.value)} />
          <Input placeholder="Filter by status (active/trialing/...)" value={status} onChange={(e)=>setStatus(e.target.value)} />
          <button className="border rounded px-3" onClick={load}>Apply</button>
          <button className="border rounded px-3" onClick={exportCsv}>Export CSV</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2 text-left">Email</th><th className="p-2">Stripe Customer</th><th className="p-2">Plan</th><th className="p-2">Status</th><th className="p-2">Ends/Renews</th></tr></thead>
            <tbody>
              {rows.map((r:any,i:number)=>(
                <tr key={i} className="border-b">
                  <td className="p-2">{r.email}</td>
                  <td className="p-2">{r.stripe_customer_id || '-'}</td>
                  <td className="p-2">{r.subscription_tier || r.plan || 'free'}</td>
                  <td className="p-2">{r.subscription_status || '-'}</td>
                  <td className="p-2">{r.subscription_ends_at ? new Date(r.subscription_ends_at).toLocaleDateString() : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
