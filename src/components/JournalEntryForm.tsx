import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

type Account = { id: string; code: string; name: string; type: string };

type Line = {
  account_id: string;
  description?: string;
  debit?: string;
  credit?: string;
};

export default function JournalEntryForm({ onPosted }: { onPosted?: (journalId: string) => void }) {
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [memo, setMemo] = useState<string>("");
  const [reference, setReference] = useState<string>("");
  const [lines, setLines] = useState<Line[]>([{ account_id: "", debit: "", credit: "" }, { account_id: "", debit: "", credit: "" }]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId) return;
      const { data } = await supabase
        .from('accounts')
        .select('id, code, name, type')
        .eq('company_id', userId)
        .order('code');
      setAccounts(data || []);
    })();
  }, []);

  const totals = useMemo(() => {
    const debit = lines.reduce((s, l) => s + (parseFloat(l.debit || '0') || 0), 0);
    const credit = lines.reduce((s, l) => s + (parseFloat(l.credit || '0') || 0), 0);
    const diff = Math.round((debit - credit) * 100) / 100;
    return { debit, credit, balanced: Math.abs(diff) < 0.001, diff };
  }, [lines]);

  const updateLine = (idx: number, patch: Partial<Line>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const addLine = () => setLines((prev) => [...prev, { account_id: "", debit: "", credit: "" }]);
  const removeLine = (idx: number) => setLines((prev) => prev.filter((_, i) => i !== idx));

  const post = async () => {
    setBusy(true);
    try {
      if (!totals.balanced) {
        toast.error("Entry not balanced (debits must equal credits)");
        return;
      }
      const { data: { session } } = await supabase.auth.getSession();
      const company_id = session?.user?.id;
      if (!company_id) {
        toast.error("Not authenticated");
        return;
      }
      const payloadLines = lines
        .filter((l) => l.account_id && ((l.debit && parseFloat(l.debit) > 0) || (l.credit && parseFloat(l.credit) > 0)))
        .map((l) => ({
          account_id: l.account_id,
          amount: (parseFloat(l.debit || '0') || 0) - (parseFloat(l.credit || '0') || 0),
          description: l.description || undefined,
        }));
      if (payloadLines.length < 2) {
        toast.error("At least two lines required");
        return;
      }
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/post-transaction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, memo, reference, company_id, lines: payloadLines }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Failed to post');
      }
      toast.success("Journal entry posted");
      onPosted?.(json.journal_id);
      // reset
      setMemo(""); setReference(""); setLines([{ account_id: "", debit: "", credit: "" }, { account_id: "", debit: "", credit: "" }]);
    } catch (e: any) {
      toast.error(e.message || "Error posting journal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="stat-card">
      <CardHeader>
        <CardTitle>New Journal Entry</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs opacity-70">Date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="text-xs opacity-70">Memo</label>
            <Input value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>
          <div>
            <label className="text-xs opacity-70">Reference</label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
        </div>

        <div className="border rounded-md overflow-hidden">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-muted text-xs font-semibold">
            <div className="col-span-4">Account</div>
            <div className="col-span-3">Description</div>
            <div className="col-span-2 text-right">Debit</div>
            <div className="col-span-2 text-right">Credit</div>
            <div className="col-span-1"></div>
          </div>
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 px-3 py-2 items-center border-t">
              <div className="col-span-4">
                <Select value={l.account_id} onValueChange={(v) => updateLine(idx, { account_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.code} – {a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-3">
                <Input value={l.description || ''} onChange={(e) => updateLine(idx, { description: e.target.value })} placeholder="Optional" />
              </div>
              <div className="col-span-2">
                <Input inputMode="decimal" className="text-right" value={l.debit || ''} onChange={(e) => updateLine(idx, { debit: e.target.value, credit: '' })} placeholder="0.00" />
              </div>
              <div className="col-span-2">
                <Input inputMode="decimal" className="text-right" value={l.credit || ''} onChange={(e) => updateLine(idx, { credit: e.target.value, debit: '' })} placeholder="0.00" />
              </div>
              <div className="col-span-1 text-right">
                <Button variant="ghost" size="sm" onClick={() => removeLine(idx)} disabled={lines.length <= 2}>×</Button>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between px-3 py-2 border-t">
            <Button variant="outline" size="sm" onClick={addLine}>Add line</Button>
            <div className="text-sm">
              <span className="mr-3">Debit: <strong>${totals.debit.toFixed(2)}</strong></span>
              <span>Credit: <strong>${totals.credit.toFixed(2)}</strong></span>
              {!totals.balanced && <span className="ml-3 text-amber-500">Diff: {totals.diff.toFixed(2)}</span>}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={post} disabled={busy || !totals.balanced}>Post Entry</Button>
        </div>
      </CardContent>
    </Card>
  );
}
