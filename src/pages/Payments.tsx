import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import AttachmentUploader from "@/components/AttachmentUploader";

export default function Payments() {
  const [userId, setUserId] = useState<string>("");
  const [payments, setPayments] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0,10));
  const [contactId, setContactId] = useState<string>("");
  const [amount, setAmount] = useState<string>("0.00");
  const [method, setMethod] = useState<string>("bank");
  const [currentPaymentId, setCurrentPaymentId] = useState<string>("");

  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || "")); },[]);

  useEffect(()=>{
    if (!userId) return;
    (async()=>{
      const [p, c] = await Promise.all([
        supabase.from('payments').select('*').eq('company_id', userId).order('date', { ascending: false }),
        supabase.from('contacts').select('id, name').eq('company_id', userId).order('name'),
      ]);
      setPayments(p.data || []);
      setContacts(c.data || []);
    })();
  },[userId]);

  const createPayment = async () => {
    if (!userId || !contactId) { toast.error('Select a contact'); return; }
    try {
      const { data, error } = await supabase
        .from('payments')
        .insert({ company_id: userId, contact_id: contactId, date, method, amount: parseFloat(amount)||0, currency_code: 'USD' })
        .select('id')
        .single();
      if (error) throw error;
      setCurrentPaymentId(data!.id);
      toast.success('Payment created');
      const refreshed = await supabase.from('payments').select('*').eq('company_id', userId).order('date',{ascending:false});
      setPayments(refreshed.data || []);
    } catch (e:any) {
      toast.error(e.message || 'Failed to create payment');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Create Payment</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs opacity-70">Date</label>
              <Input type="date" value={date} onChange={(e)=>setDate(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs opacity-70">Contact</label>
              <Select value={contactId} onValueChange={setContactId}>
                <SelectTrigger><SelectValue placeholder="Select contact" /></SelectTrigger>
                <SelectContent>
                  {contacts.map((c:any)=>(<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs opacity-70">Amount</label>
              <Input value={amount} onChange={(e)=>setAmount(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs opacity-70">Attachments</label>
            {currentPaymentId ? (
              <AttachmentUploader linkedTable="payments" linkedId={currentPaymentId} />
            ) : (
              <div className="text-xs opacity-70">Create the payment first to add attachments</div>
            )}
          </div>
          <div className="flex justify-end"><Button onClick={createPayment}>Create Payment</Button></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Contact</th><th className="p-2 text-right">Amount</th><th className="p-2">Method</th></tr></thead>
              <tbody>
                {payments.map((p:any)=>(
                  <tr key={p.id} className="border-b">
                    <td className="p-2">{p.date}</td>
                    <td className="p-2">{contacts.find(c=>c.id===p.contact_id)?.name || p.contact_id}</td>
                    <td className="p-2 text-right">${Number(p.amount).toFixed(2)}</td>
                    <td className="p-2">{p.method}</td>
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
