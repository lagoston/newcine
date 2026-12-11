-- A Pipoqueira, parte 6 (11/12/2026): os primeiros ajustes do Bruno.
--
-- Pedido do Bruno (10/12/2026, 22h35), com o jogo só na Conta Diretor:
--   "Como assim compraram? Deveria começar com 0 pipocas. Zere todas as contas."
--   "100 pipoqueira" (o móvel, e com ele o jogo, chega com 100 títulos avaliados)
--   "Adicione Zima Blue, um limpador automático do aquário [...] que limpa o
--    aquário automaticamente a cada 20 horas, podendo acumular até 5 [iscas], e
--    o usuário comum precisa limpar a cada 24 horas para ganhar iscas senão o
--    aquário fica apenas sujo. Deve ser ganho convidando um amigo."
--   "deve ter um item chamado 'Guia de Pesca' [...] qual peixe só aparece em
--    determinado clima, e todos os peixes, os nunca pescados aparecem sombreados"
--   "Faça com que seja possível comprar fichas básicas com 3 pipocas também na banca."
--
-- O que muda:
--   1. tudo zerado: ninguém tem pipoca, isca, aquário, enfeite, peixe nem kit
--      comprado aqui (as 120 pipocas de amostra foram um erro meu);
--   2. o começo é do zero de verdade: o relógio da bandeja parte de quando a
--      pessoa abre a pipoqueira pela primeira vez (antes havia um saquinho pronto);
--   3. com a chave aberta, joga quem tem 100 títulos avaliados (a Conta Diretor
--      joga sempre);
--   4. quem trouxe um amigo tem, além do robô, o Zima Blue: ele limpa o vidro
--      sozinho a cada 20 horas e guarda a isca de cada limpeza (até 5). Quem não
--      trouxe continua esfregando a cada 24 horas, como antes;
--   5. a banca vende o Guia de Pesca (5) e a ficha comum (3, quantas quiser);
--   6. alguns peixes só aparecem com certo tempo (é o que o guia conta);
--   7. a Conta Diretor, que não pode convidar ninguém e começa do zero como
--      todo mundo, ganha um painel de teste só dela (amigo sim/não, pipocas,
--      isca, vidro sujo) para conseguir experimentar o jogo antes de abrir.

-- ---------------------------------------------------------------------------
-- 1. Zerar
-- ---------------------------------------------------------------------------
insert into public.popcorn_ledger (user_id, delta, reason, ref)
select pl.user_id, -pl.popcorn, 'zerado', 'pedido do Bruno (10/12/2026)' from public.popcorn_players pl where pl.popcorn > 0;
delete from public.popcorn_boards where user_id is not null;
delete from public.popcorn_fish where user_id is not null;
delete from public.popcorn_mission_claims where user_id is not null;
delete from public.popcorn_owned where user_id is not null;
delete from public.user_cosmetic_unlocks where source = 'popcorn';
update public.popcorn_players set popcorn = 0, bait = 0, cleaned_at = null, cook_from = now(), updated_at = now() where user_id is not null;

-- ---------------------------------------------------------------------------
-- 2. A vitrine e os peixes
-- ---------------------------------------------------------------------------
alter table public.popcorn_shop drop constraint if exists popcorn_shop_kind_check;
alter table public.popcorn_shop add constraint popcorn_shop_kind_check check (kind in ('studio', 'kit', 'decor', 'guide', 'chip'));
update public.popcorn_shop set sort = 5 where id = 'outhouse';
update public.popcorn_shop set sort = 6 where id = 'kit-swamp';
insert into public.popcorn_shop (id, kind, price, requires, is_open, sort) values
  ('guide', 'guide', 5, null, true, 3),
  ('chip-common', 'chip', 3, null, true, 4)
on conflict (id) do nothing;

-- quando cada peixe aparece (nulo = sempre); a lua vale por si (o cachalote sobe na lua cheia com qualquer céu)
alter table public.popcorn_species add column if not exists skies text[];
alter table public.popcorn_species add column if not exists periods text[];
alter table public.popcorn_species add column if not exists moons text[];
update public.popcorn_species set skies = array['wind', 'clear'] where id = 'flying';
update public.popcorn_species set skies = array['clear', 'cloudy', 'fog'] where id = 'betta';
update public.popcorn_species set skies = array['drizzle', 'storm'] where id = 'piranha';
update public.popcorn_species set periods = array['night', 'dawn', 'dusk'] where id = 'catfish';
update public.popcorn_species set periods = array['night'] where id = 'angler';
update public.popcorn_species set skies = array['clear', 'wind'] where id = 'marlin';
update public.popcorn_species set periods = array['dawn', 'dusk'] where id = 'shark';
update public.popcorn_species set skies = array['cloudy', 'drizzle', 'storm'] where id = 'orca';
update public.popcorn_species set skies = array['storm', 'fog'], moons = array['full'] where id = 'whale';

create or replace function public.popcorn_species_now(p_id text, p_sky text, p_period text, p_moon text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce((
    select ((s.skies is null or p_sky = any (s.skies)) and (s.periods is null or p_period = any (s.periods)))
           or (s.moons is not null and p_moon = any (s.moons))
      from popcorn_species s where s.id = p_id), false);
$function$;
revoke all on function public.popcorn_species_now(text, text, text, text) from public, anon, authenticated;

-- O tabuleiro passa a perguntar isso. A função é grande: o remendo parte da
-- versão que está no banco e troca só as duas perguntas "mora nesta região?".
do $patch$
declare
  v_def text := pg_get_functiondef('public.popcorn_board_make(jsonb)'::regprocedure);
  v_old constant text := 'v_zone = any (s.zones)';
  v_new constant text := 'v_zone = any (s.zones) and popcorn_species_now(s.id, v_sky, v_period, v_moon)';
begin
  if position('popcorn_species_now' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 2 then
    raise exception 'popcorn_board_make mudou: a pergunta da região não aparece duas vezes';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 3. Quem joga, o robô e o Zima Blue
-- ---------------------------------------------------------------------------
-- só para a Conta Diretor: quantos amigos ela finge ter trazido (nulo = 1)
alter table public.popcorn_players add column if not exists test_friends smallint check (test_friends between 0 and 1);

create or replace function public.popcorn_invites(p_uid uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when public.is_director_user(p_uid)
              then coalesce((select pl.test_friends::int from popcorn_players pl where pl.user_id = p_uid), 1)
              else (select count(*)::int from invite_redemptions r where r.inviter_id = p_uid) end;
$function$;
revoke all on function public.popcorn_invites(uuid) from public, anon, authenticated;

-- com a chave aberta, joga quem já tem a pipoqueira no estúdio (100 títulos
-- avaliados; a mesma conta de "rated" em get_persona_world)
create or replace function public.popcorn_allowed(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.is_director_user(p_uid)
      or (coalesce((select s.is_open from popcorn_settings s where s.id), false)
          and (select count(*) from user_movies um
                where um.user_id = p_uid and um.rating is not null and um.media_type in ('movie', 'tv')) >= 100);
$function$;

create or replace function public.popcorn_has_robot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select popcorn_invites(p_uid) >= 1;
$function$;

-- hoje vem junto com o robô (um amigo trazido); fica à parte para poder mudar
create or replace function public.popcorn_has_zima(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select popcorn_invites(p_uid) >= 1;
$function$;
revoke all on function public.popcorn_has_zima(uuid) from public, anon, authenticated;

-- A ficha da pessoa no jogo. Começa do zero: o relógio parte de agora.
-- Quem tem o aquário e o Zima Blue recebe aqui as limpezas que ele fez desde a
-- última olhada (uma a cada 20 horas; cada uma rende uma isca, até 5).
create or replace function public.popcorn_player(p_uid uuid)
returns public.popcorn_players
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  pl popcorn_players;
  v_n int;
begin
  insert into popcorn_players (user_id, cook_from) values (p_uid, now()) on conflict do nothing;
  select * into pl from popcorn_players where user_id = p_uid;
  if popcorn_has_zima(p_uid) and exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank') then
    -- o "cleaned_at = o que eu li" impede que duas chamadas juntas contem a mesma limpeza
    if pl.cleaned_at is null then
      update popcorn_players set cleaned_at = now(), bait = least(5, bait + 1), updated_at = now()
       where user_id = p_uid and cleaned_at is null;
    else
      v_n := floor(extract(epoch from (now() - pl.cleaned_at)) / 72000)::int;
      if v_n > 0 then
        update popcorn_players set cleaned_at = pl.cleaned_at + v_n * interval '20 hours', bait = least(5, bait + v_n), updated_at = now()
         where user_id = p_uid and cleaned_at = pl.cleaned_at;
      end if;
    end if;
    select * into pl from popcorn_players where user_id = p_uid;
  end if;
  return pl;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4. O estado (com o Zima Blue e os convites)
-- ---------------------------------------------------------------------------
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
      'pending', (select b.pending from popcorn_boards b where b.user_id = p_uid and b.pending is not null and b.resolved_at is null order by b.id desc limit 1)
    )
  end;
$function$;

create or replace function public.popcorn_state(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  pl popcorn_players := popcorn_player(p_uid);
  v_period interval := popcorn_period(p_uid);
  v_ready int;
  w jackpot_wallets;
begin
  v_ready := popcorn_ready(pl.cook_from, v_period);
  select * into w from jackpot_wallets where user_id = p_uid;
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'popcorn', pl.popcorn,
    'ready', v_ready,
    'cap', 3,
    'period_s', extract(epoch from v_period)::int,
    'next_at', case when v_ready >= 3 then null else pl.cook_from + (v_ready + 1) * v_period end,
    'robot', popcorn_has_robot(p_uid),
    'zima', popcorn_has_zima(p_uid),
    'tester', public.is_director_user(p_uid),
    'missions', popcorn_missions(p_uid),
    'resets_at', popcorn_day_start() + interval '1 day',
    'chips', jsonb_build_object('common', coalesce(w.tickets, 0), 'special', coalesce(w.special_tickets, 0), 'legend', coalesce(w.legend_tickets, 0)),
    'shop', (select jsonb_agg(jsonb_build_object(
                      'id', i.id, 'kind', i.kind, 'price', i.price, 'open', i.is_open, 'requires', i.requires,
                      'owned', exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = i.id)) order by i.sort)
               from popcorn_shop i),
    'equipped', (select jsonb_build_object('frame', p.avatar_frame, 'banner', p.banner) from profiles p where p.id = p_uid),
    'tank', popcorn_tank_json(p_uid, pl.bait, pl.cleaned_at)
  );
end;
$function$;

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
    'decor', coalesce((select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
                         from popcorn_owned o join popcorn_shop i on i.id = o.item_id
                        where o.user_id = p_uid and i.kind = 'decor'), '[]'::jsonb),
    'dirty', case when popcorn_has_zima(p_uid) then 0 else coalesce((
                    select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                                when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
                      from popcorn_players pl where pl.user_id = p_uid), 2) end,
    -- quem nunca abriu a pipoqueira ainda não tem nada estourando
    'ready', coalesce((select popcorn_ready(pl.cook_from, popcorn_period(p_uid)) from popcorn_players pl where pl.user_id = p_uid), 0)
  ) end;
$function$;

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
begin
  if p_owner is null or not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  v_tank := popcorn_allowed(p_owner) and exists (select 1 from popcorn_owned o where o.user_id = p_owner and o.item_id = 'tank');
  v_zima := v_tank and popcorn_has_zima(p_owner);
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
        from popcorn_players pl where pl.user_id = p_owner), 2) end
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5. A banca: o guia (uma vez) e a ficha comum (quantas quiser)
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
  if not it.is_open then
    return jsonb_build_object('ok', false, 'error', 'out_of_order');
  end if;
  if it.kind <> 'chip' and exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = it.id) then
    return jsonb_build_object('ok', false, 'error', 'owned', 'state', popcorn_state(v_uid));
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

-- quem tem o Zima Blue não esfrega: ele limpa sozinho
create or replace function public.popcorn_tank_clean()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  v_got int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  if not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = 'tank') then
    return jsonb_build_object('ok', false, 'error', 'no_tank');
  end if;
  if popcorn_has_zima(v_uid) or (pl.cleaned_at is not null and pl.cleaned_at + interval '24 hours' > now()) then
    return jsonb_build_object('ok', false, 'error', 'too_soon', 'state', popcorn_state(v_uid));
  end if;
  v_got := case when pl.bait < 5 then 1 else 0 end;
  update popcorn_players set cleaned_at = now(), bait = bait + v_got, updated_at = now() where user_id = v_uid;
  return jsonb_build_object('ok', true, 'bait', v_got, 'state', popcorn_state(v_uid));
end;
$function$;

-- O Guia de Pesca: todas as espécies, onde e quando aparecem, e quais a pessoa
-- já pescou (as outras a tela mostra em sombra, "???").
create or replace function public.get_fishing_guide()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = 'guide') then
    return jsonb_build_object('ok', false, 'error', 'no_guide');
  end if;
  return jsonb_build_object('ok', true, 'species', (
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'rarity', s.rarity, 'zones', s.zones, 'skies', s.skies, 'periods', s.periods, 'moons', s.moons, 'predator', s.predator,
             'caught', exists (select 1 from popcorn_fish f where f.user_id = v_uid and f.species = s.id)) order by s.sort)
      from popcorn_species s));
end;
$function$;
revoke all on function public.get_fishing_guide() from public, anon;
grant execute on function public.get_fishing_guide() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. O painel de teste (só a Conta Diretor)
-- ---------------------------------------------------------------------------
-- Ela não pode convidar ninguém e, zerada, levaria dias para juntar pipoca:
-- sem isto não haveria como experimentar o robô, o Zima Blue, a banca e o lago
-- antes de abrir o jogo. Qualquer outra conta recebe "closed".
create or replace function public.popcorn_test(p_what text, p_n integer default null)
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
  else
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return popcorn_state(v_uid);
end;
$function$;
revoke all on function public.popcorn_test(text, integer) from public, anon;
grant execute on function public.popcorn_test(text, integer) to authenticated;
