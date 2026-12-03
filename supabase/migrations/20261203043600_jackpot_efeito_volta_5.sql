-- Poster Jackpot: o efeito da ficha comum volta a 5% (03/12/2026).
--
-- Às 01h a migração 20261203040000_jackpot_chances_dezembro.sql baixou o efeito
-- da ficha comum de 5% para 3% (o Bruno tinha pedido para reduzir, sem número).
-- Às 01h36 o Bruno: "Era apenas 5% a chance de efeito? Pode manter então".
-- Então o efeito volta a 5%, e só ele: as chances novas da roleta (comum 56%,
-- raro 35%, épico 8%, lendário 1%) ficam.
--
--   • jackpot_pull: a ficha comum (com ou sem o bônus do Giro da Sorte) sai com
--     efeito em 5% dos giros; a especial continua sempre com efeito;
--   • jackpot_pull_legend: a ficha lendária segue a comum (5%);
--   • contract_effect_floor volta a 5 (a mesma chance de um giro com ficha comum).
--
-- Mesmo padrão das anteriores: lê a definição atual do banco, troca só o trecho
-- (que precisa aparecer exatamente uma vez) e confere o resultado. O jackpot_pull
-- do banco tem partes que não moram neste repositório.

do $mig$
declare
  v_old text := $old$  -- 03/12/2026 (pedido do Bruno): a ficha comum sai com efeito em 3% dos giros (antes 5%)
  if p_kind = 'special' or random() < 0.03 then$old$;
  v_new text := $new$  -- 03/12/2026: a ficha comum sai com efeito em 5% dos giros (foi a 3% às 01h e voltou
  -- a 5% a pedido do Bruno: "Era apenas 5% a chance de efeito? Pode manter então")
  if p_kind = 'special' or random() < 0.05 then$new$;
  v_def text;
  v_before text;
  v_after text;
begin
  v_def := pg_get_functiondef('public.jackpot_pull(text)'::regprocedure);
  select prosrc into v_before from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if (length(v_before) - length(replace(v_before, v_old, ''))) <> length(v_old) then
    raise exception 'jackpot_pull: o trecho do efeito não aparece exatamente uma vez';
  end if;
  execute replace(v_def, v_old, v_new);
  select prosrc into v_after from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if v_after is distinct from replace(v_before, v_old, v_new) then
    raise exception 'jackpot_pull: o resultado não é a definição antiga com só o efeito trocado';
  end if;
end
$mig$;

do $mig$
declare
  v_old text := $old$  -- o efeito: a conta da ficha comum (3% de sair com efeito desde 03/12/2026,
  -- antes 5%; 80 / 15 / 5)
  if random() < 0.03 then$old$;
  v_new text := $new$  -- o efeito: a conta da ficha comum (5% de sair com efeito; 80 / 15 / 5)
  if random() < 0.05 then$new$;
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

alter table public.poster_jackpot_settings
  alter column contract_effect_floor set default 5;

update public.poster_jackpot_settings
   set contract_effect_floor = 5
 where id = true;

comment on column public.poster_jackpot_settings.contract_effect_floor is
  'Contrato da Cobra: a chance mínima de efeito (em %), a mesma de um giro com ficha comum (5).';
