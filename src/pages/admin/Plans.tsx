import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AdminPlans() {
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({ name:'', price_cents:'0', upload_limit:'0', visibility:true });

  const load = async () => {
    const { data } = await supabase.from('plans').select('*').order('created_at',{ascending:false});
    setRows(data || []);
  };
  useEffect(()=>{ load(); },[]);

  const save = async () => {
    await supabase.from('plans').insert({ name: form.name, price_cents: parseInt(form.price_cents||'0'), upload_limit: parseInt(form.upload_limit||'0'), visibility: form.visibility });
    setForm({ name:'', price_cents:'0', upload_limit:'0', visibility:true });
    load();
  };

  const remove = async (id:string) => { await supabase.from('plans').delete().eq('id', id); load(); };

  return (
    <Card>
      <CardHeader><CardTitle>Plans</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <Input placeholder="Name" value={form.name} onChange={(e)=>setForm({...form, name:e.target.value})} />
          <Input placeholder="Price (cents)" value={form.price_cents} onChange={(e)=>setForm({...form, price_cents:e.target.value})} />
          <Input placeholder="Upload limit" value={form.upload_limit} onChange={(e)=>setForm({...form, upload_limit:e.target.value})} />
          <Button onClick={save}>Add</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="p-2 text-left">Name</th><th className="p-2 text-right">Price</th><th className="p-2 text-right">Limit</th><th className="p-2">Visible</th><th className="p-2 text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r:any)=>(
                <tr key={r.id} className="border-b">
                  <td className="p-2">{r.name}</td>
                  <td className="p-2 text-right">${(r.price_cents/100).toFixed(2)}</td>
                  <td className="p-2 text-right">{r.upload_limit}</td>
                  <td className="p-2">{r.visibility? 'Yes':'No'}</td>
                  <td className="p-2 text-right"><Button size="sm" variant="outline" onClick={()=>remove(r.id)}>Delete</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
