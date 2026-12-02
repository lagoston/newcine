-- Poster Jackpot: o Giro da Sorte só com a ficha comum, e sem andar a barra (02/12/2026).
--
-- Pedido do Bruno: "Vamos nerfar do giro da sorte do modal jackpot mais uma vez,
-- atualmente o próprio giro da sorte está contando para enxer a barra do
-- próximo, o que não deve ocorrer, e qualquer ficha pode ser jogado nele, faça
-- com que apenas fichas básicas possam ser usadas no giro da sorte."
--
-- Duas mudanças no jackpot_pull, nenhuma muda o formato do que o site ou o APK
-- antigo recebem:
--
--   1. Só o giro com a ficha comum usa o bônus guardado. Com a ficha especial o
--      giro sai normal (as chances e os efeitos da especial) e o bônus continua
--      guardado para o próximo giro com ficha comum. (A ficha lendária já não
--      usava o bônus: jackpot_pull_legend.)
--   2. O giro que usou o bônus não anda a barra da sorte. Os outros giros com
--      ficha (comum ou especial) continuam andando uma casa.
--
-- O jackpot_pull do banco tem partes que não moram neste repositório, então esta
-- migração NÃO recria a função a partir de um arquivo (mesmo padrão de
-- 20261125190000_jackpot_chances_ovni_numero_vago.sql): lê a definição atual do
-- banco, troca só estes dois trechos (cada um precisa aparecer exatamente uma
-- vez) e confere que o resultado é a definição antiga com só eles trocados. Se
-- algum trecho tiver mudado, ela para com erro e nada muda.
do $mig$
declare
  v_old1 text := $old$  -- 18/11/2026: com um Giro da Sorte guardado, este giro com ficha sai com as chances dele
  v_lucky := w.lucky_spins >= 1;$old$;
  v_new1 text := $new$  -- 18/11/2026: com um Giro da Sorte guardado, este giro com ficha sai com as chances dele
  -- 02/12/2026 (pedido do Bruno): só a ficha comum usa o bônus; a especial gira
  -- normal e o bônus fica guardado
  v_lucky := p_kind = 'normal' and w.lucky_spins >= 1;$new$;
  v_old2 text := $old$  -- todo giro gasta ficha, então todo giro anda a barra (inclusive o que usou o bônus)
  update jackpot_wallets
     set lucky_progress = case when lucky_progress + 1 >= 10 then 0 else lucky_progress + 1 end,
         lucky_spins = lucky_spins + case when lucky_progress + 1 >= 10 then 1 else 0 end
   where user_id = v_uid
  returning lucky_progress = 0 into v_lucky_earned;$old$;
  v_new2 text := $new$  -- o giro com ficha anda a barra; desde 02/12/2026 (pedido do Bruno) o giro
  -- que usou o bônus do Giro da Sorte não anda (sem linha, v_lucky_earned fica
  -- nulo e a resposta diz false)
  update jackpot_wallets
     set lucky_progress = case when lucky_progress + 1 >= 10 then 0 else lucky_progress + 1 end,
         lucky_spins = lucky_spins + case when lucky_progress + 1 >= 10 then 1 else 0 end
   where user_id = v_uid and not v_lucky
  returning lucky_progress = 0 into v_lucky_earned;$new$;
  v_def text;
  v_before text;
  v_after text;
begin
  v_def := pg_get_functiondef('public.jackpot_pull(text)'::regprocedure);
  select prosrc into v_before from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if (length(v_before) - length(replace(v_before, v_old1, ''))) <> length(v_old1) then
    raise exception 'jackpot_pull: o trecho do bônus não aparece exatamente uma vez';
  end if;
  if (length(v_before) - length(replace(v_before, v_old2, ''))) <> length(v_old2) then
    raise exception 'jackpot_pull: o trecho da barra não aparece exatamente uma vez';
  end if;
  execute replace(replace(v_def, v_old1, v_new1), v_old2, v_new2);
  select prosrc into v_after from pg_proc where oid = 'public.jackpot_pull(text)'::regprocedure;
  if v_after is distinct from replace(replace(v_before, v_old1, v_new1), v_old2, v_new2) then
    raise exception 'jackpot_pull: o resultado não é a definição antiga com só os dois trechos trocados';
  end if;
end
$mig$;
