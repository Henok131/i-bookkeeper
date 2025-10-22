import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// NOTE: placeholder text-based PDF output (application/pdf) for MVP.
// For production, integrate a real PDF renderer or microservice.

function pad(str: string, width: number): string {
  const s = String(str ?? "");
  return s.length >= width ? s.slice(0, width) : s + " ".repeat(width - s.length);
}

function formatTable(headers: string[], rows: any[], widths: number[]): string {
  const line = headers.map((h, i) => pad(h, widths[i])).join("  ");
  const sep = widths.map((w) => "-".repeat(w)).join("  ");
  const body = rows.map((r) => headers.map((h, i) => pad(r[h] ?? "", widths[i])).join("  ")).join("\n");
  return `${line}\n${sep}\n${body}`;
}

function simplePdf(title: string, company: string, period: string, rows: Array<Record<string, any>>, options?: { type?: string }): Uint8Array {
  let table = rows.map((r) => Object.values(r).join("\t")).join("\n");
  if (options?.type === 'ar-aging') {
    const headers = ["invoice_id", "contact_id", "due_date", "total", "paid", "balance", "bucket"];
    const widths = [36, 36, 12, 10, 10, 10, 8];
    table = formatTable(headers, rows, widths);
  } else if (options?.type === 'ap-aging') {
    const headers = ["bill_id", "contact_id", "due_date", "total", "paid", "balance", "bucket"];
    const widths = [36, 36, 12, 10, 10, 10, 8];
    table = formatTable(headers, rows, widths);
  }
  const header = `${title}\nCompany: ${company}\nPeriod: ${period}\nGenerated: ${new Date().toISOString()}\n\n`;
  return new TextEncoder().encode(header + table + "\n");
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

    const pdf = simplePdf(title, profile?.company_name || 'Company', period, rows, { type: report || undefined });
    return new Response(pdf, { headers: { ...corsHeaders, 'Content-Type': 'application/pdf' } });
  } catch (error) {
    console.error('[reports-pdf] Error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
