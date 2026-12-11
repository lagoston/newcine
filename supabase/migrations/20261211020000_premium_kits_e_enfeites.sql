-- 11/12/2026 — Kits do Aquário e do Pântano e enfeites do aquário só para Premium.
--
-- Pedido do Bruno (11/12/2026, 10h55): "vamos restringir os kits banner e
-- avatar tanto do pantano quanto do aquário apenas para usuários premium, bem
-- como os itens decorativos do aquário."
--
-- O modelo é "pode ter, só usa com Premium":
--   1. Na Banca da Cobra, quem não é Premium não compra o kit do Aquário, o kit
--      do Pântano nem os enfeites (popcorn_buy responde 'premium').
--   2. Quem já tem o kit e não é Premium não veste a moldura nem o banner:
--      is_cosmetic_unlocked dá false para eles. Assim, popcorn_equip_kit,
--      set_user_cosmetic e a limpeza de quando o plano muda
--      (reconcile_user_cosmetics) seguem a mesma regra sem mudar nada nelas.
--      A posse fica guardada em user_cosmetic_unlocks: voltando ao Premium,
--      volta tudo.
--   3. Os enfeites de quem não é Premium não aparecem no aquário (nem no modal,
--      nem no banner), mas continuam na estante (popcorn_owned).
--   4. popcorn_state passa a dizer 'premium' (a pessoa) e, em cada item da
--      banca, 'premium' (o item pede Premium). Só acrescenta.
--
-- Os kits do Jackpot (contrato lendário da Cobra) NÃO mudam: hoje eles valem
-- com ou sem Premium (migração 20261111100000_cobra_kits).
--
-- No dia do pedido, nenhum usuário free tinha esses itens: ninguém perde nada.
--
-- Para voltar atrás sem mexer em código:
--   update popcorn_shop set premium_only = false;
--   update cosmetic_requirements set owned_needs_premium = false;

-- ---------------------------------------------------------------------------
-- 0. Quem é Premium (a mesma conta das molduras Premium em is_cosmetic_unlocked;
--    a conta Diretor conta como Premium, como em todo o resto)
-- ---------------------------------------------------------------------------
create or replace function public.popcorn_is_premium(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.is_director_user(p_uid)
      or coalesce((select p.plan_type = 'premium' or coalesce(p.lifetime_premium, false)
                     from profiles p where p.id = p_uid), false);
$function$;

revoke all on function public.popcorn_is_premium(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. As marcas (o estado antigo é false: é para lá que se volta)
-- ---------------------------------------------------------------------------
alter table public.popcorn_shop
  add column if not exists premium_only boolean not null default false;

update public.popcorn_shop
   set premium_only = true
 where id in ('kit-aquarium', 'kit-swamp') or kind = 'decor';

alter table public.cosmetic_requirements
  add column if not exists owned_needs_premium boolean not null default false;

update public.cosmetic_requirements
   set owned_needs_premium = true
 where (category, cosmetic_id) in (('frame', 'aquarium'), ('banner', 'aquarium'),
                                   ('frame', 'swamp'), ('banner', 'swamp'));

-- ---------------------------------------------------------------------------
-- 2. Vestir: dono sem Premium não usa o item marcado
-- ---------------------------------------------------------------------------
create or replace function public.is_cosmetic_unlocked(p_user_id uuid, p_category text, p_cosmetic_id text)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
DECLARE
  v_req RECORD;
  v_found boolean;
  v_is_premium boolean;
BEGIN
  -- Conta Diretor (16/11/2026): tudo liberado na própria conta, sem gravar posse
  -- (nada vai para as tabelas de conquista: ao largar o papel, volta tudo ao normal)
  IF public.is_director_user(p_user_id) THEN
    RETURN true;
  END IF;

  SELECT * INTO v_req FROM cosmetic_requirements
  WHERE category = p_category AND cosmetic_id = p_cosmetic_id;
  v_found := FOUND;

  -- 11/12/2026: os kits do Aquário e do Pântano, mesmo comprados, só valem com Premium.
  IF v_found AND v_req.owned_needs_premium AND NOT public.popcorn_is_premium(p_user_id) THEN
    RETURN false;
  END IF;

  -- 03/11/2026 (pôquer): moldura ou banner ganho fora de tag/Premium (prêmio
  -- da mesa) vale para sempre, com ou sem Premium.
  IF EXISTS (SELECT 1 FROM user_cosmetic_unlocks u
              WHERE u.user_id = p_user_id AND u.category = p_category AND u.cosmetic_id = p_cosmetic_id) THEN
    RETURN true;
  END IF;

  IF NOT v_found THEN RETURN false; END IF;

  IF v_req.is_premium THEN
    SELECT (plan_type = 'premium' OR COALESCE(lifetime_premium, false)) INTO v_is_premium
    FROM profiles WHERE id = p_user_id;
    IF NOT COALESCE(v_is_premium, false) THEN RETURN false; END IF;
  END IF;

  RETURN is_required_tag_met(p_user_id, v_req.required_tag);
END;
$function$;

-- O botão Vestir da banca: diz 'premium' em vez de "não tem".
create or replace function public.popcorn_equip_kit(p_item text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  it popcorn_shop;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select * into it from popcorn_shop where id = p_item and kind = 'kit';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if it.premium_only and not popcorn_is_premium(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'premium');
  end if;
  if not is_cosmetic_unlocked(v_uid, 'frame', it.frame_id) or not is_cosmetic_unlocked(v_uid, 'banner', it.banner_id) then
    return jsonb_build_object('ok', false, 'error', 'not_owned');
  end if;
  update profiles set avatar_frame = it.frame_id, banner = it.banner_id, updated_at = now() where id = v_uid;
  return jsonb_build_object('ok', true, 'frame_id', it.frame_id, 'banner_id', it.banner_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Comprar: item marcado pede Premium
-- ---------------------------------------------------------------------------
create or replace function public.popcorn_buy(p_item text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  it popcorn_shop;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  select * into it from popcorn_shop where id = p_item;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if it.kind = 'ticket' then
    return jsonb_build_object('ok', false, 'error', 'use_travel');
  end if;
  if not it.is_open then
    return jsonb_build_object('ok', false, 'error', 'out_of_order');
  end if;
  if it.kind <> 'chip' and exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = it.id) then
    return jsonb_build_object('ok', false, 'error', 'owned', 'state', popcorn_state(v_uid));
  end if;
  -- 11/12/2026: kits do Aquário e do Pântano e os enfeites são do Premium
  if it.premium_only and not popcorn_is_premium(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'premium');
  end if;
  if it.requires is not null and not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = it.requires) then
    return jsonb_build_object('ok', false, 'error', 'requires', 'requires', it.requires);
  end if;
  if pl.popcorn < it.price then
    return jsonb_build_object('ok', false, 'error', 'poor', 'missing', it.price - pl.popcorn);
  end if;
  update popcorn_players set popcorn = popcorn - it.price, updated_at = now() where user_id = v_uid;
  insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, -it.price, 'buy', it.id);
  if it.kind = 'chip' then
    -- a ficha comum do Jackpot: não fica na estante, cai na carteira
    perform popcorn_credit_chip(v_uid, 'common');
  else
    insert into popcorn_owned (user_id, item_id) values (v_uid, it.id);
  end if;
  if it.kind = 'kit' then
    insert into user_cosmetic_unlocks (user_id, category, cosmetic_id, source)
    values (v_uid, 'frame', it.frame_id, 'popcorn'), (v_uid, 'banner', it.banner_id, 'popcorn')
    on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'item', it.id, 'kind', it.kind, 'state', popcorn_state(v_uid));
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Enfeites e estado: a mesma função de antes, com uma condição a mais.
--    A troca é feita no texto da função que está no ar; se o trecho não
--    estiver lá, a migração para (nada muda pela metade).
-- ---------------------------------------------------------------------------
do $do$
declare
  v_def text;
  v_new text;
  r record;
begin
  for r in
    select * from (values
      ('public.popcorn_world_json(uuid)'::regprocedure,
       $a$where o.user_id = p_uid and i.kind = 'decor'$a$,
       $b$where o.user_id = p_uid and i.kind = 'decor' and (not i.premium_only or popcorn_is_premium(p_uid))$b$),
      ('public.popcorn_tank_json(uuid,integer,timestamp with time zone)'::regprocedure,
       $a$where o.user_id = p_uid and i.kind = 'decor'$a$,
       $b$where o.user_id = p_uid and i.kind = 'decor' and (not i.premium_only or popcorn_is_premium(p_uid))$b$),
      ('public.get_aquarium(uuid)'::regprocedure,
       $a$where o.user_id = p_owner and i.kind = 'decor'$a$,
       $b$where o.user_id = p_owner and i.kind = 'decor' and (not i.premium_only or popcorn_is_premium(p_owner))$b$),
      ('public.popcorn_state(uuid)'::regprocedure,
       $a$'requires', i.requires,$a$,
       $b$'requires', i.requires, 'premium', i.premium_only,$b$),
      ('public.popcorn_state(uuid)'::regprocedure,
       $a$'shop', (select jsonb_agg($a$,
       $b$'premium', popcorn_is_premium(p_uid),
    'shop', (select jsonb_agg($b$)
    ) as t(fn, old_text, new_text)
  loop
    v_def := pg_get_functiondef(r.fn);
    if position(r.old_text in v_def) = 0 then
      raise exception 'trecho não encontrado em %: %', r.fn, r.old_text;
    end if;
    if position(r.new_text in v_def) > 0 then
      continue; -- já aplicado
    end if;
    v_new := replace(v_def, r.old_text, r.new_text);
    execute v_new;
  end loop;
end;
$do$;
