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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("Missing LOVABLE_API_KEY in environment");
    }

    const prompt = `Classify this expense and return strict JSON with keys: category, confidence.\n` +
      `Valid categories: food_dining, transportation, utilities, rent_mortgage, office_supplies, equipment, services, travel, entertainment, healthcare, insurance, taxes, other.\n` +
      `Description: ${description ?? ""}\n` +
      `Amount: ${amount ?? ""}\n` +
      `Text: ${(text ?? "").slice(0, 2000)}`;

    let category = "other";
    let confidence = 0.5;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are a precise expense classifier. Output only JSON." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (aiResponse.ok) {
      const aiJson = await aiResponse.json();
      try {
        const parsed = JSON.parse(aiJson?.choices?.[0]?.message?.content ?? "{}");
        if (typeof parsed?.category === "string") category = String(parsed.category);
        if (typeof parsed?.confidence === "number") confidence = Number(parsed.confidence);
      } catch {
        // ignore JSON parse errors, keep defaults
      }
    }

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
