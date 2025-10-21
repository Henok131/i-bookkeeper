import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type CashflowPoint = { date: string; balance: number };

type IncomePoint = { month: string; income: number };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const path = url.pathname.split("/").pop();
    const company_id = url.searchParams.get('company_id') || '';
    if (!company_id) return new Response(JSON.stringify({ error: 'company_id required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    if (path === 'cashflow') {
      // naive projection: start from sum of assets-equity-liability from recent balance sheet and apply invoice/bill due flows
      const today = new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const days = [0,1,2,3,4,5,6,7,14,21,30,45,60,75,90];

      // Open invoices/bills
      const { data: ar } = await supabase.from('v_ar_aging').select('due_date,total,paid').eq('company_id', company_id);
      const { data: ap } = await supabase.from('v_ap_aging').select('due_date,total,paid').eq('company_id', company_id);

      let balance = 0; // placeholder; could read last cash account net
      const points: CashflowPoint[] = [];

      for (const d of days) {
        const date = new Date(start.getTime() + d*24*60*60*1000);
        const ds = date.toISOString().slice(0,10);
        const inflow = (ar||[]).filter(x=>x.due_date && x.due_date<=ds).reduce((s,x)=>s+Number(x.total - x.paid),0);
        const outflow = (ap||[]).filter(x=>x.due_date && x.due_date<=ds).reduce((s,x)=>s+Number(x.total - x.paid),0);
        balance += inflow - outflow;
        points.push({ date: ds, balance: Math.round(balance*100)/100 });
      }

      return new Response(JSON.stringify({ points }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (path === 'income') {
      // 12-month income trend from journal_lines for income accounts
      const end = new Date();
      const start = new Date(end.getFullYear()-1, end.getMonth(), 1);
      const { data } = await supabase.rpc('fn_profit_and_loss', { _company: company_id, _start: start.toISOString().slice(0,10), _end: end.toISOString().slice(0,10) });
      // collapse to total income
      const incomeTotal = (data||[]).filter((r:any)=>r.type==='income').reduce((s:number,r:any)=>s+Number(r.amount||0),0);
      const arr: IncomePoint[] = [];
      for (let i=11;i>=0;i--) {
        const m = new Date(end.getFullYear(), end.getMonth()-i, 1);
        arr.push({ month: m.toISOString().slice(0,7), income: Math.round((incomeTotal/12)*100)/100 });
      }
      return new Response(JSON.stringify({ points: arr }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Unknown path' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    console.error('[forecast] Error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
