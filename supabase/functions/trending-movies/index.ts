// DESATIVADA em 12/08/2026 — código redundante: o endpoint tmdb-proxy generico
// ja cobre esse mesmo caso (trending/movie/week), e e o que lib/tmdb.ts realmente
// usa hoje (getTrending()). Mantida como arquivo (sem capacidade de deletar
// function diretamente), mas neutralizada.
//
// 10/12/2026 (check-up da loja): o arquivo do repositório ainda tinha o código
// antigo; agora é igual ao que está no ar, para um deploy a partir do
// repositório não trazer a versão perigosa de volta.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 204 });
  }

  console.warn('BLOCKED: trending-movies was called but is permanently disabled (redundant with tmdb-proxy, decommissioned 12/08/2026).');

  return new Response(
    JSON.stringify({
      error: 'This endpoint has been permanently disabled. Use tmdb-proxy instead.',
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 403,
    }
  );
});
