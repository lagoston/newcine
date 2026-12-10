// DESATIVADA em 10/12/2026 (check-up antes da Play Store; claude/loja-android.md).
// Script de carga de out/2025 (gêneros dos filmes vindos do TMDB, gravados com a
// service role). Nada no site nem no banco chama mais esta função, e qualquer
// um com a chave pública do site podia dispará-la (gasto de TMDB e de banco).
// Mantida como arquivo (a ferramenta não apaga função de borda), mas
// neutralizada: sempre recusa a chamada.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve((req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 204 });
  }

  console.warn('BLOCKED: populate-genres-cache was called but is permanently disabled (one-off loader, decommissioned 10/12/2026).');

  return new Response(JSON.stringify({ error: 'This endpoint has been permanently disabled.' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status: 403,
  });
});
