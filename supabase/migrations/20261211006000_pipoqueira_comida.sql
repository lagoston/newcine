-- A Pipoqueira, parte 7 (11/12/2026): a comida dos peixes.
--
-- Pedido do Bruno (10/12/2026, 23h46): "O módulo de alimentar os peixes está
-- meio tosco, da pra clicar infinitas vezes nele e nem animação tem, e será
-- que o usuário sabe o risco de não alimenta-los? Coloque um botão de
-- alimentar no banner do usuário. Outro usuário pode alimentar os peixes dele
-- através."
--
-- O que muda:
--   1. comida uma vez por dia: dá para alimentar quando algum peixe vivo comeu
--      há 24 horas ou mais (antes, cada toque "alimentava" de novo, sem efeito);
--   2. qualquer pessoa com conta pode alimentar os peixes de alguém pelo banner
--      do perfil (aquarium_feed). Não ganha nada com isso; a regra das 24 horas
--      vale para o aquário, seja quem for que alimente. O dono vê, na aba do
--      aquário, quem deu a última comida (a Conta Diretor não deixa nome);
--   3. o aquário, o banner e o estúdio passam a saber quantos peixes estão com
--      fome (os que passaram dos 7 dias e já perdem vida), para avisar.

alter table public.popcorn_players add column if not exists fed_by uuid;
alter table public.popcorn_players add column if not exists fed_by_at timestamptz;

-- quando dá para alimentar de novo (nulo = agora, ou não há peixe vivo)
create or replace function public.popcorn_feed_at(p_uid uuid)
returns timestamptz
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when min(f.fed_at) + interval '24 hours' > now() then min(f.fed_at) + interval '24 hours' end
    from popcorn_fish f
   where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0;
$function$;
revoke all on function public.popcorn_feed_at(uuid) from public, anon, authenticated;

-- os peixes vivos que já passaram dos 7 dias sem comer (perdem vida até o 10º)
create or replace function public.popcorn_hungry(p_uid uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select count(*)::int
    from popcorn_fish f
   where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) between 1 and 99;
$function$;
revoke all on function public.popcorn_hungry(uuid) from public, anon, authenticated;

-- A comida, de quem for (o dono pelo modal, qualquer pessoa pelo banner).
create or replace function public.popcorn_feed_tank(p_owner uuid, p_by uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
  v_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('popcorn:' || p_owner::text));
  if not exists (select 1 from popcorn_fish f where f.user_id = p_owner and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0) then
    return jsonb_build_object('ok', false, 'error', 'no_fish');
  end if;
  v_at := popcorn_feed_at(p_owner);
  if v_at is not null then
    return jsonb_build_object('ok', false, 'error', 'full', 'feed_at', v_at);
  end if;
  update popcorn_fish set fed_at = now()
   where user_id = p_owner and gone_at is null and popcorn_fish_hp(fed_at) > 0;
  get diagnostics v_n = row_count;
  -- quem deu a comida: o dono apaga o recado; a Conta Diretor não deixa nome
  if p_by = p_owner then
    update popcorn_players set fed_by = null, fed_by_at = null where user_id = p_owner;
  elsif not public.is_director_user(p_by) then
    update popcorn_players set fed_by = p_by, fed_by_at = now() where user_id = p_owner;
  end if;
  return jsonb_build_object('ok', true, 'fed', v_n, 'feed_at', now() + interval '24 hours');
end;
$function$;
revoke all on function public.popcorn_feed_tank(uuid, uuid) from public, anon, authenticated;

create or replace function public.popcorn_tank_feed()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  r jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  r := popcorn_feed_tank(v_uid, v_uid);
  return r || jsonb_build_object('state', popcorn_state(v_uid));
end;
$function$;

-- Pelo banner do perfil: qualquer pessoa com conta (bot não).
create or replace function public.aquarium_feed(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if exists (select 1 from bot_accounts b where b.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if p_owner is null or not popcorn_allowed(p_owner)
     or not exists (select 1 from popcorn_owned o where o.user_id = p_owner and o.item_id = 'tank') then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  return popcorn_feed_tank(p_owner, v_uid);
end;
$function$;
revoke all on function public.aquarium_feed(uuid) from public, anon;
grant execute on function public.aquarium_feed(uuid) to authenticated;

-- O aquário no modal: com a hora da próxima comida, a fome e quem alimentou.
create or replace function public.popcorn_tank_json(p_uid uuid, p_bait integer, p_cleaned timestamptz)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank') then
    jsonb_build_object(
      'cap', 8,
      'fish', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', f.id, 'sp', f.species, 'rarity', s.rarity,
                 'hp', popcorn_fish_hp(f.fed_at), 'dead', popcorn_fish_hp(f.fed_at) = 0,
                 'friend', f.friend, 'caught_at', f.caught_at, 'fed_at', f.fed_at) order by f.caught_at, f.id)
          from popcorn_fish f join popcorn_species s on s.id = f.species
         where f.user_id = p_uid and f.gone_at is null), '[]'::jsonb),
      'decor', coalesce((
        select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
          from popcorn_owned o join popcorn_shop i on i.id = o.item_id
         where o.user_id = p_uid and i.kind = 'decor'), '[]'::jsonb),
      'bait', p_bait,
      'bait_cap', 5,
      'cleaned_at', p_cleaned,
      'zima', popcorn_has_zima(p_uid),
      -- com o Zima Blue: quando ele limpa de novo; sem ele: quando a pessoa pode limpar (nulo = agora)
      'clean_at', case when popcorn_has_zima(p_uid) then p_cleaned + interval '20 hours'
                       when p_cleaned is null or p_cleaned + interval '24 hours' <= now() then null
                       else p_cleaned + interval '24 hours' end,
      'dirty', case when popcorn_has_zima(p_uid) then 0
                    when p_cleaned is null or now() - p_cleaned > interval '72 hours' then 2
                    when now() - p_cleaned > interval '24 hours' then 1 else 0 end,
      'pending', (select b.pending from popcorn_boards b where b.user_id = p_uid and b.pending is not null and b.resolved_at is null order by b.id desc limit 1),
      -- 11/12/2026: a comida
      'feed_at', popcorn_feed_at(p_uid),
      'hungry', popcorn_hungry(p_uid),
      'fed_by', (select p.username from popcorn_players pl join profiles p on p.id = pl.fed_by where pl.user_id = p_uid),
      'fed_by_at', (select pl.fed_by_at from popcorn_players pl where pl.user_id = p_uid and pl.fed_by is not null)
    )
  end;
$function$;

-- O estúdio: e quantos estão com fome (o balão em cima do aquário).
create or replace function public.popcorn_world_json(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when popcorn_allowed(p_uid) then jsonb_build_object(
    'tank', exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank'),
    'robot', popcorn_has_robot(p_uid),
    'zima', popcorn_has_zima(p_uid),
    'fish', coalesce((select jsonb_agg(f.species order by f.caught_at, f.id)
                        from popcorn_fish f
                       where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0), '[]'::jsonb),
    'dead', (select count(*)::int from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) = 0),
    'hungry', popcorn_hungry(p_uid),
    'decor', coalesce((select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
                         from popcorn_owned o join popcorn_shop i on i.id = o.item_id
                        where o.user_id = p_uid and i.kind = 'decor'), '[]'::jsonb),
    'dirty', case when popcorn_has_zima(p_uid) then 0 else coalesce((
                    select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                                when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
                      from popcorn_players pl where pl.user_id = p_uid), 2) end,
    'ready', coalesce((select popcorn_ready(pl.cook_from, popcorn_period(p_uid)) from popcorn_players pl where pl.user_id = p_uid), 0)
  ) end;
$function$;

-- O banner: e a comida (quem olha pode alimentar).
create or replace function public.get_aquarium(p_owner uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_tank boolean;
  v_zima boolean;
  v_alive int;
begin
  if p_owner is null or not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  v_tank := popcorn_allowed(p_owner) and exists (select 1 from popcorn_owned o where o.user_id = p_owner and o.item_id = 'tank');
  v_zima := v_tank and popcorn_has_zima(p_owner);
  v_alive := case when v_tank then (select count(*)::int from popcorn_fish f where f.user_id = p_owner and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0) else 0 end;
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'tank', v_tank,
    'zima', v_zima,
    'can_collect', v_tank and v_uid is not null and not popcorn_is_bot(v_uid),
    'fish', case when not v_tank then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'sp', f.species, 'hp', popcorn_fish_hp(f.fed_at), 'dead', popcorn_fish_hp(f.fed_at) = 0)
                       order by f.caught_at, f.id)
        from popcorn_fish f
       where f.user_id = p_owner and f.gone_at is null), '[]'::jsonb) end,
    'decor', case when not v_tank then '[]'::jsonb else coalesce((
      select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
        from popcorn_owned o join popcorn_shop i on i.id = o.item_id
       where o.user_id = p_owner and i.kind = 'decor'), '[]'::jsonb) end,
    'dirty', case when not v_tank or v_zima then 0 else coalesce((
      select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                  when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
        from popcorn_players pl where pl.user_id = p_owner), 2) end,
    -- 11/12/2026: a comida (qualquer pessoa com conta alimenta, uma vez por dia por aquário)
    'alive', v_alive,
    'hungry', case when v_tank then popcorn_hungry(p_owner) else 0 end,
    'feed_at', case when v_tank then popcorn_feed_at(p_owner) end,
    'can_feed', v_tank and v_alive > 0 and v_uid is not null and not exists (select 1 from bot_accounts b where b.user_id = v_uid)
  );
end;
$function$;
