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
    // In a real flow, we'd parse and insert into bank_transactions; here we drive summarize via backend reconcile function
    try {
      const { data, error } = await supabase.functions.invoke('reconcile-banks', {
        body: { userId, days: 30, commit: false }
      });
      if (error) throw error;
      setSummary({ matched: data.counts.matched, review: data.counts.review, checked: data.counts.checked });
      toast.success('Reconciliation analyzed');
    } catch (e:any) {
      toast.error(e.message || 'Failed to reconcile');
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
    </div>
  );
}
