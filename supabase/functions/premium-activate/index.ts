// DESATIVADA em 12/08/2026 — essa function permitia que QUALQUER usuário logado
// concedesse premium + 3000 tickets a si mesmo (ou a qualquer userId informado),
// sem nenhuma verificação de pagamento ou permissão. Achado durante checagem de
// segurança de rotina. Mantida como arquivo (sem capacidade de deletar function
// diretamente), mas neutralizada: sempre recusa a chamada.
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

  console.warn('BLOCKED: premium-activate was called but is permanently disabled (security issue found 12/08/2026).');

  return new Response(
    JSON.stringify({
      error: 'This endpoint has been permanently disabled for security reasons.',
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 403,
    }
  );
});
