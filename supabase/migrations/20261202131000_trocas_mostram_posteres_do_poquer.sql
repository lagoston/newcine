-- Trocas: a coleção do amigo mostra também os pôsteres do pôquer (02/12/2026).
--
-- Pedido do Bruno: "Esses posteres do poker estão aparecendo na coleção dos
-- usuário para outros verem? se não estão deveriam, mesmo que não sejam
-- possiveis de serem trocados".
--
-- Não apareciam: o único lugar em que alguém vê a coleção de outra pessoa é a
-- mesa da troca (só entre amigos), e get_trade_board tirava da lista os
-- exclusivos do Pôster Poker, os dourados e os prêmios da mesa (tradeable =
-- false), porque não entram em trocas.
--
-- Agora get_trade_board devolve também 'theirs_locked': os pôsteres do amigo
-- que não entram em trocas (exclusivo do pôquer, dourado ou prêmio da mesa),
-- com 'tradeable' = false. O site novo mostra na coleção do amigo, sem deixar
-- escolher. 'mine' e 'theirs' não mudam (o APK antigo continua igual e não vê
-- a lista nova). Os pôsteres apostados numa partida aberta continuam fora.
--
-- Partindo da definição que estava no banco (lida em 02/12/2026).
create or replace function public.get_trade_board(p_friend uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  order_r constant text[] := array['legendary', 'epic', 'rare', 'common'];
  order_e constant text[] := array['ultra_red', 'negative', 'holo', 'none'];
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not are_friends(v_uid, p_friend) then
    raise exception 'not_friends';
  end if;
  -- 03/11/2026 (pôquer): pôster ganho na mesa (tradeable = false) não entra em trocas.
  -- 03/11/2026 (Pôster Poker): nem exclusivo, nem gold, nem apostado numa partida aberta.
  return jsonb_build_object(
    'mine', coalesce((
      select jsonb_agg(poster_item_json(pi) || jsonb_build_object('effect', up.effect, 'other_has', jackpot_owns(p_friend, up.item_id, up.effect),
                                                                  'reserved', jackpot_offer_reserved(v_uid, up.item_id, up.effect))
                       order by array_position(order_r, pi.rarity), array_position(order_e, up.effect), pi.id)
        from user_posters up join poster_items pi on pi.id = up.item_id
       where up.user_id = v_uid and up.reset_at is null and pi.is_active and up.tradeable
         and pi.exclusive is null and up.effect <> 'gold' and not poker_poster_staked(up.user_id, up.item_id, up.effect)), '[]'::jsonb),
    'theirs', coalesce((
      select jsonb_agg(poster_item_json(pi) || jsonb_build_object('effect', up.effect, 'other_has', jackpot_owns(v_uid, up.item_id, up.effect))
                       order by array_position(order_r, pi.rarity), array_position(order_e, up.effect), pi.id)
        from user_posters up join poster_items pi on pi.id = up.item_id
       where up.user_id = p_friend and up.reset_at is null and pi.is_active and up.tradeable
         and pi.exclusive is null and up.effect <> 'gold' and not poker_poster_staked(up.user_id, up.item_id, up.effect)), '[]'::jsonb),
    -- 02/12/2026: o que o amigo tem e não entra em trocas, só para ver
    'theirs_locked', coalesce((
      select jsonb_agg(poster_item_json(pi) || jsonb_build_object('effect', up.effect, 'other_has', jackpot_owns(v_uid, up.item_id, up.effect),
                                                                  'tradeable', false)
                       order by array_position(order_r, pi.rarity), pi.id, up.effect)
        from user_posters up join poster_items pi on pi.id = up.item_id
       where up.user_id = p_friend and up.reset_at is null
         and (pi.exclusive is not null or up.effect = 'gold' or not up.tradeable)
         and not poker_poster_staked(up.user_id, up.item_id, up.effect)), '[]'::jsonb)
  );
end;
$function$;

-- A lista de amigos da troca conta também os pôsteres do pôquer (a conta é a
-- que aparece em "N pôsteres" e libera abrir a coleção do amigo). Partindo da
-- definição que estava no banco (lida em 02/12/2026); só a condição da conta
-- mudou (antes só pi.is_active, que deixa de fora os exclusivos do pôquer).
create or replace function public.get_trade_friends()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  return coalesce((
    select jsonb_agg(x order by (x->>'posters')::int desc, lower(x->>'username'))
      from (
        select jsonb_build_object(
                 'id', p.id, 'username', p.username, 'avatar_url', p.avatar_url,
                 'posters', (select count(*) from user_posters up join poster_items pi on pi.id = up.item_id
                              where up.user_id = p.id and up.reset_at is null and (pi.is_active or pi.exclusive is not null))) x
          from friendships f
          join profiles p on p.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
         where f.status = 'accepted' and (f.requester_id = v_uid or f.addressee_id = v_uid)
           and not exists (select 1 from bot_accounts b where b.user_id = p.id)
      ) s), '[]'::jsonb);
end;
$function$;
