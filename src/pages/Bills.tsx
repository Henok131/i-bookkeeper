import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import AttachmentUploader from "@/components/AttachmentUploader";

export default function Bills() {
  const [userId, setUserId] = useState<string>("");
  const [bills, setBills] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);

  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0,10));
  const [dueDate, setDueDate] = useState<string>("");
  const [contactId, setContactId] = useState<string>("");
  const [currentBillId, setCurrentBillId] = useState<string>("");
  const [lines, setLines] = useState<{ description: string; qty: string; unit_price: string; account_id: string }[]>([
    { description: "", qty: "1", unit_price: "0.00", account_id: "" }
  ]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || "")); }, []);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      const [bl, cts, accts] = await Promise.all([
        supabase.from('bills').select('*').eq('company_id', userId).order('date', { ascending: false }),
        supabase.from('contacts').select('id, name').eq('company_id', userId).eq('type', 'vendor').order('name'),
        supabase.from('accounts').select('id, code, name').eq('company_id', userId).order('code'),
      ]);
      setBills(bl.data || []);
      setContacts(cts.data || []);
      setAccounts(accts.data || []);
    })();
  }, [userId]);

  const total = useMemo(() => lines.reduce((s, l) => s + (parseFloat(l.qty||'0')||0)*(parseFloat(l.unit_price||'0')||0), 0), [lines]);

  const addLine = () => setLines((p)=>[...p,{ description:"", qty:"1", unit_price:"0.00", account_id:"" }]);
  const updateLine = (i: number, patch: Partial<{ description: string; qty: string; unit_price: string; account_id: string }>) => setLines((p)=>p.map((l,idx)=>idx===i?{...l, ...patch}:l));
  const removeLine = (i: number) => setLines((p)=>p.filter((_,idx)=>idx!==i));

  const createBill = async () => {
    if (!userId || !contactId) { toast.error('Select a vendor'); return; }
    if (lines.length === 0) { toast.error('Add at least one line'); return; }
    setBusy(true);
    try {
      const { data: bill, error: bErr } = await supabase
        .from('bills')
        .insert({ company_id: userId, contact_id: contactId, date, due_date: dueDate || null, status: 'approved', currency_code: 'USD' })
        .select('id')
        .single();
      if (bErr) throw bErr;
      setCurrentBillId(bill!.id);
      const bill_id = bill!.id;
      const payload = lines.map((l)=>({ bill_id, description: l.description, qty: parseFloat(l.qty||'0')||0, unit_price: parseFloat(l.unit_price||'0')||0, account_id: l.account_id }));
      const { error: lineErr } = await supabase.from('bill_line_items').insert(payload);
      if (lineErr) throw lineErr;
      toast.success('Bill created');
      const refreshed = await supabase.from('bills').select('*').eq('company_id', userId).order('date',{ascending:false});
      setBills(refreshed.data || []);
      setContactId(""); setLines([{ description:"", qty:"1", unit_price:"0.00", account_id:"" }]);
    } catch (e:any) {
      toast.error(e.message || 'Error creating bill');
    } finally {
      setBusy(false);
    }
  };

  const markPaid = async (bill: any) => {
    try {
      const { data: pay, error: pErr } = await supabase
        .from('payments')
        .insert({ company_id: userId, contact_id: bill.contact_id, date: new Date().toISOString().slice(0,10), method: 'bank', amount: bill.total, currency_code: bill.currency_code || 'USD' })
        .select('id')
        .single();
      if (pErr) throw pErr;
      const payment_id = pay!.id;
      const { error: appErr } = await supabase.from('payment_applications').insert({ payment_id, bill_id: bill.id, amount: bill.total });
      if (appErr) throw appErr;
      // Create Journal Entry: Debit AP (2000), Credit Cash (1000)
      const { data: cashAcct } = await supabase.from('accounts').select('id,code').eq('company_id', userId).eq('code','1000').single();
      const { data: apAcct } = await supabase.from('accounts').select('id,code').eq('company_id', userId).eq('code','2000').single();
      if (!cashAcct?.id || !apAcct?.id) {
        toast.error('Missing Cash (1000) or AP (2000) account');
      } else {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/post-transaction`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: new Date().toISOString().slice(0,10), memo: `Bill payment ${bill.id}`,
            company_id: userId,
            lines: [
              { account_id: apAcct.id, amount: Number(bill.total), description: 'Reduce AP' },
              { account_id: cashAcct.id, amount: -Number(bill.total), description: 'Cash out' },
            ]
          })
        });
        const json = await res.json();
        if (res.ok && json?.ok) {
          await supabase.from('payments').update({ journal_id: json.journal_id }).eq('id', payment_id);
          await supabase.from('bills').update({ status: 'paid', journal_id: json.journal_id }).eq('id', bill.id);
        }
      }
      toast.success('Bill marked as paid');
    } catch (e:any) {
      toast.error(e.message || 'Payment failed');
    }
  };

  const base = `${import.meta.env.VITE_SUPABASE_URL}`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Create Bill</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs opacity-70">Date</label>
              <Input type="date" value={date} onChange={(e)=>setDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs opacity-70">Due Date</label>
              <Input type="date" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs opacity-70">Vendor</label>
              <Select value={contactId} onValueChange={setContactId}>
                <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
                <SelectContent>
                  {contacts.map((c:any)=>(<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="border rounded-md overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-muted text-xs font-semibold">
              <div className="col-span-5">Description</div>
              <div className="col-span-2">Qty</div>
              <div className="col-span-2">Unit Price</div>
              <div className="col-span-2">Account</div>
              <div className="col-span-1"></div>
            </div>
            {lines.map((l, idx)=> (
              <div key={idx} className="grid grid-cols-12 gap-2 px-3 py-2 items-center border-t">
                <div className="col-span-5"><Input value={l.description} onChange={(e)=>updateLine(idx,{description:e.target.value})} /></div>
                <div className="col-span-2"><Input value={l.qty} onChange={(e)=>updateLine(idx,{qty:e.target.value})} /></div>
                <div className="col-span-2"><Input value={l.unit_price} onChange={(e)=>updateLine(idx,{unit_price:e.target.value})} /></div>
                <div className="col-span-2">
                  <Select value={l.account_id} onValueChange={(v)=>updateLine(idx,{account_id:v})}>
                    <SelectTrigger><SelectValue placeholder="Account" /></SelectTrigger>
                    <SelectContent>
                      {accounts.map((a:any)=>(<SelectItem key={a.id} value={a.id}>{a.code} – {a.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-1 text-right"><Button variant="ghost" size="sm" onClick={()=>removeLine(idx)} disabled={lines.length<=1}>×</Button></div>
              </div>
            ))}
            <div className="flex items-center justify-between px-3 py-2 border-t">
              <Button variant="outline" size="sm" onClick={addLine}>Add line</Button>
              <div className="text-sm">Total: <strong>${total.toFixed(2)}</strong></div>
            </div>
          </div>
          {currentBillId && (
            <div>
              <label className="text-xs opacity-70">Attachments</label>
              <AttachmentUploader linkedTable="bills" linkedId={currentBillId} />
            </div>
          )}
          <div className="flex justify-end"><Button onClick={createBill} disabled={busy}>Create Bill</Button></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Bills</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Vendor</th><th className="p-2 text-right">Total</th><th className="p-2">Status</th><th className="p-2 text-right">Actions</th></tr></thead>
              <tbody>
                {bills.map((b:any)=> (
                  <tr key={b.id} className="border-b">
                    <td className="p-2">{b.date}</td>
                    <td className="p-2">{contacts.find(c=>c.id===b.contact_id)?.name || b.contact_id}</td>
                    <td className="p-2 text-right">${Number(b.total).toFixed(2)}</td>
                    <td className="p-2">{b.status}</td>
                    <td className="p-2 text-right flex gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={()=>markPaid(b)}>Mark Paid</Button>
                      <Button asChild size="sm" variant="outline"><a href={`${base}/functions/v1/reports-pdf?report=trial-balance&company_id=${userId}&start=${b.date}&end=${b.date}`} target="_blank" rel="noreferrer">PDF</a></Button>
                    </td>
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
