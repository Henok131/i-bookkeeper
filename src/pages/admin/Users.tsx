import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function AdminUsers() {
  const [rows, setRows] = useState<any[]>([]);
  const [planFilter, setPlanFilter] = useState<string>("");

  useEffect(()=>{ load(); },[]);

  const load = async () => {
    const { data } = await supabase.from('profiles').select('id, email, subscription_tier, monthly_uploads_used, created_at').order('created_at',{ascending:false});
    setRows(data || []);
  };

  const upgradePlan = async (id:string, tier:string) => {
    await supabase.from('profiles').update({ subscription_tier: tier }).eq('id', id);
    load();
  };

  const suspend = async (id:string, flag:boolean) => {
    await supabase.from('profiles').update({ suspended: flag }).eq('id', id);
    load();
  };

  const filtered = rows.filter((r)=> planFilter ? (r.subscription_tier===planFilter) : true);

  return (
    <Card>
      <CardHeader><CardTitle>Users</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <Input placeholder="Filter by plan" value={planFilter} onChange={(e)=>setPlanFilter(e.target.value)} />
          <Button onClick={load} variant="outline">Refresh</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2 text-left">User</th><th className="p-2">Plan</th><th className="p-2 text-right">Uploads</th><th className="p-2">Signup</th><th className="p-2 text-right">Actions</th></tr></thead>
            <tbody>
              {filtered.map((r:any)=>(
                <tr key={r.id} className="border-b">
                  <td className="p-2">{r.email}</td>
                  <td className="p-2">{r.subscription_tier}</td>
                  <td className="p-2 text-right">{r.monthly_uploads_used}</td>
                  <td className="p-2">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="p-2 text-right flex gap-2 justify-end">
                    <Button size="sm" variant="outline" onClick={()=>upgradePlan(r.id,'starter')}>Starter</Button>
                    <Button size="sm" variant="outline" onClick={()=>upgradePlan(r.id,'pro')}>Pro</Button>
                    <Button size="sm" variant="outline" onClick={()=>upgradePlan(r.id,'business')}>Business</Button>
                    <Button size="sm" variant="outline" onClick={()=>suspend(r.id, !r.suspended)}>{r.suspended? 'Unsuspend':'Suspend'}</Button>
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
