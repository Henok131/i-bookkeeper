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
    const { userId } = await req.json();
    
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );


    // Get user's transactions
    const { data: transactions } = await supabaseClient
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .limit(100);

    if (!transactions || transactions.length === 0) {
      return new Response(
        JSON.stringify({
          trends: "No transaction data available yet.",
          categories: "Upload receipts to see spending breakdown.",
          recommendations: ["Start uploading receipts to get personalized insights"]
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Prepare transaction summary for AI
    const summary = {
      totalTransactions: transactions.length,
      totalAmount: transactions.reduce((sum, t) => sum + Number(t.amount), 0),
      categories: transactions.reduce((acc: any, t) => {
        acc[t.category] = (acc[t.category] || 0) + Number(t.amount);
        return acc;
      }, {}),
      recentTransactions: transactions.slice(0, 20).map(t => ({
        date: t.date,
        amount: t.amount,
        category: t.category,
        description: t.description
      }))
    };

    // Deterministic, non-AI fallback summary
    const topCategory = Object.entries(summary.categories)
      .sort((a: any, b: any) => Number(b[1]) - Number(a[1]))[0]?.[0];
    const last5 = summary.recentTransactions.slice(0, 5);

    const insights = {
      trends: topCategory
        ? `Top category is ${topCategory} with $${summary.categories[topCategory].toFixed(2)} spent. ${summary.totalTransactions} transactions totaling $${summary.totalAmount.toFixed(2)}.`
        : `No dominant category. ${summary.totalTransactions} transactions totaling $${summary.totalAmount.toFixed(2)}.`,
      categories: `Top categories: ${Object.entries(summary.categories)
        .slice(0, 3)
        .map(([k, v]: any) => `${k}: $${Number(v).toFixed(2)}`)
        .join(", ")}`,
      recommendations: [
        "Review top 3 categories for potential savings",
        "Set monthly budget limits for overspending areas",
        "Consolidate recurring subscriptions where possible",
      ],
    };

    return new Response(
      JSON.stringify(insights),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error generating insights:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});