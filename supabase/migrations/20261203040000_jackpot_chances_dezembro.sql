-- Poster Jackpot: chances novas e menos efeito na ficha comum (03/12/2026).
--
-- Pedido do Bruno: "Vamos alterar as probabilidades da roleta mais uma vez,
-- lendário 1%, épico 8%, raro 35%, e comum 56%. E qual a chance de sair efeito
-- em ficha comum mesmo? Vamos reduzir também"
--
--   1. Giro com ficha: comum 56%, raro 35%, épico 8%, lendário 1% (antes
--      56/32/9/3). O Giro da Sorte não muda (raro 20%, épico 50%, lendário 30%).
--   2. Efeito na ficha comum: 3% dos giros (antes 5%). Vale também para o giro
--      com o bônus do Giro da Sorte (que é um giro com ficha comum) e para a
--      ficha lendária, que segue a conta da comum. Quando sai efeito, a divisão
--      continua 80 / 15 / 5. A ficha especial continua sempre com efeito.
--      O Bruno não deu o número: 3% foi a escolha (o piso do contrato é um
--      número inteiro, então 3 e não 2,5).
--   3. O piso de efeito do contrato da Cobra (contract_effect_floor) acompanha:
--      3 (antes 5). A tela do contrato diz "Sem nenhum, a chance é 3%, a mesma
--      de um giro", e o piso existe para que um contrato sem efeito não seja
--      pior que girar.
--
-- O jackpot_pull do banco tem partes que não moram neste repositório, então esta
-- migração NÃO recria a função a partir de um arquivo (mesmo padrão de
-- 20261116220000_jackpot_odds.sql): lê a definição atual do banco, troca só os
-- dois trechos (cada um precisa aparecer exatamente uma vez) e confere que o
-- resultado é a definição antiga com só esses trechos trocados. Se algum trecho
-- tiver mudado, ela para com erro e nada muda. Nenhum formato de resposta muda:
-- o APK antigo continua girando normalmente (só o letreiro dele mostra as
-- chances antigas até o próximo build).

-- ---------------------------------------------------------------------------
-- 1 e 2. jackpot_pull: as chances do giro com ficha e o efeito da ficha comum
-- ---------------------------------------------------------------------------
do $mig$
declare
  v_old1 text := $old$    -- 25/11/2026 (pedido do Bruno): comum 56%, raro 32%, épico 9%, lendário 3%
    -- (antes raro 28% e épico 13%: os 4 pontos do épico foram para o raro)
    v_rarity := case when r < 0.03 then 'legendary' when r < 0.12 then 'epic' when r < 0.44 then 'rare' else 'common' end;$old$;
  v_new1 text := $new$    -- 03/12/2026 (pedido do Bruno): comum 56%, raro 35%, épico 8%, lendário 1%
    -- (antes raro 32%, épico 9% e lendário 3%)
    v_rarity := case when r < 0.01 then 'legendary' when r < 0.09 then 'epic' when r < 0.44 then 'rare' else 'common' end;$new$;
  v_old2 text := $old$  if p_kind = 'special' or random() < 0.05 then$old$;
  v_new2 text := $new$  -- 03/12/2026 (pedido do Bruno): a ficha comum sai com efeito em 3% dos giros (antes 5%)
  if p_kind = 'special' or random() < 0.03 then$new$;
  v_def text;
  v_before text;
  v_after text;
begin
  v_def := pg_get_functiondef('public.jackpot_pull(text)'::regprocedure);
  select prosrc into v_before from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if (length(v_before) - length(replace(v_before, v_old1, ''))) <> length(v_old1) then
    raise exception 'jackpot_pull: o trecho das chances não aparece exatamente uma vez';
  end if;
  if (length(v_before) - length(replace(v_before, v_old2, ''))) <> length(v_old2) then
    raise exception 'jackpot_pull: o trecho do efeito não aparece exatamente uma vez';
  end if;
  execute replace(replace(v_def, v_old1, v_new1), v_old2, v_new2);
  select prosrc into v_after from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if v_after is distinct from replace(replace(v_before, v_old1, v_new1), v_old2, v_new2) then
    raise exception 'jackpot_pull: o resultado não é a definição antiga com só as chances e o efeito trocados';
  end if;
end
$mig$;

-- ---------------------------------------------------------------------------
-- 2. jackpot_pull_legend: a ficha lendária segue o efeito da ficha comum
-- ---------------------------------------------------------------------------
do $mig$
declare
  v_old text := $old$  -- o efeito: a conta da ficha comum (5% de sair com efeito; 80 / 15 / 5)
  if random() < 0.05 then$old$;
  v_new text := $new$  -- o efeito: a conta da ficha comum (3% de sair com efeito desde 03/12/2026,
  -- antes 5%; 80 / 15 / 5)
  if random() < 0.03 then$new$;
  v_def text;
  v_before text;
  v_after text;
begin
  v_def := pg_get_functiondef('public.jackpot_pull_legend()'::regprocedure);
  select prosrc into v_before from pg_proc where oid = 'public.jackpot_pull_legend()'::regprocedure;
  if (length(v_before) - length(replace(v_before, v_old, ''))) <> length(v_old) then
    raise exception 'jackpot_pull_legend: o trecho do efeito não aparece exatamente uma vez';
  end if;
  execute replace(v_def, v_old, v_new);
  select prosrc into v_after from pg_proc where oid = 'public.jackpot_pull_legend()'::regprocedure;
  if v_after is distinct from replace(v_before, v_old, v_new) then
    raise exception 'jackpot_pull_legend: o resultado não é a definição antiga com só o efeito trocado';
  end if;
end
$mig$;

-- ---------------------------------------------------------------------------
-- 3. O piso de efeito do contrato acompanha a ficha comum
-- ---------------------------------------------------------------------------
alter table public.poster_jackpot_settings
  alter column contract_effect_floor set default 3;

update public.poster_jackpot_settings
   set contract_effect_floor = 3
 where id = true;

comment on column public.poster_jackpot_settings.contract_effect_floor is
  'Contrato da Cobra: a chance mínima de efeito (em %), a mesma de um giro com ficha comum (3 desde 03/12/2026; antes 5).';
