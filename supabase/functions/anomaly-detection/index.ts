import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { userId, days = 60 } = await req.json();
    if (!userId) return new Response(JSON.stringify({ error: 'userId required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const since = new Date(Date.now() - days*24*60*60*1000).toISOString().slice(0,10);
    const { data: txs } = await supabase
      .from('transactions')
      .select('id, amount, vendor, description, date')
      .eq('user_id', userId)
      .gte('date', since)
      .limit(1000);

    const flagged: any[] = [];
    const byCat: Record<string, number[]> = {};

    // Outlier by simple z-score on absolute amounts per vendor/category surrogate
    for (const t of txs || []) {
      const key = (t.vendor || 'unknown').toLowerCase();
      if (!byCat[key]) byCat[key] = [];
      byCat[key].push(Math.abs(Number(t.amount)));
    }

    const stats: Record<string, { mean: number; sd: number }> = {};
    for (const key of Object.keys(byCat)) {
      const arr = byCat[key];
      const mean = arr.reduce((s,n)=>s+n,0)/arr.length;
      const sd = Math.sqrt(arr.reduce((s,n)=>s+(n-mean)*(n-mean),0)/Math.max(1,arr.length));
      stats[key] = { mean, sd };
    }

    for (const t of txs || []) {
      const key = (t.vendor || 'unknown').toLowerCase();
      const { mean, sd } = stats[key] || { mean: 0, sd: 0 };
      const val = Math.abs(Number(t.amount));
      const z = sd > 0 ? (val - mean) / sd : 0;
      if (z >= 3) {
        flagged.push({ id: t.id, reason: `Outlier amount for vendor ${t.vendor || 'unknown'} (z=${z.toFixed(2)})`, severity: 'high' });
      }
      if (!t.vendor) {
        flagged.push({ id: t.id, reason: 'Missing vendor', severity: 'medium' });
      }
    }

    return new Response(JSON.stringify({ flagged }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    console.error('[anomaly-detection] Error', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
