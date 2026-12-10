// DESATIVADA em 10/12/2026 (check-up antes da Play Store; claude/loja-android.md).
// Desde 18/11/2026 (Protocolo Reborn) quem calcula o placar de acertos é o
// próprio banco: o gatilho trigger_log_prediction_accuracy deixa a linha
// 'pending' e o cron process_prediction_accuracy_log calcula. Ninguém mais
// chamava esta função, mas ela continuava pública (sem conferir quem chama) e
// escrevendo com a service role. Mantida como arquivo (a ferramenta não apaga
// função de borda), mas neutralizada: sempre recusa a chamada.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve((req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders, status: 204 });
  }

  console.warn('BLOCKED: log-prediction-accuracy was called but is permanently disabled (replaced by the database cron on 18/11/2026).');

  return new Response(JSON.stringify({ error: 'This endpoint has been permanently disabled.' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status: 403,
  });
});
