-- A Pipoqueira: o jogo novo do estúdio (11/12/2026).
--
-- Pedido do Bruno (10/12/2026, 20h07): "Modal pipoqueira, quando ela for
-- adicionada ao estudo, terá um timer no estilo colheita feliz, a cada 24 horas
-- ela vai dar um saquinho de pipocas. Para acelerar a pipoqueira em 6, 8 ou 12
-- horas, com uma missão ou até um convite de amigo que adiciona o item robô
-- pipoqueiro que acelera a fabricação das pipocas em 2x para sempre. O prêmio
-- de 30 pipocas libera os kits especiais da cobra. Vamos transferir o aquário e
-- o pântano dos itens do jackpot [...] ela vende o aquário para o usuário, item
-- de estúdio, por mais 60 pipocas libera o kit de banner e moldura do aquário.
-- [...] O do aquário será um jogo de pesca, onde você vai usar conceitos reais
-- de clima e condições que podem variar durante o dia, ah, e região do lago
-- [...] quando o usuário limpar o aquário que deve ser a ação permitida a cada
-- 24 horas, ele ganha uma isca [...] quase como um 'campo minado' o usuário
-- deve escolher a região [...] e no final as outras revelam o que tinham."
--
-- O que este arquivo faz:
--   1. as tabelas do jogo (todas com RLS e SEM política: só as funções leem e
--      escrevem; o tabuleiro do lago fica no banco para ninguém espiar);
--   2. as regras: a bandeja (1 saquinho a cada 24 h, 12 h com o robô, até 3
--      guardados), as três missões do dia (6, 8 e 12 horas), a loja da Cobra,
--      o aquário (limpar a cada 24 h dá uma isca; comida toda semana, senão os
--      peixes definham e morrem), o tempo do lago e a pesca;
--   3. (no arquivo seguinte, 20261211001000) o estúdio fica sabendo do aquário
--      e o Aquário e o Pântano Encantado saem do Jackpot.
--
-- Nada aqui mexe em jackpot_pull nem em jackpot_scheduled_pulls. As funções do
-- kit antigo (get_kit_aquarium, kit_aquarium_collect) ficam como estão, para o
-- aplicativo instalado antes desta data.

-- ---------------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------------
create table if not exists public.popcorn_players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  popcorn integer not null default 0 check (popcorn >= 0),
  -- desde quando a bandeja está estourando (as missões puxam isto para trás)
  cook_from timestamptz not null default now(),
  bait integer not null default 0 check (bait >= 0),
  cleaned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.popcorn_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists popcorn_ledger_user on public.popcorn_ledger (user_id, created_at desc);

create table if not exists public.popcorn_mission_claims (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  mission_key text not null,
  hours integer not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day, mission_key)
);

-- a vitrine da Cobra (o preço e o "fora de serviço" mudam aqui, sem publicar nada)
create table if not exists public.popcorn_shop (
  id text primary key,
  kind text not null check (kind in ('studio', 'kit', 'decor')),
  price integer not null check (price > 0),
  requires text references public.popcorn_shop (id),
  is_open boolean not null default true,
  sort integer not null default 0,
  frame_id text,
  banner_id text
);

create table if not exists public.popcorn_owned (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.popcorn_shop (id),
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.popcorn_species (
  id text primary key,
  rarity text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  -- as regiões do lago em que ele aparece
  zones text[] not null,
  weight numeric not null default 1,
  -- o tubarão: come peixe comum que acabou de chegar
  predator boolean not null default false,
  sort integer not null default 0
);

create table if not exists public.popcorn_fish (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  species text not null references public.popcorn_species (id),
  caught_at timestamptz not null default now(),
  -- a última refeição: 7 dias de barriga cheia, depois a vida cai até o dia 10
  fed_at timestamptz not null default now(),
  -- entrou com o tubarão em casa e ficou: virou amigo
  friend boolean not null default false,
  gone_at timestamptz,
  gone_how text check (gone_how in ('sold', 'eaten', 'collected')),
  gone_by uuid
);
create index if not exists popcorn_fish_live on public.popcorn_fish (user_id) where gone_at is null;

create table if not exists public.popcorn_boards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- o bloco de tempo em que o lago foi olhado (muda a cada 4 horas)
  block text not null,
  tiles jsonb not null,
  signs jsonb not null,
  created_at timestamptz not null default now(),
  picked smallint,
  picked_at timestamptz,
  -- o peixe no balde, esperando a pessoa decidir (ficar ou vender)
  pending text,
  resolved_at timestamptz
);
create unique index if not exists popcorn_boards_open on public.popcorn_boards (user_id) where picked is null;
create index if not exists popcorn_boards_pending on public.popcorn_boards (user_id) where pending is not null and resolved_at is null;

alter table public.popcorn_players enable row level security;
alter table public.popcorn_ledger enable row level security;
alter table public.popcorn_mission_claims enable row level security;
alter table public.popcorn_shop enable row level security;
alter table public.popcorn_owned enable row level security;
alter table public.popcorn_species enable row level security;
alter table public.popcorn_fish enable row level security;
alter table public.popcorn_boards enable row level security;

-- ---------------------------------------------------------------------------
-- 2. A vitrine e os peixes
-- ---------------------------------------------------------------------------
insert into public.popcorn_shop (id, kind, price, requires, is_open, sort, frame_id, banner_id) values
  ('tank', 'studio', 30, null, true, 1, null, null),
  ('kit-aquarium', 'kit', 60, 'tank', true, 2, 'aquarium', 'aquarium'),
  -- o pântano ainda está sendo desenhado pelo Bruno: "Out of order"
  ('outhouse', 'studio', 30, null, false, 3, null, null),
  ('kit-swamp', 'kit', 60, 'outhouse', false, 4, 'swamp', 'swamp'),
  ('decor-anchor', 'decor', 6, 'tank', true, 10, null, null),
  ('decor-clam', 'decor', 8, 'tank', true, 11, null, null),
  ('decor-chest', 'decor', 10, 'tank', true, 12, null, null),
  ('decor-helmet', 'decor', 12, 'tank', true, 13, null, null),
  ('decor-columns', 'decor', 14, 'tank', true, 14, null, null),
  ('decor-galleon', 'decor', 20, 'tank', true, 15, null, null)
on conflict (id) do nothing;

insert into public.popcorn_species (id, rarity, zones, weight, predator, sort) values
  ('clown', 'common', array['rocks', 'cove', 'island', 'shallow'], 1, false, 1),
  ('gold', 'common', array['shallow', 'pier', 'spring', 'reeds'], 1, false, 2),
  ('flounder', 'common', array['shallow', 'cove', 'deep'], 0.8, false, 3),
  ('flying', 'common', array['open', 'island', 'spring'], 0.8, false, 4),
  ('tang', 'rare', array['rocks', 'island', 'cove'], 1, false, 5),
  ('betta', 'rare', array['reeds', 'shallow'], 1, false, 6),
  ('angel', 'rare', array['reeds', 'spring', 'pier'], 1, false, 7),
  ('piranha', 'rare', array['reeds', 'spring', 'cove'], 0.8, false, 8),
  ('catfish', 'rare', array['deep', 'pier', 'rocks'], 0.8, false, 9),
  ('wrasse', 'epic', array['rocks', 'island'], 1, false, 10),
  ('marlin', 'epic', array['open'], 1, false, 11),
  ('angler', 'epic', array['deep'], 1, false, 12),
  ('shark', 'epic', array['open', 'deep', 'cove'], 0.8, true, 13),
  ('orca', 'legendary', array['open', 'island'], 1, false, 14),
  ('whale', 'legendary', array['deep', 'open'], 1, false, 15)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Ajudantes (ninguém de fora chama)
-- ---------------------------------------------------------------------------
-- O robô pipoqueiro: de quem já trouxe um amigo pelo convite (vale para sempre,
-- e vale para quem convidou antes de o jogo existir).
create or replace function public.popcorn_has_robot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from invite_redemptions r where r.inviter_id = p_uid);
$function$;

create or replace function public.popcorn_period(p_uid uuid)
returns interval
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when popcorn_has_robot(p_uid) then interval '12 hours' else interval '24 hours' end;
$function$;

-- quantos saquinhos estão prontos na bandeja (cabem 3)
create or replace function public.popcorn_ready(p_from timestamptz, p_period interval)
returns integer
language sql
stable
set search_path to 'public'
as $function$
  select least(3, greatest(0, floor(extract(epoch from (now() - p_from)) / extract(epoch from p_period))))::int;
$function$;

-- a ficha da pessoa no jogo; na primeira vez, o primeiro saquinho já está pronto
create or replace function public.popcorn_player(p_uid uuid)
returns public.popcorn_players
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  pl popcorn_players;
begin
  insert into popcorn_players (user_id, cook_from) values (p_uid, now() - interval '24 hours') on conflict do nothing;
  select * into pl from popcorn_players where user_id = p_uid;
  return pl;
end;
$function$;

create or replace function public.popcorn_is_bot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from bot_accounts b where b.user_id = p_uid);
$function$;

create or replace function public.popcorn_day_start()
returns timestamptz
language sql
stable
as $function$
  select date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
$function$;

-- As três missões do dia (o dia vira à meia-noite de Brasília). O progresso
-- vem do que o Jackpot já anota (jackpot_actions): títulos diferentes no dia.
create or replace function public.popcorn_missions(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  with acts as (
    select a.kind, count(distinct (a.media_type, a.tmdb_id))::int as n
      from jackpot_actions a
     where a.user_id = p_uid and a.created_at >= popcorn_day_start()
     group by a.kind
  ),
  m (key, kind, goal, hours, sort) as (
    values ('rate1', 'rate', 1, 6, 1), ('watch1', 'watchlist', 1, 8, 2), ('rate3', 'rate', 3, 12, 3)
  )
  select jsonb_agg(jsonb_build_object(
           'key', m.key,
           'hours', m.hours,
           'goal', m.goal,
           'progress', least(m.goal, coalesce((select a.n from acts a where a.kind = m.kind), 0)),
           'claimed', exists (select 1 from popcorn_mission_claims c
                               where c.user_id = p_uid and c.day = (now() at time zone 'America/Sao_Paulo')::date and c.mission_key = m.key)
         ) order by m.sort)
    from m;
$function$;

-- A vida de um peixe pela fome: cheia por 7 dias, depois cai até zerar no dia 10.
create or replace function public.popcorn_fish_hp(p_fed timestamptz)
returns integer
language sql
stable
as $function$
  select case
           when now() - p_fed <= interval '7 days' then 100
           when now() - p_fed >= interval '10 days' then 0
           else greatest(1, round(100 * (864000 - extract(epoch from (now() - p_fed))) / 259200.0))::int
         end;
$function$;

create or replace function public.popcorn_credit_chip(p_uid uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform jackpot_wallet_row(p_uid);
  update jackpot_wallets
     set tickets = tickets + (case when p_kind = 'common' then 1 else 0 end),
         special_tickets = special_tickets + (case when p_kind = 'special' then 1 else 0 end),
         legend_tickets = legend_tickets + (case when p_kind = 'legend' then 1 else 0 end),
         updated_at = now()
   where user_id = p_uid;
end;
$function$;

-- quanto vale um peixe vivo na banca da Cobra
create or replace function public.popcorn_sell_chip(p_rarity text)
returns text
language sql
immutable
as $function$
  select case p_rarity when 'legendary' then 'legend' when 'epic' then 'special' else 'common' end;
$function$;

-- ---------------------------------------------------------------------------
-- 4. O tempo do lago
-- ---------------------------------------------------------------------------
-- Um tempo de mentira com as regras do tempo de verdade, igual para todo
-- mundo: muda a cada 4 horas (hora de Brasília), a neblina só vem com o ar
-- frio, o termômetro segue a estação, e a lua é a do céu.
create or replace function public.popcorn_lake_block(p_at timestamptz)
returns jsonb
language plpgsql
stable
set search_path to 'public'
as $function$
declare
  v_local timestamp := p_at at time zone 'America/Sao_Paulo';
  v_day date := v_local::date;
  v_b int := extract(hour from v_local)::int / 4;
  v_key text := to_char(v_local, 'YYYYMMDD') || '-' || (extract(hour from v_local)::int / 4);
  v_h bigint := abs(hashtextextended('lake:' || to_char(v_local, 'YYYYMMDD') || '-' || (extract(hour from v_local)::int / 4), 0) % 1000000);
  v_roll int;
  v_sky text;
  v_period text;
  v_wind int;
  v_temp int;
  v_age numeric;
  v_moon text;
  v_from timestamptz;
begin
  v_roll := (v_h % 100)::int;
  v_sky := case
             when v_roll < 30 then 'clear'
             when v_roll < 54 then 'cloudy'
             when v_roll < 70 then 'drizzle'
             when v_roll < 82 then 'wind'
             when v_roll < 92 then 'fog'
             else 'storm'
           end;
  v_period := (array['night', 'dawn', 'morning', 'midday', 'dusk', 'night'])[v_b + 1];
  -- neblina não aguenta o sol a pino
  if v_sky = 'fog' and v_period in ('midday', 'dusk') then
    v_sky := 'cloudy';
  end if;
  v_wind := case v_sky
              when 'wind' then 28 + ((v_h / 100) % 18)
              when 'storm' then 35 + ((v_h / 100) % 25)
              when 'fog' then (v_h / 100) % 5
              else 4 + ((v_h / 100) % 14)
            end;
  v_temp := round(22 + 5 * cos(2 * pi() * (extract(doy from v_day) - 20) / 365.0)
                  + (case v_period when 'night' then -4 when 'dawn' then -5 when 'morning' then 0 when 'midday' then 4 else 1 end)
                  + (case v_sky when 'storm' then -3 when 'drizzle' then -2 when 'fog' then -2 when 'clear' then 1 else 0 end))::int;
  -- a lua média: dias desde uma lua cheia conhecida (a mesma conta do kit do pântano)
  v_age := mod((extract(epoch from (p_at - timestamptz '2000-01-21 04:40:00+00')) / 86400.0)::numeric, 29.530588853);
  if v_age < 0 then
    v_age := v_age + 29.530588853;
  end if;
  v_moon := case
              when v_age < 1.5 or v_age > 28.03 then 'full'
              when abs(v_age - 14.765) < 1.5 then 'new'
              when v_age < 14.765 then 'waning'
              else 'waxing'
            end;
  v_from := (v_day::timestamp + make_interval(hours => v_b * 4)) at time zone 'America/Sao_Paulo';
  return jsonb_build_object('key', v_key, 'from', v_from, 'until', v_from + interval '4 hours',
                            'sky', v_sky, 'period', v_period, 'wind', v_wind, 'temp', v_temp, 'moon', v_moon);
end;
$function$;

-- O boletim: o bloco de agora, a pressão (cai antes da chuva, sobe depois
-- dela), o quanto o peixe está mordendo e os três blocos seguintes.
create or replace function public.popcorn_lake_weather(p_at timestamptz)
returns jsonb
language plpgsql
stable
set search_path to 'public'
as $function$
declare
  w jsonb := popcorn_lake_block(p_at);
  n jsonb := popcorn_lake_block(p_at + interval '4 hours');
  v_wet boolean := (w ->> 'sky') in ('storm', 'drizzle');
  v_next_wet boolean := (n ->> 'sky') in ('storm', 'drizzle');
  v_pressure text;
  v_bite int;
begin
  v_pressure := case when v_next_wet and not v_wet then 'falling' when v_wet and not v_next_wet then 'rising' else 'steady' end;
  v_bite := 50
    + (case w ->> 'period' when 'dawn' then 20 when 'dusk' then 20 when 'midday' then -15 when 'night' then 5 else 0 end)
    + (case v_pressure when 'falling' then 15 when 'rising' then -10 else 0 end)
    + (case w ->> 'sky' when 'cloudy' then 10 when 'drizzle' then 15 when 'storm' then -5 when 'fog' then 5 when 'wind' then -5 else 0 end)
    + (case w ->> 'moon' when 'full' then 10 when 'new' then 5 else 0 end);
  return w || jsonb_build_object(
    'pressure', v_pressure,
    'bite', least(99, greatest(5, v_bite)),
    'next', jsonb_build_array(
      n - 'key',
      popcorn_lake_block(p_at + interval '8 hours') - 'key',
      popcorn_lake_block(p_at + interval '12 hours') - 'key'));
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5. O tabuleiro do lago
-- ---------------------------------------------------------------------------
-- Nove regiões. Cada uma sorteia o que tem (nada, ficha comum, especial ou
-- lendária, ou um peixe da região), com o tempo mexendo nos pesos. Parte do
-- que há embaixo aparece na superfície: ondinhas (peixe), brilho (ficha),
-- sombra (lendário ou tubarão). Quanto pior a visibilidade, menos sinais; com
-- vento, há ondinhas onde não há nada.
create or replace function public.popcorn_board_make(p_weather jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  zones constant text[] := array['reeds', 'spring', 'rocks', 'shallow', 'open', 'pier', 'cove', 'deep', 'island'];
  rarities constant text[] := array['common', 'rare', 'epic', 'legendary'];
  v_sky text := p_weather ->> 'sky';
  v_period text := p_weather ->> 'period';
  v_pressure text := p_weather ->> 'pressure';
  v_moon text := p_weather ->> 'moon';
  v_show numeric;
  v_false numeric;
  -- 1 nada · 2 ficha comum · 3 ficha especial · 4 ficha lendária · 5 a 8 peixe comum, raro, épico, lendário
  w numeric[];
  v_zone text;
  v_roll numeric;
  v_acc numeric;
  v_cat int;
  v_sp text;
  v_pred boolean;
  v_tile jsonb;
  v_sign text;
  v_tiles jsonb := '[]'::jsonb;
  v_signs jsonb := '[]'::jsonb;
  v_has_fish boolean := false;
  i int;
  j int;
begin
  v_show := case v_sky when 'clear' then 0.8 when 'cloudy' then 0.65 when 'drizzle' then 0.55 when 'wind' then 0.5 when 'storm' then 0.35 else 0.3 end;
  v_false := case v_sky when 'wind' then 0.35 when 'storm' then 0.25 when 'drizzle' then 0.2 else 0.12 end;
  for i in 1..9 loop
    v_zone := zones[i];
    w := array[38, 16, 5, 1, 22, 11, 5, 2]::numeric[];
    -- o céu
    if v_sky = 'clear' then
      w[2] := w[2] * 1.2; w[5] := w[5] * 1.1;
    elsif v_sky = 'cloudy' then
      w[6] := w[6] * 1.3; w[1] := w[1] * 0.95;
    elsif v_sky = 'drizzle' then
      w[6] := w[6] * 1.5; w[7] := w[7] * 1.3; w[1] := w[1] * 0.85;
    elsif v_sky = 'wind' then
      w[1] := w[1] * 1.1;
      if v_zone in ('open', 'island') then
        w[5] := w[5] * 1.4; w[7] := w[7] * 1.3;
      end if;
    elsif v_sky = 'fog' then
      w[3] := w[3] * 1.8; w[4] := w[4] * 1.5; w[8] := w[8] * 1.5;
    elsif v_sky = 'storm' then
      w[1] := w[1] * 1.25; w[3] := w[3] * 1.5; w[4] := w[4] * 2; w[7] := w[7] * 1.6; w[8] := w[8] * 2;
    end if;
    -- a hora: o peixe come no amanhecer e no entardecer; ao meio-dia desce, e o fundo brilha
    if v_period in ('dawn', 'dusk') then
      w[5] := w[5] * 1.3; w[6] := w[6] * 1.3; w[7] := w[7] * 1.3; w[8] := w[8] * 1.3;
    elsif v_period = 'midday' then
      w[5] := w[5] * 0.8; w[6] := w[6] * 0.8; w[7] := w[7] * 0.8; w[8] := w[8] * 0.8;
      w[2] := w[2] * 1.2; w[3] := w[3] * 1.2; w[4] := w[4] * 1.2;
    elsif v_period = 'night' then
      w[5] := w[5] * 0.8; w[7] := w[7] * 1.4; w[8] := w[8] * 1.4;
    end if;
    -- o barômetro: caindo, o peixe se alimenta antes da chuva
    if v_pressure = 'falling' then
      w[5] := w[5] * 1.2; w[6] := w[6] * 1.2; w[7] := w[7] * 1.2; w[8] := w[8] * 1.2;
    elsif v_pressure = 'rising' then
      w[5] := w[5] * 0.9; w[6] := w[6] * 0.9; w[7] := w[7] * 0.9; w[8] := w[8] * 0.9;
    end if;
    -- a lua
    if v_moon = 'full' then
      w[8] := w[8] * 2; w[4] := w[4] * 1.5;
    elsif v_moon = 'new' then
      w[7] := w[7] * 1.5;
    end if;
    -- a região
    if v_zone = 'deep' then
      w[4] := w[4] * 2; w[8] := w[8] * 1.5; w[5] := w[5] * 0.7;
    elsif v_zone = 'shallow' then
      w[5] := w[5] * 1.3; w[2] := w[2] * 1.2;
    elsif v_zone = 'pier' then
      w[2] := w[2] * 1.5; w[3] := w[3] * 1.3;
    elsif v_zone = 'reeds' then
      w[6] := w[6] * 1.3;
    elsif v_zone = 'open' then
      w[7] := w[7] * 1.2;
    end if;
    -- sem peixe dessa raridade nesta região, a vez não existe
    for j in 5..8 loop
      if not exists (select 1 from popcorn_species s where s.rarity = rarities[j - 4] and v_zone = any (s.zones)) then
        w[j] := 0;
      end if;
    end loop;

    v_roll := random() * (w[1] + w[2] + w[3] + w[4] + w[5] + w[6] + w[7] + w[8]);
    v_acc := 0;
    v_cat := 1;
    for j in 1..8 loop
      v_acc := v_acc + w[j];
      if v_roll < v_acc then
        v_cat := j;
        exit;
      end if;
    end loop;

    v_sign := null;
    if v_cat = 1 then
      v_tile := jsonb_build_object('k', 'junk', 'v', (array['boot', 'weeds', 'can'])[1 + floor(random() * 3)::int]);
      if random() < v_false then
        v_sign := 'ripple';
      end if;
    elsif v_cat <= 4 then
      v_tile := jsonb_build_object('k', 'chip', 'v', (array['common', 'special', 'legend'])[v_cat - 1]);
      if random() < v_show then
        v_sign := 'glint';
      end if;
    else
      select s.id, s.predator into v_sp, v_pred
        from popcorn_species s
       where s.rarity = rarities[v_cat - 4] and v_zone = any (s.zones)
       order by -ln(1 - random() * 0.999999) / s.weight
       limit 1;
      v_tile := jsonb_build_object('k', 'fish', 'v', v_sp, 'r', rarities[v_cat - 4]);
      v_has_fish := true;
      if random() < v_show then
        v_sign := case when v_cat = 8 or v_pred then 'shadow' else 'ripple' end;
      end if;
    end if;
    v_tiles := v_tiles || jsonb_build_array(v_tile);
    v_signs := v_signs || jsonb_build_array(to_jsonb(v_sign));
  end loop;

  -- um lago sem peixe nenhum não é lago: o raso sempre tem ao menos um comum
  if not v_has_fish then
    select s.id into v_sp from popcorn_species s where s.rarity = 'common' and 'shallow' = any (s.zones) order by random() limit 1;
    v_tiles := jsonb_set(v_tiles, '{3}', jsonb_build_object('k', 'fish', 'v', v_sp, 'r', 'common'));
    v_signs := jsonb_set(v_signs, '{3}', case when random() < v_show then '"ripple"'::jsonb else 'null'::jsonb end);
  end if;
  return jsonb_build_object('tiles', v_tiles, 'signs', v_signs);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6. O estado inteiro (o que o modal desenha)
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
      'clean_at', case when p_cleaned is null or p_cleaned + interval '24 hours' <= now() then null else p_cleaned + interval '24 hours' end,
      'dirty', case when p_cleaned is null or now() - p_cleaned > interval '72 hours' then 2 when now() - p_cleaned > interval '24 hours' then 1 else 0 end,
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

-- O que o estúdio precisa saber (vai dentro de get_persona_world): só leitura.
create or replace function public.popcorn_world_json(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'tank', exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank'),
    'robot', popcorn_has_robot(p_uid),
    'fish', coalesce((select jsonb_agg(f.species order by f.caught_at, f.id)
                        from popcorn_fish f
                       where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0), '[]'::jsonb),
    'dead', (select count(*)::int from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) = 0),
    'decor', coalesce((select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
                         from popcorn_owned o join popcorn_shop i on i.id = o.item_id
                        where o.user_id = p_uid and i.kind = 'decor'), '[]'::jsonb),
    'dirty', coalesce((select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                                   when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
                         from popcorn_players pl where pl.user_id = p_uid), 2),
    -- quem nunca abriu a pipoqueira tem o primeiro saquinho esperando
    'ready', coalesce((select popcorn_ready(pl.cook_from, popcorn_period(p_uid)) from popcorn_players pl where pl.user_id = p_uid), 1)
  );
$function$;

-- ---------------------------------------------------------------------------
-- 7. O que o aplicativo chama
-- ---------------------------------------------------------------------------
create or replace function public.get_popcorn()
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
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  return popcorn_state(v_uid);
end;
$function$;

-- Colher: leva o que está pronto. Com a bandeja cheia a máquina estava
-- parada, então o relógio recomeça agora; senão, o que já estourou do próximo
-- saquinho continua valendo.
create or replace function public.popcorn_harvest()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  v_period interval;
  v_ready int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  v_period := popcorn_period(v_uid);
  v_ready := popcorn_ready(pl.cook_from, v_period);
  if v_ready < 1 then
    return jsonb_build_object('ok', false, 'error', 'not_ready') || jsonb_build_object('state', popcorn_state(v_uid));
  end if;
  update popcorn_players
     set popcorn = popcorn + v_ready,
         cook_from = case when v_ready >= 3 then now() else cook_from + v_ready * v_period end,
         updated_at = now()
   where user_id = v_uid;
  insert into popcorn_ledger (user_id, delta, reason) values (v_uid, v_ready, 'harvest');
  return jsonb_build_object('ok', true, 'got', v_ready, 'state', popcorn_state(v_uid));
end;
$function$;

-- Uma missão cumprida adianta o relógio (6, 8 ou 12 horas). Com a bandeja
-- cheia não há o que adiantar: a pessoa colhe primeiro.
create or replace function public.popcorn_claim_mission(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  v_m jsonb;
  v_hours int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  select x.val into v_m from jsonb_array_elements(popcorn_missions(v_uid)) as x (val) where x.val ->> 'key' = p_key;
  if v_m is null then
    return jsonb_build_object('ok', false, 'error', 'bad_mission');
  end if;
  if (v_m ->> 'claimed')::boolean then
    return jsonb_build_object('ok', false, 'error', 'claimed', 'state', popcorn_state(v_uid));
  end if;
  if (v_m ->> 'progress')::int < (v_m ->> 'goal')::int then
    return jsonb_build_object('ok', false, 'error', 'not_done', 'state', popcorn_state(v_uid));
  end if;
  if popcorn_ready(pl.cook_from, popcorn_period(v_uid)) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'full', 'state', popcorn_state(v_uid));
  end if;
  v_hours := (v_m ->> 'hours')::int;
  insert into popcorn_mission_claims (user_id, day, mission_key, hours)
  values (v_uid, (now() at time zone 'America/Sao_Paulo')::date, p_key, v_hours);
  update popcorn_players set cook_from = cook_from - make_interval(hours => v_hours), updated_at = now() where user_id = v_uid;
  return jsonb_build_object('ok', true, 'hours', v_hours, 'state', popcorn_state(v_uid));
end;
$function$;

-- A banca da Cobra.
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
  if exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = it.id) then
    return jsonb_build_object('ok', false, 'error', 'owned', 'state', popcorn_state(v_uid));
  end if;
  if it.requires is not null and not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = it.requires) then
    return jsonb_build_object('ok', false, 'error', 'requires', 'requires', it.requires);
  end if;
  if pl.popcorn < it.price then
    return jsonb_build_object('ok', false, 'error', 'poor', 'missing', it.price - pl.popcorn);
  end if;
  update popcorn_players set popcorn = popcorn - it.price, updated_at = now() where user_id = v_uid;
  insert into popcorn_owned (user_id, item_id) values (v_uid, it.id);
  insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, -it.price, 'buy', it.id);
  if it.kind = 'kit' then
    insert into user_cosmetic_unlocks (user_id, category, cosmetic_id, source)
    values (v_uid, 'frame', it.frame_id, 'popcorn'), (v_uid, 'banner', it.banner_id, 'popcorn')
    on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'item', it.id, 'kind', it.kind, 'state', popcorn_state(v_uid));
end;
$function$;

-- Vestir a moldura e o banner de um kit comprado aqui.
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
  if not is_cosmetic_unlocked(v_uid, 'frame', it.frame_id) or not is_cosmetic_unlocked(v_uid, 'banner', it.banner_id) then
    return jsonb_build_object('ok', false, 'error', 'not_owned');
  end if;
  update profiles set avatar_frame = it.frame_id, banner = it.banner_id, updated_at = now() where id = v_uid;
  return jsonb_build_object('ok', true, 'frame_id', it.frame_id, 'banner_id', it.banner_id);
end;
$function$;

-- Limpar o vidro: uma vez a cada 24 horas, e rende uma isca (cabem 5).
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
  if pl.cleaned_at is not null and pl.cleaned_at + interval '24 hours' > now() then
    return jsonb_build_object('ok', false, 'error', 'too_soon', 'state', popcorn_state(v_uid));
  end if;
  v_got := case when pl.bait < 5 then 1 else 0 end;
  update popcorn_players set cleaned_at = now(), bait = bait + v_got, updated_at = now() where user_id = v_uid;
  return jsonb_build_object('ok', true, 'bait', v_got, 'state', popcorn_state(v_uid));
end;
$function$;

-- Dar comida: todo peixe vivo volta a ter 7 dias de barriga cheia.
create or replace function public.popcorn_tank_feed()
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
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  update popcorn_fish set fed_at = now()
   where user_id = v_uid and gone_at is null and popcorn_fish_hp(fed_at) > 0;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'fed', v_n, 'state', popcorn_state(v_uid));
end;
$function$;

-- Olhar o lago: o boletim e os sinais na superfície. O que há embaixo fica no
-- banco. Se o tempo virou desde a última olhada, o lago é outro.
create or replace function public.popcorn_lake()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  v_weather jsonb;
  b popcorn_boards;
  v_made jsonb;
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
  v_weather := popcorn_lake_weather(now());
  select * into b from popcorn_boards where user_id = v_uid and picked is null;
  if not found then
    v_made := popcorn_board_make(v_weather);
    insert into popcorn_boards (user_id, block, tiles, signs)
    values (v_uid, v_weather ->> 'key', v_made -> 'tiles', v_made -> 'signs')
    returning * into b;
  elsif b.block <> (v_weather ->> 'key') then
    v_made := popcorn_board_make(v_weather);
    update popcorn_boards set block = v_weather ->> 'key', tiles = v_made -> 'tiles', signs = v_made -> 'signs', created_at = now()
     where id = b.id
    returning * into b;
  end if;
  return jsonb_build_object(
    'ok', true,
    'weather', v_weather,
    'board', jsonb_build_object('id', b.id, 'signs', b.signs),
    'bait', pl.bait,
    'pending', (select x.pending from popcorn_boards x where x.user_id = v_uid and x.pending is not null and x.resolved_at is null order by x.id desc limit 1),
    'room', 8 - (select count(*)::int from popcorn_fish f where f.user_id = v_uid and f.gone_at is null),
    'shark', exists (select 1 from popcorn_fish f join popcorn_species s on s.id = f.species
                      where f.user_id = v_uid and f.gone_at is null and s.predator and popcorn_fish_hp(f.fed_at) > 0)
  );
end;
$function$;

-- Lançar a isca numa região. Ficha cai na carteira na hora; peixe vai para o
-- balde e espera a pessoa decidir. As outras regiões se revelam.
create or replace function public.popcorn_cast(p_board bigint, p_region integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  b popcorn_boards;
  v_tile jsonb;
  v_fish text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if p_region is null or p_region < 0 or p_region > 8 then
    return jsonb_build_object('ok', false, 'error', 'bad_region');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  if exists (select 1 from popcorn_boards x where x.user_id = v_uid and x.pending is not null and x.resolved_at is null) then
    return jsonb_build_object('ok', false, 'error', 'pending');
  end if;
  select * into b from popcorn_boards where id = p_board and user_id = v_uid and picked is null for update;
  if not found or b.block <> (popcorn_lake_block(now()) ->> 'key') then
    return jsonb_build_object('ok', false, 'error', 'stale');
  end if;
  if pl.bait < 1 then
    return jsonb_build_object('ok', false, 'error', 'no_bait');
  end if;
  update popcorn_players set bait = bait - 1, updated_at = now() where user_id = v_uid;
  v_tile := b.tiles -> p_region;
  if v_tile ->> 'k' = 'chip' then
    perform popcorn_credit_chip(v_uid, v_tile ->> 'v');
  elsif v_tile ->> 'k' = 'fish' then
    v_fish := v_tile ->> 'v';
  end if;
  update popcorn_boards
     set picked = p_region, picked_at = now(), pending = v_fish, resolved_at = case when v_fish is null then now() end
   where id = b.id;
  return jsonb_build_object(
    'ok', true,
    'region', p_region,
    'pick', v_tile,
    'tiles', b.tiles,
    'bait', pl.bait - 1,
    'room', 8 - (select count(*)::int from popcorn_fish f where f.user_id = v_uid and f.gone_at is null),
    'shark', exists (select 1 from popcorn_fish f join popcorn_species s on s.id = f.species
                      where f.user_id = v_uid and f.gone_at is null and s.predator and popcorn_fish_hp(f.fed_at) > 0)
  );
end;
$function$;

-- O peixe do balde: fica no aquário (se couber) ou vai para a banca.
-- Com um tubarão vivo em casa, peixe comum que chega tem 50% de chance de
-- virar almoço (sobra uma ficha básica); o que escapa vira amigo.
create or replace function public.popcorn_catch(p_keep boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  b popcorn_boards;
  sp popcorn_species;
  v_shark boolean;
  v_outcome text;
  v_prize text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  select * into b from popcorn_boards
   where user_id = v_uid and pending is not null and resolved_at is null
   order by id desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'nothing');
  end if;
  select * into sp from popcorn_species where id = b.pending;
  if coalesce(p_keep, false) then
    if (select count(*) from popcorn_fish f where f.user_id = v_uid and f.gone_at is null) >= 8 then
      return jsonb_build_object('ok', false, 'error', 'full');
    end if;
    v_shark := exists (select 1 from popcorn_fish f join popcorn_species s on s.id = f.species
                        where f.user_id = v_uid and f.gone_at is null and s.predator and popcorn_fish_hp(f.fed_at) > 0);
    if v_shark and sp.rarity = 'common' and random() < 0.5 then
      insert into popcorn_fish (user_id, species, gone_at, gone_how) values (v_uid, sp.id, now(), 'eaten');
      perform popcorn_credit_chip(v_uid, 'common');
      v_outcome := 'eaten';
      v_prize := 'common';
    else
      insert into popcorn_fish (user_id, species, friend) values (v_uid, sp.id, v_shark and not sp.predator);
      v_outcome := 'kept';
    end if;
  else
    v_prize := popcorn_sell_chip(sp.rarity);
    insert into popcorn_fish (user_id, species, gone_at, gone_how) values (v_uid, sp.id, now(), 'sold');
    perform popcorn_credit_chip(v_uid, v_prize);
    v_outcome := 'sold';
  end if;
  update popcorn_boards set resolved_at = now() where id = b.id;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'species', sp.id, 'prize', v_prize, 'state', popcorn_state(v_uid));
end;
$function$;

-- Vender um peixe vivo do aquário.
create or replace function public.popcorn_fish_sell(p_fish bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  f popcorn_fish;
  v_rarity text;
  v_prize text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  select * into f from popcorn_fish where id = p_fish and user_id = v_uid and gone_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'state', popcorn_state(v_uid));
  end if;
  if popcorn_fish_hp(f.fed_at) = 0 then
    return jsonb_build_object('ok', false, 'error', 'dead', 'state', popcorn_state(v_uid));
  end if;
  select s.rarity into v_rarity from popcorn_species s where s.id = f.species;
  v_prize := popcorn_sell_chip(v_rarity);
  update popcorn_fish set gone_at = now(), gone_how = 'sold', gone_by = v_uid where id = f.id;
  perform popcorn_credit_chip(v_uid, v_prize);
  return jsonb_build_object('ok', true, 'prize', v_prize, 'species', f.species, 'state', popcorn_state(v_uid));
end;
$function$;

-- O aquário de alguém, para o banner do perfil: os peixes de verdade, os
-- enfeites e a sujeira do vidro. Vale para quem está com o banner vestido (ou
-- para o próprio dono, que vê a prévia na loja).
create or replace function public.get_aquarium(p_owner uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if p_owner is null or not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'can_collect', v_uid is not null and not popcorn_is_bot(v_uid),
    'fish', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'sp', f.species, 'hp', popcorn_fish_hp(f.fed_at), 'dead', popcorn_fish_hp(f.fed_at) = 0)
                       order by f.caught_at, f.id)
        from popcorn_fish f
       where f.user_id = p_owner and f.gone_at is null), '[]'::jsonb),
    'decor', coalesce((
      select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
        from popcorn_owned o join popcorn_shop i on i.id = o.item_id
       where o.user_id = p_owner and i.kind = 'decor'), '[]'::jsonb),
    'dirty', coalesce((select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                                   when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
                         from popcorn_players pl where pl.user_id = p_owner), 2)
  );
end;
$function$;

-- O peixe que morreu fica boiando até alguém pegar (como no kit de antes):
-- quem tocar primeiro leva a ficha. Comum e raro, ficha comum; épico e
-- lendário, ficha especial.
create or replace function public.aquarium_collect(p_owner uuid, p_fish bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  f popcorn_fish;
  v_rarity text;
  v_prize text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  select * into f from popcorn_fish where id = p_fish and user_id = p_owner and gone_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  if popcorn_fish_hp(f.fed_at) > 0 then
    return jsonb_build_object('ok', false, 'error', 'alive');
  end if;
  select s.rarity into v_rarity from popcorn_species s where s.id = f.species;
  v_prize := case when v_rarity in ('epic', 'legendary') then 'special' else 'chip' end;
  update popcorn_fish set gone_at = now(), gone_how = 'collected', gone_by = v_uid where id = f.id;
  perform popcorn_credit_chip(v_uid, case when v_prize = 'special' then 'special' else 'common' end);
  return jsonb_build_object('ok', true, 'prize', v_prize, 'species', f.species);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8. Quem pode chamar o quê
-- ---------------------------------------------------------------------------
revoke all on function public.popcorn_has_robot(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_period(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_ready(timestamptz, interval) from public, anon, authenticated;
revoke all on function public.popcorn_player(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_is_bot(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_day_start() from public, anon, authenticated;
revoke all on function public.popcorn_missions(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_fish_hp(timestamptz) from public, anon, authenticated;
revoke all on function public.popcorn_credit_chip(uuid, text) from public, anon, authenticated;
revoke all on function public.popcorn_sell_chip(text) from public, anon, authenticated;
revoke all on function public.popcorn_lake_block(timestamptz) from public, anon, authenticated;
revoke all on function public.popcorn_lake_weather(timestamptz) from public, anon, authenticated;
revoke all on function public.popcorn_board_make(jsonb) from public, anon, authenticated;
revoke all on function public.popcorn_tank_json(uuid, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.popcorn_state(uuid) from public, anon, authenticated;
revoke all on function public.popcorn_world_json(uuid) from public, anon, authenticated;

revoke all on function public.get_popcorn() from public, anon;
revoke all on function public.popcorn_harvest() from public, anon;
revoke all on function public.popcorn_claim_mission(text) from public, anon;
revoke all on function public.popcorn_buy(text) from public, anon;
revoke all on function public.popcorn_equip_kit(text) from public, anon;
revoke all on function public.popcorn_tank_clean() from public, anon;
revoke all on function public.popcorn_tank_feed() from public, anon;
revoke all on function public.popcorn_lake() from public, anon;
revoke all on function public.popcorn_cast(bigint, integer) from public, anon;
revoke all on function public.popcorn_catch(boolean) from public, anon;
revoke all on function public.popcorn_fish_sell(bigint) from public, anon;
revoke all on function public.aquarium_collect(uuid, bigint) from public, anon;
grant execute on function public.get_popcorn() to authenticated;
grant execute on function public.popcorn_harvest() to authenticated;
grant execute on function public.popcorn_claim_mission(text) to authenticated;
grant execute on function public.popcorn_buy(text) to authenticated;
grant execute on function public.popcorn_equip_kit(text) to authenticated;
grant execute on function public.popcorn_tank_clean() to authenticated;
grant execute on function public.popcorn_tank_feed() to authenticated;
grant execute on function public.popcorn_lake() to authenticated;
grant execute on function public.popcorn_cast(bigint, integer) to authenticated;
grant execute on function public.popcorn_catch(boolean) to authenticated;
grant execute on function public.popcorn_fish_sell(bigint) to authenticated;
grant execute on function public.aquarium_collect(uuid, bigint) to authenticated;
-- o banner aparece no perfil de quem visita sem conta também
revoke all on function public.get_aquarium(uuid) from public;
grant execute on function public.get_aquarium(uuid) to anon, authenticated;
