import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const pathname = url.pathname.split("/").pop();
    const { company_id, start, end, as_of, format } = Object.fromEntries(url.searchParams.entries());
    if (!company_id) return new Response(JSON.stringify({ error: "company_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    if (pathname === 'trial-balance') {
      const { data, error } = await supabase.rpc('fn_trial_balance', { _company: company_id, _start: start, _end: end });
      if (error) throw error;
      if (format === 'csv') {
        const header = 'code,name,type,debit,credit,net\n';
        const rows = (data || []).map((r: any) => `${r.code},${r.name},${r.type},${r.debit},${r.credit},${r.net}`).join('\n');
        return new Response(header + rows, { headers: { ...corsHeaders, 'Content-Type': 'text/csv' } });
      }
      return new Response(JSON.stringify({ rows: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (pathname === 'profit-loss') {
      const { data, error } = await supabase.rpc('fn_profit_and_loss', { _company: company_id, _start: start, _end: end });
      if (error) throw error;
      return new Response(JSON.stringify({ rows: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (pathname === 'balance-sheet') {
      const { data, error } = await supabase.rpc('fn_balance_sheet', { _company: company_id, _as_of: as_of });
      if (error) throw error;
      return new Response(JSON.stringify({ rows: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Unknown report' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    console.error('[reports] Error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
