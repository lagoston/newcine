-- 01/12/2026 — O contrato lendário da Cobra e a ficha lendária.
--
-- Pedido do Bruno (01/12/2026, 11h14): "Vamos remover os 'kits da cobra' de
-- serem ganhos com fichas especiais em 20% dos lançamentos, ao invés disso
-- vamos dar um upgrade no mercado negro/contrato da cobra no modal jackpot.
-- Agora uma nova modalidade de contrato será possível, contrato de dois
-- pôsteres lendários pode dar um dos kits, uma ficha lendária (que deve ocupar
-- o mesmo lugar da ficha especial, porém é amarela e tem 100% de chance de dar
-- um poster lendário. Mais itens, kits, entre outras coisas serão adicionadas
-- futuramente a esse contrato lendário da cobra no mercado negro."
--
-- O que muda:
--   1. Os kits deixam de sair com a ficha especial: poster_jackpot_settings.
--      kit_chance vai a 0. O gatilho do giro (trigger_cobra_kit_on_pull) não é
--      tocado: com chance 0 ele nunca sorteia. Quem já tem kit continua com ele.
--   2. O contrato lendário, jackpot_contract_legend(p_items): a pessoa entrega
--      DOIS pôsteres lendários (as mesmas regras do contrato de sempre: são
--      dela, trocáveis, da roleta, fora de aposta no pôquer) e a Cobra devolve
--      um item:
--        • um KIT que a pessoa ainda não tem (moldura + banner), com a chance
--          legend_contract_kit_chance (0,5), enquanto faltar algum;
--        • senão, uma FICHA LENDÁRIA.
--      A história fica em jackpot_cobra_contracts (os contratos de pôster por
--      pôster continuam em jackpot_contracts, que só aceita pôster como prêmio).
--   3. A ficha lendária: jackpot_wallets.legend_tickets, gasta por
--      jackpot_pull_legend(), que sempre dá um pôster LENDÁRIO que a pessoa
--      ainda não tem (o efeito segue a conta da ficha comum: 5% de sair com
--      efeito). É uma função à parte: jackpot_pull (o giro da roleta) NÃO foi
--      tocada. O giro lendário não gasta nem anda a barra do Giro da Sorte.
--      Fica registrado em jackpot_pulls como ficha especial de bônus, com a
--      marca nova `legend` (assim não conta como a especial da semana do
--      Premium, e a coluna `kind` não muda de regra).
--   4. get_jackpot_state ganha legend_tickets; get_jackpot_contract_board ganha
--      o bloco `legend` (aberto?, quantos pôsteres, a chance do kit, quantos
--      kits faltam) e passa a listar também os pôsteres lendários da pessoa.
--      Só acrescentam: o aplicativo antigo ignora o que não conhece.
--
-- Nada é apagado. Para regular: legend_contract_open, legend_contract_size e
-- legend_contract_kit_chance, em poster_jackpot_settings.

alter table public.poster_jackpot_settings
  add column if not exists legend_contract_open boolean not null default true,
  add column if not exists legend_contract_size integer not null default 2,
  add column if not exists legend_contract_kit_chance numeric not null default 0.5;

update public.poster_jackpot_settings set kit_chance = 0 where id;

alter table public.jackpot_wallets
  add column if not exists legend_tickets integer not null default 0;
alter table public.jackpot_wallets
  add constraint jackpot_wallets_legend_tickets_check check (legend_tickets >= 0);

alter table public.jackpot_pulls
  add column if not exists legend boolean not null default false;

create table if not exists public.jackpot_cobra_contracts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  inputs jsonb not null,
  prize_kind text not null check (prize_kind in ('kit', 'legend_chip')),
  kit_id text references public.cobra_kits(id),
  kit_chance numeric not null,
  created_at timestamptz not null default now()
);
alter table public.jackpot_cobra_contracts enable row level security;
create index if not exists jackpot_cobra_contracts_user on public.jackpot_cobra_contracts (user_id, created_at desc);
revoke all on table public.jackpot_cobra_contracts from anon, authenticated;

-- Quantos kits da Cobra a pessoa ainda não tem (nem ganho, nem com as duas peças liberadas).
create or replace function public.jackpot_cobra_kits_left(p_uid uuid)
returns integer
language sql
stable security definer
set search_path to 'public'
as $f$
  select count(*)::int
    from cobra_kits k
   where k.is_active
     and not exists (select 1 from cobra_kit_drops d where d.user_id = p_uid and d.kit_id = k.id)
     and not (exists (select 1 from user_cosmetic_unlocks u where u.user_id = p_uid and u.category = 'frame' and u.cosmetic_id = k.frame_id)
              and exists (select 1 from user_cosmetic_unlocks u where u.user_id = p_uid and u.category = 'banner' and u.cosmetic_id = k.banner_id));
$f$;
revoke all on function public.jackpot_cobra_kits_left(uuid) from public, anon, authenticated;

create or replace function public.jackpot_contract_legend(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  v_uid uuid := auth.uid();
  s poster_jackpot_settings;
  v_inputs jsonb := '[]'::jsonb;
  v_n int;
  v_kit cobra_kits;
  v_prize text;
  v_contract bigint;
  r record;
  x jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into s from poster_jackpot_settings where id;
  if not jackpot_contract_allowed(v_uid) or not s.legend_contract_open then
    raise exception 'closed';
  end if;
  if coalesce(jsonb_typeof(p_items), '') <> 'array' or jsonb_array_length(p_items) <> s.legend_contract_size then
    raise exception 'bad_size';
  end if;

  -- a mesma fila do contrato de sempre e dos giros
  perform pg_advisory_xact_lock(hashtext('jackpot_contract:' || v_uid::text));
  perform jackpot_wallet_row(v_uid);
  perform 1 from jackpot_wallets where user_id = v_uid for update;

  for x in select value from jsonb_array_elements(p_items) loop
    if coalesce(jsonb_typeof(x), '') <> 'object' or coalesce(jsonb_typeof(x -> 'item_id'), '') <> 'number'
       or coalesce(x ->> 'effect', '') not in ('none', 'holo', 'negative', 'ultra_red') then
      raise exception 'bad_item';
    end if;
    v_inputs := v_inputs || jsonb_build_array(jsonb_build_object('item_id', (x ->> 'item_id')::int, 'effect', x ->> 'effect'));
  end loop;
  select count(distinct (e ->> 'item_id') || ':' || (e ->> 'effect')) into v_n from jsonb_array_elements(v_inputs) e;
  if v_n <> s.legend_contract_size then
    raise exception 'duplicate';
  end if;

  perform 1
     from user_posters up
     join jsonb_array_elements(v_inputs) e on up.item_id = (e ->> 'item_id')::int and up.effect = e ->> 'effect'
    where up.user_id = v_uid
      for update of up;
  for r in
    select (e ->> 'item_id')::int as item_id, e ->> 'effect' as effect, up.reset_at, up.tradeable,
           up.user_id is not null as found, pi.rarity, pi.exclusive
      from jsonb_array_elements(v_inputs) e
      left join user_posters up on up.user_id = v_uid and up.item_id = (e ->> 'item_id')::int and up.effect = e ->> 'effect'
      left join poster_items pi on pi.id = (e ->> 'item_id')::int
  loop
    if not r.found or r.reset_at is not null then
      raise exception 'not_owned';
    end if;
    if r.exclusive is not null then
      raise exception 'exclusive';
    end if;
    if r.rarity is distinct from 'legendary' then
      raise exception 'wrong_rarity';
    end if;
    if not coalesce(r.tradeable, false) then
      raise exception 'prize';
    end if;
    if poker_poster_staked(v_uid, r.item_id, r.effect) then
      raise exception 'staked';
    end if;
  end loop;

  -- O prêmio: um kit que a pessoa ainda não tem (com a chance do kit), senão a ficha lendária.
  select k.* into v_kit
    from cobra_kits k
   where k.is_active
     and not exists (select 1 from cobra_kit_drops d where d.user_id = v_uid and d.kit_id = k.id)
     and not (exists (select 1 from user_cosmetic_unlocks u where u.user_id = v_uid and u.category = 'frame' and u.cosmetic_id = k.frame_id)
              and exists (select 1 from user_cosmetic_unlocks u where u.user_id = v_uid and u.category = 'banner' and u.cosmetic_id = k.banner_id))
   order by random()
   limit 1;
  if found and random() < s.legend_contract_kit_chance then
    v_prize := 'kit';
  else
    v_prize := 'legend_chip';
    v_kit := null;
  end if;

  -- Os pôsteres entregues saem da coleção e da biblioteca (desequipados).
  update user_posters up
     set reset_at = now(), left_via = 'contract'
    from jsonb_array_elements(v_inputs) e
   where up.user_id = v_uid and up.item_id = (e ->> 'item_id')::int and up.effect = e ->> 'effect' and up.reset_at is null;
  update user_poster_equips q
     set active = false
    from jsonb_array_elements(v_inputs) e
   where q.user_id = v_uid and q.item_id = (e ->> 'item_id')::int and q.effect = e ->> 'effect' and q.active;

  if v_prize = 'kit' then
    insert into user_cosmetic_unlocks (user_id, category, cosmetic_id, source)
    values (v_uid, 'frame', v_kit.frame_id, 'cobra-kit'),
           (v_uid, 'banner', v_kit.banner_id, 'cobra-kit')
    on conflict do nothing;
    -- já vista: a revelação acontece ali mesmo, no balcão do contrato
    insert into cobra_kit_drops (user_id, kit_id, pull_id, seen_at)
    values (v_uid, v_kit.id, null, now())
    on conflict (user_id, kit_id) do nothing;
  else
    update jackpot_wallets set legend_tickets = legend_tickets + 1, updated_at = now() where user_id = v_uid;
  end if;

  insert into jackpot_cobra_contracts (user_id, inputs, prize_kind, kit_id, kit_chance)
  values (v_uid, v_inputs, v_prize, v_kit.id, s.legend_contract_kit_chance)
  returning id into v_contract;

  perform jackpot_void_stale_trades(array[v_uid]);

  return jsonb_build_object(
    'ok', true,
    'contract_id', v_contract,
    'prize', v_prize,
    'kit', case when v_prize = 'kit' then jsonb_build_object(
             'id', v_kit.id, 'name_pt', v_kit.name_pt, 'name_en', v_kit.name_en,
             'frame_id', v_kit.frame_id, 'banner_id', v_kit.banner_id) end,
    'legend_tickets', (select w.legend_tickets from jackpot_wallets w where w.user_id = v_uid),
    'given', v_inputs,
    'kits_left', jackpot_cobra_kits_left(v_uid));
end;
$f$;
revoke all on function public.jackpot_contract_legend(jsonb) from public, anon;
grant execute on function public.jackpot_contract_legend(jsonb) to authenticated, service_role;

create or replace function public.jackpot_pull_legend()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  v_uid uuid := auth.uid();
  v_week date := jackpot_week_start();
  b record;
  w jackpot_wallets;
  r double precision;
  v_effect text := 'none';
  v_eorder text[];
  v_item poster_items;
  v_found boolean := false;
begin
  if not jackpot_enabled(v_uid) then
    raise exception 'jackpot_closed';
  end if;
  w := jackpot_wallet_row(v_uid);
  perform 1 from jackpot_wallets where user_id = v_uid for update;
  select * into b from jackpot_week_bounds(v_week);
  select * into w from jackpot_wallets where user_id = v_uid;
  if w.legend_tickets < 1 then
    raise exception 'no_legend';
  end if;

  -- o efeito: a conta da ficha comum (5% de sair com efeito; 80 / 15 / 5)
  if random() < 0.05 then
    r := random();
    v_effect := case when r < 0.80 then 'holo' when r < 0.95 then 'negative' else 'ultra_red' end;
  end if;
  v_eorder := array[v_effect] || array(
    select e from unnest(array['none', 'holo', 'negative', 'ultra_red']) e where e <> v_effect);

  -- sempre um lendário da roleta que a pessoa ainda não tem
  for ei in 1..cardinality(v_eorder) loop
    select pi.* into v_item
      from poster_items pi
     where pi.is_active and pi.exclusive is null and pi.rarity = 'legendary'
       and not exists (select 1 from user_posters up
                        where up.user_id = v_uid and up.item_id = pi.id and up.effect = v_eorder[ei] and up.reset_at is null)
     order by random()
     limit 1;
    if found then
      v_effect := v_eorder[ei];
      v_found := true;
      exit;
    end if;
  end loop;
  if not v_found then
    raise exception 'collection_complete';
  end if;

  update jackpot_wallets set legend_tickets = legend_tickets - 1, updated_at = now() where user_id = v_uid;

  insert into user_posters as up (user_id, item_id, effect) values (v_uid, v_item.id, v_effect)
  on conflict (user_id, item_id, effect) do update
     set reset_at = null, left_via = null, copies = 1, first_pulled_at = now(), last_pulled_at = now();
  insert into jackpot_pulls (user_id, kind, item_id, rarity, effect, duplicate, fragments_gained, from_bonus, lucky, legend)
  values (v_uid, 'special', v_item.id, v_item.rarity, v_effect, false, 0, true, false, true);

  perform jackpot_void_stale_trades(array[v_uid]);

  select * into w from jackpot_wallets where user_id = v_uid;

  return jsonb_build_object(
    'item', poster_item_json(v_item),
    'effect', v_effect,
    'kind', 'legend',
    'chip', 'legend',
    'lucky', false,
    'tickets', w.tickets,
    'special_tickets', w.special_tickets,
    'special_weekly', coalesce(is_premium_active(v_uid), false) and not exists (
      select 1 from jackpot_pulls p
       where p.user_id = v_uid and p.kind = 'special' and not p.voided and not p.from_bonus
         and p.created_at >= b.starts_at and p.created_at < b.ends_at),
    'legend_tickets', w.legend_tickets,
    'lucky_progress', w.lucky_progress,
    'lucky_spins', w.lucky_spins,
    'lucky_goal', 10,
    'lucky_earned', false
  );
end;
$f$;
revoke all on function public.jackpot_pull_legend() from public, anon;
grant execute on function public.jackpot_pull_legend() to authenticated, service_role;

-- O estado e a mesa do contrato ganham os campos novos (definição vinda do banco, troca de trechos conferidos).
create or replace function pg_temp.swap_n(p_def text, p_old text, p_new text, p_times integer, p_label text)
returns text
language plpgsql
as $f$
begin
  if (length(p_def) - length(replace(p_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '%: o trecho não aparece % vez(es)', p_label, p_times;
  end if;
  return replace(p_def, p_old, p_new);
end;
$f$;

do $do$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.get_jackpot_state()'::regprocedure);
  if position('legend_tickets' in v_def) > 0 then
    raise exception 'get_jackpot_state: legend_tickets já está lá';
  end if;
  v_def := pg_temp.swap_n(v_def,
$s$    'special_available', v_weekly or w.special_tickets > 0,
$s$,
$s$    'special_available', v_weekly or w.special_tickets > 0,
    -- 01/12/2026: as fichas lendárias (do contrato lendário da Cobra)
    'legend_tickets', w.legend_tickets,
$s$, 1, 'get_jackpot_state legend_tickets');
  execute v_def;

  v_def := pg_get_functiondef('public.get_jackpot_contract_board()'::regprocedure);
  if position('''legend''' in v_def) > 0 then
    raise exception 'get_jackpot_contract_board: o bloco legend já está lá';
  end if;
  v_def := pg_temp.swap_n(v_def,
$s$    'posters', (
$s$,
$s$    -- 01/12/2026: o contrato lendário da Cobra (dois lendários por um item dela)
    'legend', jsonb_build_object(
      'open', s.legend_contract_open,
      'size', s.legend_contract_size,
      'kit_chance', s.legend_contract_kit_chance,
      'kits_left', jackpot_cobra_kits_left(v_uid)),
    'posters', (
$s$, 1, 'get_jackpot_contract_board legend');
  v_def := pg_temp.swap_n(v_def,
$s$         and pi.rarity in ('common', 'rare', 'epic')));$s$,
$s$         and pi.rarity in ('common', 'rare', 'epic', 'legendary')));$s$, 1, 'get_jackpot_contract_board lendários');
  execute v_def;
end;
$do$;
