import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageTabs from "@/components/PageTabs";
import { Button } from "@/components/ui/button";

function useUserId() {
  const [userId, setUserId] = useState<string>("");
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || ""));
  }, []);
  return userId;
}

function formatDate(d: Date) { return d.toISOString().slice(0,10); }

const ReportTable = ({ rows, columns }: { rows: any[]; columns: string[] }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr>{columns.map((c) => (<th key={c} className="text-left p-2 border-b">{c}</th>))}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b">
            {columns.map((c) => (<td key={c} className="p-2">{String(r[c] ?? "")}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default function ReportsTabs() {
  const userId = useUserId();
  const [start, setStart] = useState<string>(() => formatDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [end, setEnd] = useState<string>(() => formatDate(new Date()));
  const [asOf, setAsOf] = useState<string>(() => formatDate(new Date()));

  const [tbRows, setTbRows] = useState<any[]>([]);
  const [plRows, setPlRows] = useState<any[]>([]);
  const [bsRows, setBsRows] = useState<any[]>([]);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reports`;
      const tb = await fetch(`${base}/trial-balance?company_id=${userId}&start=${start}&end=${end}`).then(r=>r.json());
      setTbRows(tb.rows || []);
      const pl = await fetch(`${base}/profit-loss?company_id=${userId}&start=${start}&end=${end}`).then(r=>r.json());
      setPlRows(pl.rows || []);
      const bs = await fetch(`${base}/balance-sheet?company_id=${userId}&as_of=${asOf}`).then(r=>r.json());
      setBsRows(bs.rows || []);
    })();
  }, [userId, start, end, asOf]);

  const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reports`;
  const pdfBase = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reports-pdf`;

  return (
    <Card className="stat-card">
      <CardHeader>
        <CardTitle>Reports</CardTitle>
      </CardHeader>
      <CardContent>
        <PageTabs
          defaultTab="pl"
          tabs={[
            {
              value: "pl",
              label: "Profit & Loss",
              content: (
                <div className="space-y-3">
                  <div className="flex gap-2 items-center">
                    <input type="date" value={start} onChange={(e)=>setStart(e.target.value)} className="border rounded px-2 py-1 text-sm" />
                    <input type="date" value={end} onChange={(e)=>setEnd(e.target.value)} className="border rounded px-2 py-1 text-sm" />
                    <Button asChild variant="outline" size="sm">
                      <a href={`${base}/profit-loss?company_id=${userId}&start=${start}&end=${end}`} target="_blank" rel="noreferrer">Download JSON</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`${pdfBase}?report=profit-loss&company_id=${userId}&start=${start}&end=${end}`} target="_blank" rel="noreferrer">PDF</a>
                    </Button>
                  </div>
                  <ReportTable rows={plRows} columns={["code","name","type","amount"]} />
                </div>
              )
            },
            {
              value: "ar-aging",
              label: "AR Aging",
              content: (
                <ARAging userId={userId} />
              )
            },
            {
              value: "ap-aging",
              label: "AP Aging",
              content: (
                <APAging userId={userId} />
              )
            },
            {
              value: "bs",
              label: "Balance Sheet",
              content: (
                <div className="space-y-3">
                  <div className="flex gap-2 items-center">
                    <input type="date" value={asOf} onChange={(e)=>setAsOf(e.target.value)} className="border rounded px-2 py-1 text-sm" />
                    <Button asChild variant="outline" size="sm">
                      <a href={`${base}/balance-sheet?company_id=${userId}&as_of=${asOf}`} target="_blank" rel="noreferrer">Download JSON</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`${pdfBase}?report=balance-sheet&company_id=${userId}&as_of=${asOf}`} target="_blank" rel="noreferrer">PDF</a>
                    </Button>
                  </div>
                  <ReportTable rows={bsRows} columns={["section","code","name","amount"]} />
                </div>
              )
            },
            {
              value: "tb",
              label: "Trial Balance",
              content: (
                <div className="space-y-3">
                  <div className="flex gap-2 items-center">
                    <input type="date" value={start} onChange={(e)=>setStart(e.target.value)} className="border rounded px-2 py-1 text-sm" />
                    <input type="date" value={end} onChange={(e)=>setEnd(e.target.value)} className="border rounded px-2 py-1 text-sm" />
                    <Button asChild variant="outline" size="sm">
                      <a href={`${base}/trial-balance?company_id=${userId}&start=${start}&end=${end}&format=csv`} target="_blank" rel="noreferrer">Download CSV</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`${pdfBase}?report=trial-balance&company_id=${userId}&start=${start}&end=${end}`} target="_blank" rel="noreferrer">PDF</a>
                    </Button>
                  </div>
                  <ReportTable rows={tbRows} columns={["code","name","type","debit","credit","net"]} />
                </div>
              )
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function AgingTable({ rows }: { rows: any[] }) {
  const columns = ["id","contact_id","date","due_date","total","paid","balance","bucket"];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr>{columns.map((c)=>(<th key={c} className="text-left p-2 border-b">{c}</th>))}</tr></thead>
        <tbody>
          {rows.map((r,i)=>(
            <tr key={i} className="border-b">
              <td className="p-2">{r.invoice_id || r.bill_id}</td>
              <td className="p-2">{r.contact_id}</td>
              <td className="p-2">{r.date}</td>
              <td className="p-2">{r.due_date}</td>
              <td className="p-2">{r.total}</td>
              <td className="p-2">{r.paid}</td>
              <td className="p-2">{r.balance}</td>
              <td className="p-2">{r.bucket}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ARAging({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const base = `${import.meta.env.VITE_SUPABASE_URL}`;
  const pdfBase = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reports-pdf`;
  useEffect(()=>{
    (async()=>{
      const { data } = await supabase.from('v_ar_aging').select('*').eq('company_id', userId);
      setRows(data || []);
    })();
  },[userId]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={`${base}/rest/v1/v_ar_aging?company_id=eq.${userId}&select=*`} target="_blank" rel="noreferrer">CSV/JSON</a>
        </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`${pdfBase}?report=ar-aging&company_id=${userId}`} target="_blank" rel="noreferrer">PDF</a>
          </Button>
      </div>
      <AgingTable rows={rows} />
    </div>
  );
}

function APAging({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const base = `${import.meta.env.VITE_SUPABASE_URL}`;
  useEffect(()=>{
    (async()=>{
      const { data } = await supabase.from('v_ap_aging').select('*').eq('company_id', userId);
      setRows(data || []);
    })();
  },[userId]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={`${base}/rest/v1/v_ap_aging?company_id=eq.${userId}&select=*`} target="_blank" rel="noreferrer">CSV/JSON</a>
        </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`${pdfBase}?report=ap-aging&company_id=${userId}`} target="_blank" rel="noreferrer">PDF</a>
          </Button>
      </div>
      <AgingTable rows={rows} />
    </div>
  );
}
