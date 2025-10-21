import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function Reconciliation() {
  const [userId, setUserId] = useState<string>("");
  const [csvText, setCsvText] = useState<string>("");
  const [preview, setPreview] = useState<any[]>([]);
  const [summary, setSummary] = useState<{ matched: number; review: number; checked: number } | null>(null);
  const [bankTx, setBankTx] = useState<any[]>([]);
  const [unmatched, setUnmatched] = useState<any[]>([]);
  const [linkTargets, setLinkTargets] = useState<any[]>([]);

  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || "")); },[]);

  const onCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    // naive preview: first 10 lines
    const lines = text.split('\n').slice(0, 10).map(l=>({ line: l }));
    setPreview(lines);
  };

  const process = async () => {
    if (!userId) return;
    // Parse CSV into bank_transactions (simple columns: date,description,amount)
    if (csvText) {
      try {
        const lines = csvText.split('\n').filter(Boolean);
        const header = lines.shift() || '';
        const cols = header.split(',').map(s=>s.trim().toLowerCase());
        const dateIdx = cols.findIndex(c=>/date/.test(c));
        const amtIdx = cols.findIndex(c=>/amount|amt/.test(c));
        const descIdx = cols.findIndex(c=>/desc|memo|description/.test(c));
        const payload: any[] = [];
        for (const line of lines.slice(0, 500)) {
          const parts = line.split(',');
          const date = (parts[dateIdx]||'').trim();
          const amount = parseFloat((parts[amtIdx]||'0').replace(/[$€£\s]/g,''))||0;
          const description = (parts[descIdx]||'').trim();
          if (!date || !amount) continue;
          payload.push({ company_id: userId, date, amount, description });
        }
        if (payload.length) {
          await supabase.from('bank_transactions').insert(payload);
        }
      } catch (e:any) {
        // ignore parse errors for MVP
      }
    }
    try {
      const { data, error } = await supabase.functions.invoke('reconcile-banks', {
        body: { userId, days: 30, commit: false }
      });
      if (error) throw error;
      setSummary({ matched: data.counts.matched, review: data.counts.review, checked: data.counts.checked });
      // Load bank tx and identify unmatched (no matched_journal_id)
      const { data: txs } = await supabase.from('bank_transactions').select('*').eq('company_id', userId).order('date', { ascending: false });
      setBankTx(txs || []);
      setUnmatched((txs||[]).filter((t:any)=>!t.matched_journal_id));
      // Potential link targets: recent payments and journal entries
      const [payments, journals] = await Promise.all([
        supabase.from('payments').select('id, amount, date').eq('company_id', userId).order('date', { ascending: false }).limit(200),
        supabase.from('journal_entries').select('id, date').eq('company_id', userId).order('date', { ascending: false }).limit(200),
      ]);
      setLinkTargets([...(payments.data||[]).map((p:any)=>({ type:'payment', id:p.id, label:`Payment ${p.id} $${p.amount} ${p.date}`})), ...(journals.data||[]).map((j:any)=>({ type:'journal', id:j.id, label:`JE ${j.id} ${j.date}`}))]);
      toast.success('Reconciliation analyzed');
    } catch (e:any) {
      toast.error(e.message || 'Failed to reconcile');
    }
  };

  const linkTx = async (txId: string, target: { type: string; id: string }) => {
    try {
      if (target.type === 'journal') {
        await supabase.from('bank_transactions').update({ matched_journal_id: target.id }).eq('id', txId);
      } else if (target.type === 'payment') {
        // Load payment and update bank_tx matched_journal_id from payment.journal_id (if exists)
        const { data: pay } = await supabase.from('payments').select('journal_id').eq('id', target.id).single();
        if (pay?.journal_id) await supabase.from('bank_transactions').update({ matched_journal_id: pay.journal_id }).eq('id', txId);
      }
      const { data: txs } = await supabase.from('bank_transactions').select('*').eq('company_id', userId).order('date', { ascending: false });
      setBankTx(txs || []);
      setUnmatched((txs||[]).filter((t:any)=>!t.matched_journal_id));
      toast.success('Linked');
    } catch (e:any) {
      toast.error(e.message || 'Link failed');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Upload Bank Statement (CSV)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input type="file" accept=".csv" onChange={onCsv} />
          {preview.length > 0 && (
            <div className="text-xs border rounded">
              {preview.map((p,i)=>(<div key={i} className="px-2 py-1 border-b font-mono truncate">{p.line}</div>))}
            </div>
          )}
          <div className="flex justify-end"><Button onClick={process}>Analyze Matches</Button></div>
        </CardContent>
      </Card>

      {summary && (
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="text-sm">Checked: {summary.checked}</div>
            <div className="text-sm">Matched: {summary.matched}</div>
            <div className="text-sm">Needs Review: {summary.review}</div>
            <div className="text-sm">Match %: {summary.checked>0 ? Math.round((summary.matched/summary.checked)*100) : 0}%</div>
          </CardContent>
        </Card>
      )}

      {unmatched.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Unmatched Transactions</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {unmatched.map((t:any)=>(
              <div key={t.id} className="flex items-center justify-between border rounded p-2 text-sm">
                <div>{t.date} • ${t.amount} • {t.description || t.vendor || ''}</div>
                <div>
                  <select className="border rounded px-2 py-1" onChange={(e)=>{
                    const [type,id] = e.target.value.split(':');
                    if (type && id) linkTx(t.id, { type, id });
                  }}>
                    <option value="">Match to...</option>
                    {linkTargets.map((lt:any)=>(<option key={`${lt.type}:${lt.id}`} value={`${lt.type}:${lt.id}`}>{lt.label}</option>))}
                  </select>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
