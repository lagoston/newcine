// DESATIVADA em 10/12/2026 (check-up antes da Play Store; claude/loja-android.md).
// Era uma das primeiras funções do Oráculo, da época dos "tickets" (a moeda
// aposentada no mesmo dia). Nada no site chama mais esta função; ela ainda
// gastava a API do DeepSeek e descontava tickets. Mantida como arquivo (a
// ferramenta não apaga função de borda), mas neutralizada: sempre recusa.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve((req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 204 });
  }

  console.warn('BLOCKED: generate-hypothetical-review was called but is permanently disabled (tickets era, decommissioned 10/12/2026).');

  return new Response(JSON.stringify({ error: 'This endpoint has been permanently disabled.' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status: 403,
  });
});
