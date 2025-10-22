import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Line = { account_id: string; amount: number; description?: string; contact_id?: string | null };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { date, memo, reference, company_id, lines }: { date: string; memo?: string; reference?: string; company_id: string; lines: Line[] } = await req.json();

    if (!company_id || !date || !Array.isArray(lines) || lines.length < 2) {
      return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const total = lines.reduce((s, l) => s + Number(l.amount || 0), 0);
    if (Math.round(total * 100) !== 0) {
      return new Response(JSON.stringify({ error: "Lines must balance (sum = 0)" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Create journal entry
    const { data: je, error: jeError } = await supabase
      .from("journal_entries")
      .insert({ company_id, date, memo, reference })
      .select("id")
      .single();

    if (jeError) throw jeError;

    const journal_id = je!.id as string;

    // Insert lines
    const payload = lines.map((l) => ({
      journal_id,
      account_id: l.account_id,
      amount: l.amount,
      description: l.description ?? null,
      contact_id: l.contact_id ?? null,
    }));

    const { error: lineError } = await supabase.from("journal_lines").insert(payload);
    if (lineError) throw lineError;

    return new Response(JSON.stringify({ ok: true, journal_id }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("[post-transaction] Error", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
