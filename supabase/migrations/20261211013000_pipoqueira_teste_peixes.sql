-- 11/12/2026 — Pipoqueira: o painel de teste da Conta Diretor ganha a comida e a fome dos peixes.
--
-- Pedido do Bruno: "da mesma forma que consigo ativar a sujeira do aquario para
-- testar com a conta diretor, seria interessante eu ter controle para simular a
-- alimentação e morte dos peixes, para ver se esta tudo coerente e funcionando".
--
-- popcorn_test (só a Conta Diretor) ganha dois pedidos:
-- - 'fish': põe um peixe sorteado entre as 15 espécies no aquário (precisa do
--   aquário e de lugar: 8 contando os mortos). Erros: 'no_tank', 'tank_full'.
-- - 'hunger' com p_n horas: todos os peixes vivos ficam como se a última comida
--   tivesse sido há p_n horas (0 a 300). As regras são as de sempre
--   (popcorn_fish_hp): até 7 dias de barriga cheia, do 7º ao 10º a vida cai, no
--   10º o peixe morre; e dá para alimentar quando a comida mais antiga passou de
--   24 horas. O painel usa 25 h (a comida liberada), 192 h (8 dias, com fome),
--   228 h (9 dias e meio, quase morrendo) e 241 h (morre de fome). Erro: 'no_fish'.
-- O resto da função é o do banco (pg_get_functiondef de 11/12/2026, tarde).

create or replace function public.popcorn_test(p_what text, p_n integer default null::integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_n int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not public.is_director_user(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  perform popcorn_player(v_uid);
  if p_what = 'friends' then
    update popcorn_players set test_friends = case when coalesce(p_n, 1) >= 1 then 1 else 0 end, updated_at = now() where user_id = v_uid;
  elsif p_what = 'popcorn' then
    v_n := greatest(1, least(100, coalesce(p_n, 10)));
    update popcorn_players set popcorn = popcorn + v_n, updated_at = now() where user_id = v_uid;
    insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, v_n, 'teste', 'painel de teste');
  elsif p_what = 'bait' then
    update popcorn_players set bait = least(5, bait + 1), updated_at = now() where user_id = v_uid;
  elsif p_what = 'dirty' then
    -- o vidro como se a última limpeza tivesse sido há 25 horas
    update popcorn_players set cleaned_at = now() - interval '25 hours', updated_at = now() where user_id = v_uid;
  elsif p_what = 'fish' then
    -- 11/12/2026: um peixe sorteado no aquário (barriga cheia, como recém-pescado)
    if not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = 'tank') then
      return jsonb_build_object('ok', false, 'error', 'no_tank');
    end if;
    if (select count(*) from popcorn_fish f where f.user_id = v_uid and f.gone_at is null) >= 8 then
      return jsonb_build_object('ok', false, 'error', 'tank_full');
    end if;
    insert into popcorn_fish (user_id, species)
    select v_uid, s.id from popcorn_species s order by random() limit 1;
  elsif p_what = 'hunger' then
    -- 11/12/2026: a última comida dos peixes vivos como se tivesse sido há p_n horas
    v_n := greatest(0, least(300, coalesce(p_n, 25)));
    update popcorn_fish set fed_at = now() - make_interval(hours => v_n)
     where user_id = v_uid and gone_at is null and popcorn_fish_hp(fed_at) > 0;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_fish');
    end if;
  else
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return popcorn_state(v_uid);
end;
$function$;
