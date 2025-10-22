import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Get user from request body
    const { userId } = await req.json().catch(() => ({ userId: undefined }));
    if (!userId) {
      return new Response(JSON.stringify({ error: "Missing userId" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [receiptsCountRes, expensesSumRes, categoryBreakdownRes] = await Promise.all([
      supabase
        .from("receipts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("uploaded_at", startOfMonth.toISOString()),
      supabase
        .from("transactions")
        .select("amount")
        .eq("user_id", userId)
        .gte("date", startOfMonth.toISOString()),
      supabase
        .from("transactions")
        .select("category, amount")
        .eq("user_id", userId)
        .gte("date", startOfMonth.toISOString()),
    ]);

    const totalReceiptsThisMonth = receiptsCountRes.count || 0;
    const totalExpenses = (expensesSumRes.data || []).reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);

    const breakdownMap: Record<string, number> = {};
    for (const row of categoryBreakdownRes.data || []) {
      const cat = row.category || 'other';
      breakdownMap[cat] = (breakdownMap[cat] || 0) + Number(row.amount || 0);
    }

    const breakdown = Object.entries(breakdownMap).map(([category, amount]) => ({ category, amount }));

    return new Response(
      JSON.stringify({
        totalReceiptsThisMonth,
        totalExpenses,
        breakdown,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[analytics] Error", error);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
