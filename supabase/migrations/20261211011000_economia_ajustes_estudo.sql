-- 11/12/2026: ajustes do "Estudo: a economia do CineOracle", aplicados a pedido do Bruno.
-- Valores antigos anotados em cada passo, para voltar atrás.

create or replace function pg_temp.swap(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text;
begin
  d := pg_get_functiondef(('public.' || p_fn)::regproc);
  if position(p_old in d) = 0 then
    raise exception 'trecho não encontrado em %: %', p_fn, p_old;
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. Pesca: ficha lendária 1 -> 0,5 e peixe lendário 2 -> 1 (antes: array[38, 16, 5, 1, 22, 11, 5, 2])
select pg_temp.swap('popcorn_board_make',
  'w := array[38, 16, 5, 1, 22, 11, 5, 2]::numeric[];',
  'w := array[38, 16, 5, 0.5, 22, 11, 5, 1]::numeric[];');

-- 2. Convite conta só para quem convida (antes: inviter_id = p_uid or invitee_id = p_uid).
--    O convidado fica com as 3 fichas especiais do convite (o robô e o Zima são de quem convida).
select pg_temp.swap('popcorn_invites',
  'and (r.inviter_id = p_uid or r.invitee_id = p_uid)) end;',
  'and r.inviter_id = p_uid) end;');

-- 3a. A pipoqueira já começa com 3 saquinhos prontos (antes: cook_from = now())
select pg_temp.swap('popcorn_player',
  'insert into popcorn_players (user_id, cook_from) values (p_uid, now()) on conflict do nothing;',
  'insert into popcorn_players (user_id, cook_from) values (p_uid, now() - interval ''72 hours'') on conflict do nothing;');

-- 3b. Aquário de 30 para 20 pipocas
update popcorn_shop set price = 20 where id = 'tank' and price = 30;

-- 5. Trilha de login: perder um dia pausa a semana (antes: voltava ao dia 1)
select pg_temp.swap('jackpot_claim_daily',
  'v_step := case when t.last_day = v_day - 1 then t.day + 1 else 1 end;',
  'v_step := t.day + 1;');
select pg_temp.swap('jackpot_trail_json',
  'v_done := case when v_alive then t.day else 0 end;',
  'v_done := t.day;');
select pg_temp.swap('jackpot_trail_json',
  '''broken'', v_has and t.day > 0 and not v_alive,',
  '''broken'', false,');

-- 6. Missões da pipoqueira: avaliar 1 de 6 h para 8 h, marcar 1 de 8 h para 4 h
select pg_temp.swap('popcorn_missions',
  'values (''rate1'', ''rate'', 1, 6, 1), (''watch1'', ''watchlist'', 1, 8, 2), (''rate3'', ''rate'', 3, 12, 3)',
  'values (''rate1'', ''rate'', 1, 8, 1), (''watch1'', ''watchlist'', 1, 4, 2), (''rate3'', ''rate'', 3, 12, 3)');

-- 7. Peixe morto dá sempre ficha comum (antes: épico e lendário davam especial)
select pg_temp.swap('aquarium_collect',
  'v_prize := case when v_rarity in (''epic'', ''legendary'') then ''special'' else ''chip'' end;',
  'v_prize := ''chip'';');

-- 8. OVNI acima de 150 pôsteres: 10% em vez de zero
select pg_temp.swap('jackpot_ufo_chance',
  'when o.n > s.ufo_stop_at then 0',
  'when o.n > s.ufo_stop_at then 0.10');
