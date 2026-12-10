// DESATIVADA em 12/08/2026 — confirmado que nenhum fluxo real do site chama
// essa function. Tanto OraclePrediction.tsx quanto PredictMenuSheet.tsx (os dois
// unicos lugares onde previsoes acontecem) chamam predict-rating diretamente,
// passando o idioma do usuario — a IA ja gera o texto no idioma certo, sem
// etapa de traducao separada. Essa function ficava publica e sem limite de uso,
// um risco de custo indevido na API paga do DeepSeek. Mantida como arquivo (sem
// capacidade de deletar function diretamente), mas neutralizada.
//
// 10/12/2026 (check-up da loja): o arquivo do repositório ainda tinha o código
// antigo; agora é igual ao que está no ar, para um deploy a partir do
// repositório não trazer a versão perigosa de volta.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 204 });
  }

  console.warn('BLOCKED: translate-prediction was called but is permanently disabled (confirmed unused, cost-abuse risk found 12/08/2026).');

  return new Response(
    JSON.stringify({
      error: 'This endpoint has been permanently disabled.',
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 403,
    }
  );
});
