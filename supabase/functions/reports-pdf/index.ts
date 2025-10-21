import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Minimal PDF using PDFKit-like API isn't available by default in Deno.
// We'll output a very simple PDF (raw) as a placeholder for MVP.
// In production, swap to a robust renderer or call a microservice.

function simplePdf(title: string, company: string, period: string, rows: Array<Record<string, any>>): Uint8Array {
  const content = `${title}\nCompany: ${company}\nPeriod: ${period}\nGenerated: ${new Date().toISOString()}\n\n` +
    rows.map((r) => Object.values(r).join("\t")).join("\n");
  // Return as a fake PDF (really text) for MVP to unblock flow
  return new TextEncoder().encode(content);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const report = url.searchParams.get('report');
    const company_id = url.searchParams.get('company_id') ?? '';
    const start = url.searchParams.get('start') ?? '';
    const end = url.searchParams.get('end') ?? '';
    const as_of = url.searchParams.get('as_of') ?? '';

    let rows: any[] = [];
    let title = 'Report';
    let period = '';

    if (report === 'trial-balance') {
      const { data, error } = await supabase.rpc('fn_trial_balance', { _company: company_id, _start: start, _end: end });
      if (error) throw error;
      rows = data || [];
      title = 'Trial Balance';
      period = `${start} to ${end}`;
    } else if (report === 'profit-loss') {
      const { data, error } = await supabase.rpc('fn_profit_and_loss', { _company: company_id, _start: start, _end: end });
      if (error) throw error;
      rows = data || [];
      title = 'Profit & Loss';
      period = `${start} to ${end}`;
    } else if (report === 'balance-sheet') {
      const { data, error } = await supabase.rpc('fn_balance_sheet', { _company: company_id, _as_of: as_of });
      if (error) throw error;
      rows = data || [];
      title = 'Balance Sheet';
      period = `As of ${as_of}`;
    } else if (report === 'ar-aging') {
      const { data, error } = await supabase.from('v_ar_aging').select('*').eq('company_id', company_id);
      if (error) throw error;
      rows = data || [];
      title = 'AR Aging';
      period = 'As of ' + new Date().toISOString().slice(0,10);
    } else if (report === 'ap-aging') {
      const { data, error } = await supabase.from('v_ap_aging').select('*').eq('company_id', company_id);
      if (error) throw error;
      rows = data || [];
      title = 'AP Aging';
      period = 'As of ' + new Date().toISOString().slice(0,10);
    } else {
      return new Response(JSON.stringify({ error: 'Unknown report' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Company name from profile
    const { data: profile } = await supabase.from('profiles').select('company_name').eq('id', company_id).single();

    const pdf = simplePdf(title, profile?.company_name || 'Company', period, rows);
    return new Response(pdf, { headers: { ...corsHeaders, 'Content-Type': 'application/pdf' } });
  } catch (error) {
    console.error('[reports-pdf] Error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
