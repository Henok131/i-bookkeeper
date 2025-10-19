// curl example:
// curl -X POST $BASE/process-receipt \
// -H "Authorization: Bearer <SERVICE_ROLE_KEY>" \
// -H "Content-Type: application/json" \
// -d '{"userId":"<uuid>","imageUrl":"https://example.com/receipt.jpg","qrPayload":"{\"amount\":12.50,\"vendor\":\"Lidl\"}"}'

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ---- Interfaces ----
interface ProcessReceiptRequest {
  userId: string;
  imageUrl?: string;
  qrPayload?: string;
}

interface ProcessReceiptResponse {
  merchant: string;
  date: string;
  total: number;
  tax?: number;
  currency: string;
  category: string;
  confidence: number;
  explanation: string;
  flags: string[];
  needs_review: boolean;
}

// ---- CORS ----
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ---- Normalize Vendor ----
const normalizeVendor = (vendor: string): string => {
  return vendor
    .replace(/\*.*/, "") // Remove * and everything after
    .replace(/\d+$/, "") // Remove trailing numbers
    .trim()
    .toLowerCase();
};

// ---- Main Handler ----
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const start = Date.now();
  console.log("[process-receipt] Start");

  try {
    const { userId, imageUrl, qrPayload }: ProcessReceiptRequest = await req.json();

    if (!userId) {
      throw new Error("Missing userId in request body");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("Missing LOVABLE_API_KEY in environment");
    }

    // ---- Parse QR Payload ----
    let qrData: any = null;
    if (qrPayload) {
      try {
        qrData = JSON.parse(qrPayload);
      } catch {
        qrData = { raw: qrPayload };
      }
    }

    // ---- Step 1: OCR or AI Vision ----
    let ocrData: any = null;
    const flags: string[] = [];

    if (imageUrl) {
      const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "system",
              content:
                `Extract all visible receipt data and return strict JSON:
                {"date":"YYYY-MM-DD","vendor":"string","amount":0.00,"tax":0.00,"currency":"USD","items":["item1","item2"],"quality":"clear|blurry"}`,
            },
            {
              role: "user",
              content: [
                { type: "text", text: "Extract all data from this receipt image." },
                { type: "image_url", image_url: { url: imageUrl } },
              ],
            },
          ],
        }),
      });

      if (aiResponse.ok) {
        const aiJson = await aiResponse.json();
        try {
          ocrData = JSON.parse(aiJson?.choices?.[0]?.message?.content ?? "{}");
        } catch {
          console.warn("[process-receipt] AI returned invalid JSON");
        }

        if (ocrData?.quality === "blurry") flags.push("blurry");
      } else {
        console.warn("[process-receipt] AI OCR request failed", aiResponse.status);
      }
    }

    // ---- Step 2: Combine AI + QR Data ----
    const merchant = qrData?.vendor || ocrData?.vendor || "Unknown";
    const date = qrData?.date || ocrData?.date || new Date().toISOString().split("T")[0];
    const total = qrData?.amount || ocrData?.amount || 0;
    const tax = qrData?.tax || ocrData?.tax || 0;
    const currency = qrData?.currency || ocrData?.currency || "USD";

    // ---- Step 3: Detect Mismatches ----
    if (qrData && ocrData && qrData.amount && ocrData.amount) {
      const diff = Math.abs(qrData.amount - ocrData.amount);
      if (diff > Math.max(1, qrData.amount * 0.01)) {
        flags.push("mismatch-total");
      }
    }

    // ---- Step 4: Check Duplicates ----
    const { data: existing } = await supabase
      .from("receipts")
      .select("id")
      .eq("user_id", userId)
      .eq("vendor", merchant)
      .eq("total", total)
      .gte("uploaded_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    if (existing && existing.length > 0) flags.push("duplicate");

    // ---- Step 5: Categorization ----
    const catResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `Categorize this expense. Return JSON:
              {"category":"food_dining|transportation|utilities|rent_mortgage|office_supplies|equipment|services|travel|entertainment|healthcare|insurance|taxes|other",
               "confidence":0.0-1.0,
               "explanation":"string"}`,
          },
          {
            role: "user",
            content: `Vendor: ${merchant}, Amount: ${total}, Items: ${
              ocrData?.items?.join(", ") || "none"
            }`,
          },
        ],
      }),
    });

    let category = "other";
    let confidence = 0.5;
    let explanation = "No explanation provided.";

    if (catResponse.ok) {
      const catJson = await catResponse.json();
      try {
        const catParsed = JSON.parse(catJson?.choices?.[0]?.message?.content ?? "{}");
        category = catParsed.category ?? category;
        confidence = catParsed.confidence ?? confidence;
        explanation = catParsed.explanation ?? explanation;
      } catch {
        console.warn("[process-receipt] Invalid JSON from categorization model");
      }
    }

    const needs_review = confidence < 0.7 || flags.includes("mismatch-total");

    // ---- Step 6: Upsert Vendor ----
    const normalized = normalizeVendor(merchant);
    await supabase
      .from("vendors")
      .upsert(
        { user_id: userId, name: merchant, normalized_name: normalized },
        { onConflict: "user_id,name" }
      );

    const duration = Date.now() - start;
    console.log(`[process-receipt] Completed in ${duration}ms, Flags: ${flags.join(", ")}`);

    const response: ProcessReceiptResponse = {
      merchant,
      date,
      total,
      tax,
      currency,
      category,
      confidence,
      explanation,
      flags,
      needs_review,
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[process-receipt] Error:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
