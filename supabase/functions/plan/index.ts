import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getLimit(tier: string | null | undefined): number {
  switch ((tier || 'free').toLowerCase()) {
    case 'free': return 2;
    case 'starter': return 50;
    case 'pro': return 200;
    case 'business': return 999999;
    case 'custom': return 999999;
    default: return 2;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const method = req.method.toUpperCase();
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    if (method === 'GET') {
      const userId = url.searchParams.get('userId') || '';
      if (!userId) return new Response(JSON.stringify({ error: 'userId required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: profile, error } = await supabase.from('profiles').select('subscription_tier, monthly_uploads_used').eq('id', userId).single();
      if (error || !profile) return new Response(JSON.stringify({ error: 'profile not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const limit = getLimit(profile.subscription_tier as string);
      return new Response(JSON.stringify({ plan: profile.subscription_tier, uploads_used: profile.monthly_uploads_used, uploads_limit: limit }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (method === 'POST') {
      const { userId, increment } = await req.json();
      if (!userId) return new Response(JSON.stringify({ error: 'userId required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: profile, error } = await supabase.from('profiles').select('subscription_tier, monthly_uploads_used').eq('id', userId).single();
      if (error || !profile) return new Response(JSON.stringify({ error: 'profile not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const limit = getLimit(profile.subscription_tier as string);
      const used = Number(profile.monthly_uploads_used || 0);
      if (used >= limit) return new Response(JSON.stringify({ error: 'Upload limit exceeded. Upgrade to continue.' }), { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (increment) {
        await supabase.rpc('noop');
        await supabase.from('profiles').update({ monthly_uploads_used: used + 1 }).eq('id', userId);
      }
      return new Response(JSON.stringify({ ok: true, uploads_used: used, uploads_limit: limit }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Unknown error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
