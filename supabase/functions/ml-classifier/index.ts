import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

interface ClassifyRequest {
  userId?: string;
  description?: string;
  amount?: number | string;
  text?: string;
}

interface ClassifyResponse {
  category: string;
  confidence: number;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { description, amount, text }: ClassifyRequest = await req.json();

    let category = "other";
    let confidence = 0.6;

    const desc = `${description || ""} ${text || ""}`.toLowerCase();
    const amt = typeof amount === 'string' ? Number(parseFloat(amount)) : Number(amount || 0);

    const rules: Array<{ match: (s: string) => boolean; category: string }> = [
      { match: s => /uber|lyft|taxi|fuel|gas|shell|chevron/.test(s), category: 'transportation' },
      { match: s => /walmart|costco|target|staples|office|paper|pen|amazon/.test(s), category: 'office_supplies' },
      { match: s => /restaurant|diner|mcdonald|burger|pizza|cafe|coffee|starbucks|lidl|aldi|grocery|grocer/.test(s), category: 'food_dining' },
      { match: s => /aws|gcp|azure|consult|service|saas|subscription/.test(s), category: 'services' },
      { match: s => /hotel|airbnb|flight|airlines|booking|expedia/.test(s), category: 'travel' },
      { match: s => /doctor|clinic|pharmacy|medic|dental|hospital/.test(s), category: 'healthcare' },
      { match: s => /insurance|premium|insur/.test(s), category: 'insurance' },
      { match: s => /rent|mortgage|landlord/.test(s), category: 'rent_mortgage' },
      { match: s => /electric|water|gas bill|utility|utilities|comcast|verizon|internet/.test(s), category: 'utilities' },
      { match: s => /camera|laptop|printer|equipment|machinery/.test(s), category: 'equipment' },
      { match: s => /tax\b|irs|vat|sales tax/.test(s), category: 'taxes' },
      { match: s => /movie|theater|netflix|spotify|entertainment/.test(s), category: 'entertainment' },
    ];

    for (const r of rules) {
      if (r.match(desc)) {
        category = r.category;
        confidence = 0.8;
        break;
      }
    }

    // simple amount-based heuristic bumps
    if (amt > 1000 && category === 'food_dining') confidence = 0.5; // unlikely food

    // Normalize unexpected category values
    const allowed = new Set([
      "food_dining","transportation","utilities","rent_mortgage","office_supplies","equipment","services","travel","entertainment","healthcare","insurance","taxes","other",
    ]);
    if (!allowed.has(category)) category = "other";

    const resp: ClassifyResponse = { category, confidence };
    return new Response(JSON.stringify(resp), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("[ml-classifier] Error", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
