-- A Trilha do Brejo: o jogo do pântano (12/12/2026).
--
-- Pedido do Bruno (11/12/2026, 22h49, com o documento "Projeto: o jogo do
-- pântano"): "Implante esse modal com maestria [...] se encontrar obstaculos na
-- lógica do game ou tiver ideias [...] de melhorias e lapidações pode alterar a
-- vontade." E, às 22h55: "a economia do jogo, bem como itens, devem estar
-- atrelados diretamente a banca da cobra assim como itens de pesca."
--
-- Um modo aventura num mapa de 30 casas. A canoa (20 pipocas na Banca da Cobra,
-- no lugar da casinha "fora de serviço") dá 1 dado a cada 8 h e guarda 3. A
-- mariposa da pessoa lidera: a 1ª letra da Persona dá a classe, a 2ª dá o dom e
-- os títulos avaliados dão a força. Cada dado anda o grupo e a casa onde ele
-- para decide o que acontece. Tudo é sorteado aqui, nunca no navegador.
--
-- O que mudou em relação ao documento, e por quê:
--   • As figuras são originais (burro de carga, ogro eremita, tartaruga sábia...)
--     e só apontam para os filmes; nenhuma é o personagem de um filme.
--   • A letra do Sensorial é P (drug-trip), não S: é assim que os códigos da
--     Persona são escritos.
--   • A força do líder vem direto dos títulos avaliados (menos de 150 = 2,
--     de 150 a 599 = 3, 600 ou mais = 4), que é a mesma régua do nível.
--   • O chefe tinha força 14 na 1ª expedição, e um grupo de começo (líder 3 e
--     dois comuns) não chega lá nem tirando 6: a pessoa ficaria presa na casa
--     30. Ele começa com 11 e cada vez que vence o grupo fica 1 ponto mais
--     fraco até o fim da expedição. O "+2 por expedição" para em +8.
--   • Prever (dom M) via as casas dos dois caminhos, mas o mapa já é fixo e
--     visível para todos: virou "o dado de batalha nunca sai menor que 2".
--   • Laços (dom R) dependia da torcida do banner, que fica para a etapa do
--     kit: por ora vale "+1 em batalha com o grupo completo".
--   • Personagem repetido além das 2 estrelas e item repetido não viram ficha
--     lendária (a tabela dos peixes daria): o encontro a mais vale 1 ficha
--     comum, e a Cobra paga 1 ficha comum a cada 3 itens repetidos.
--   • A Banca da Cobra vende o dado avulso (2 pipocas) e os três itens comuns
--     (4 cada); raros e épicos só saem dos baús.
--   • A minhoca entra no mesmo estoque de iscas (teto 5), com ou sem aquário.
--
-- Por enquanto a canoa e a prateleira da trilha ficam abertas só para a Conta
-- Diretor (is_open = false), como a Pipoqueira estreou. Abrir para todos é um
-- update em popcorn_shop.

-- ── O catálogo e o mapa ──────────────────────────────────────────────────
create table if not exists public.popcorn_swamp_catalog (
  id text primary key,
  kind text not null check (kind in ('char', 'enemy', 'trap', 'item')),
  rarity text check (rarity in ('common', 'rare', 'epic', 'legendary')),
  klass text,
  -- personagem: a força; inimigo: a força na 1ª expedição; item: o bônus em batalha; armadilha: as casas que recua
  power int not null default 0,
  -- no sorteio desde a estreia (os outros chegam em eventos)
  launch boolean not null default true
);
alter table public.popcorn_swamp_catalog enable row level security;
revoke all on public.popcorn_swamp_catalog from anon, authenticated;

insert into public.popcorn_swamp_catalog (id, kind, rarity, klass, power) values
  ('donkey', 'char', 'common', 'scout', 1),
  ('firefly', 'char', 'common', 'healer', 1),
  ('porter', 'char', 'common', 'warrior', 1),
  ('goblin', 'char', 'common', 'scout', 1),
  ('gator', 'char', 'rare', 'warrior', 2),
  ('moonblade', 'char', 'rare', 'warrior', 2),
  ('ogre', 'char', 'epic', 'warrior', 3),
  ('turtle', 'char', 'legendary', 'all', 4),
  ('rats', 'enemy', null, null, 6),
  ('thief', 'enemy', null, null, 7),
  ('twins', 'enemy', null, null, 9),
  ('shadows', 'enemy', null, null, 9),
  ('flood', 'enemy', null, null, 10),
  ('boss', 'enemy', null, null, 11),
  ('mud', 'trap', null, null, 2),
  ('stench', 'trap', null, null, 3),
  ('sorrow', 'trap', null, null, 0),
  ('lights', 'trap', null, null, 0),
  ('fire', 'trap', null, null, 2),
  ('lantern', 'item', 'common', null, 0),
  ('boots', 'item', 'common', null, 0),
  ('oar', 'item', 'common', null, 0),
  ('sword', 'item', 'rare', null, 1),
  ('rope', 'item', 'rare', null, 0),
  ('powder', 'item', 'epic', null, 2),
  ('staff', 'item', 'epic', null, 3),
  ('amulet', 'item', 'legendary', null, 0)
on conflict (id) do nothing;

create table if not exists public.popcorn_swamp_tiles (
  n int not null check (n between 1 and 30),
  -- '' = casa comum aos dois caminhos
  path text not null default '' check (path in ('', 'a', 'b')),
  kind text not null check (kind in ('trail', 'chest', 'meet', 'enemy', 'trap', 'fork', 'camp', 'boss', 'flood')),
  what text references public.popcorn_swamp_catalog (id),
  primary key (n, path)
);
alter table public.popcorn_swamp_tiles enable row level security;
revoke all on public.popcorn_swamp_tiles from anon, authenticated;

insert into public.popcorn_swamp_tiles (n, path, kind, what) values
  -- Margem
  (1, '', 'trail', null), (2, '', 'meet', null), (3, '', 'chest', null), (4, '', 'enemy', 'rats'), (5, '', 'fork', null),
  (6, 'a', 'trail', null), (7, 'a', 'chest', null), (8, 'a', 'trap', 'mud'), (9, 'a', 'trail', null),
  (6, 'b', 'chest', null), (7, 'b', 'enemy', 'twins'), (8, 'b', 'flood', 'flood'), (9, 'b', 'chest', null),
  (10, '', 'camp', null),
  -- Brejo Fundo
  (11, '', 'chest', null), (12, '', 'meet', null), (13, '', 'trap', 'mud'), (14, '', 'fork', null),
  (15, 'a', 'trap', 'lights'), (16, 'a', 'chest', null), (17, 'a', 'enemy', 'thief'), (18, 'a', 'chest', null), (19, 'a', 'trail', null),
  (15, 'b', 'meet', null), (16, 'b', 'trail', null), (17, 'b', 'trap', 'sorrow'), (18, 'b', 'meet', null), (19, 'b', 'trail', null),
  (20, '', 'camp', null),
  -- Ilha da Névoa
  (21, '', 'enemy', 'shadows'), (22, '', 'chest', null), (23, '', 'fork', null),
  (24, 'a', 'chest', null), (25, 'a', 'trap', 'stench'), (26, 'a', 'trail', null), (27, 'a', 'chest', null), (28, 'a', 'trap', 'stench'),
  (24, 'b', 'trap', 'fire'), (25, 'b', 'enemy', 'shadows'), (26, 'b', 'meet', null), (27, 'b', 'enemy', 'shadows'), (28, 'b', 'trail', null),
  (29, '', 'trail', null), (30, '', 'boss', 'boss')
on conflict (n, path) do nothing;

-- ── O que é de cada pessoa ───────────────────────────────────────────────
create table if not exists public.popcorn_swamp (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- o código da Persona guardado no começo da expedição (null = lagarta)
  code text,
  -- o gerador de dados: 3 prontos na estreia
  dice_from timestamptz not null default now() - interval '24 hours',
  pos int not null default 0 check (pos between 0 and 30),
  exp int not null default 1 check (exp >= 1),
  marks int not null default 0 check (marks >= 0),
  paths jsonb not null default '{}'::jsonb,
  effects jsonb not null default '{}'::jsonb,
  party text[] not null default '{}',
  gear jsonb not null default '{}'::jsonb,
  -- o dia (de São Paulo) das marcas de "já usei hoje"
  day date,
  day_flags jsonb not null default '{}'::jsonb,
  rope_used boolean not null default false,
  boss_tired int not null default 0,
  -- só o painel de teste da Conta Diretor: o tempo forçado
  test_weather text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.popcorn_swamp enable row level security;
revoke all on public.popcorn_swamp from anon, authenticated;

create table if not exists public.popcorn_swamp_roster (
  user_id uuid not null references auth.users (id) on delete cascade,
  char_id text not null references public.popcorn_swamp_catalog (id),
  stars smallint not null default 0 check (stars between 0 and 2),
  met_at timestamptz not null default now(),
  primary key (user_id, char_id)
);
alter table public.popcorn_swamp_roster enable row level security;
revoke all on public.popcorn_swamp_roster from anon, authenticated;

create table if not exists public.popcorn_swamp_bag (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.popcorn_swamp_catalog (id),
  n int not null default 1 check (n >= 1),
  primary key (user_id, item_id)
);
alter table public.popcorn_swamp_bag enable row level security;
revoke all on public.popcorn_swamp_bag from anon, authenticated;

-- ── A Banca da Cobra ─────────────────────────────────────────────────────
-- A casinha (que ninguém comprou: estava fechada) vira a canoa; o kit do
-- pântano passa a pedir a canoa; entra a prateleira da trilha.
alter table public.popcorn_shop drop constraint if exists popcorn_shop_kind_check;
alter table public.popcorn_shop add constraint popcorn_shop_kind_check
  check (kind = any (array['studio', 'kit', 'decor', 'guide', 'chip', 'ticket', 'trail']));

update public.popcorn_shop set requires = null where id = 'kit-swamp' and requires = 'outhouse';
update public.popcorn_shop set id = 'canoe', price = 20, sort = 6, is_open = false
 where id = 'outhouse' and not exists (select 1 from public.popcorn_shop c where c.id = 'canoe');
update public.popcorn_shop set requires = 'canoe' where id = 'kit-swamp';

insert into public.popcorn_shop (id, kind, price, requires, is_open, sort, premium_only) values
  ('trail-die', 'trail', 2, 'canoe', false, 20, false),
  ('trail-lantern', 'trail', 4, 'canoe', false, 21, false),
  ('trail-boots', 'trail', 4, 'canoe', false, 22, false),
  ('trail-oar', 'trail', 4, 'canoe', false, 23, false)
on conflict (id) do nothing;

-- ── As peças pequenas ────────────────────────────────────────────────────
create or replace function public.trilha_has_canoe(p_uid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'canoe');
$$;

-- quantos dados estão prontos (1 a cada 8 h, guarda 3)
create or replace function public.trilha_ready(p_from timestamptz)
returns int language sql stable set search_path to 'public' as $$
  select least(3, greatest(0, floor(extract(epoch from (now() - p_from)) / 28800)))::int;
$$;

-- para o estúdio (a lanterna da canoa acende com dado pronto); quem tem a
-- canoa e ainda não abriu a trilha tem os 3 da estreia
create or replace function public.trilha_dice_of(p_uid uuid)
returns int language sql stable security definer set search_path to 'public' as $$
  select case when not trilha_has_canoe(p_uid) then 0
              else coalesce((select trilha_ready(s.dice_from) from popcorn_swamp s where s.user_id = p_uid), 3) end;
$$;

-- o código da Persona de hoje (null = ainda é ovo ou lagarta)
create or replace function public.trilha_code_of(p_uid uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select p.personalidade_completa
    from profiles p
   where p.id = p_uid
     and exists (select 1 from cine_personas cp where cp.code = p.personalidade_completa);
$$;

create or replace function public.trilha_klass(p_code text)
returns text language sql immutable as $$
  select case when substr(p_code, 1, 1) in ('Z', 'X', 'L') then 'warrior'
              when substr(p_code, 1, 1) in ('M', 'A', 'P') then 'scout'
              when substr(p_code, 1, 1) in ('C', 'F', 'R') then 'healer' end;
$$;

create or replace function public.trilha_gift(p_code text)
returns text language sql immutable as $$
  select case when substr(p_code, 2, 1) in ('M', 'X', 'P', 'A', 'C', 'Z', 'R', 'F', 'L') then substr(p_code, 2, 1) end;
$$;

-- a força do líder: os títulos avaliados (a régua do nível do estúdio)
create or replace function public.trilha_leader_power(p_uid uuid)
returns int language sql stable security definer set search_path to 'public' as $$
  select case when n >= 600 then 4 when n >= 150 then 3 else 2 end
    from (select count(*) as n from user_movies um
           where um.user_id = p_uid and um.rating is not null and um.media_type in ('movie', 'tv')) x;
$$;

-- a linha da pessoa: cria na primeira visita e vira o dia
create or replace function public.trilha_row(p_uid uuid)
returns public.popcorn_swamp language plpgsql security definer set search_path to 'public' as $$
declare
  sw popcorn_swamp;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  insert into popcorn_swamp (user_id, code, day) values (p_uid, trilha_code_of(p_uid), v_today)
  on conflict do nothing;
  update popcorn_swamp set day = v_today, day_flags = '{}'::jsonb
   where user_id = p_uid and day is distinct from v_today;
  select * into sw from popcorn_swamp where user_id = p_uid;
  return sw;
end;
$$;

-- um dado a mais na canoa (false = ela já guarda 3)
create or replace function public.trilha_add_die(p_uid uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_from timestamptz;
begin
  select dice_from into v_from from popcorn_swamp where user_id = p_uid;
  if trilha_ready(v_from) >= 3 then
    return false;
  end if;
  update popcorn_swamp set dice_from = dice_from - interval '8 hours', updated_at = now() where user_id = p_uid;
  return true;
end;
$$;

-- um dado a menos (false = não havia nenhum)
create or replace function public.trilha_take_die(p_uid uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_from timestamptz;
  v_ready int;
begin
  select dice_from into v_from from popcorn_swamp where user_id = p_uid;
  v_ready := trilha_ready(v_from);
  if v_ready < 1 then
    return false;
  end if;
  -- com a canoa cheia, o relógio do próximo começa agora
  update popcorn_swamp
     set dice_from = case when v_ready >= 3 then now() - interval '16 hours' else dice_from + interval '8 hours' end,
         updated_at = now()
   where user_id = p_uid;
  return true;
end;
$$;

-- os itens que o grupo está usando (do líder e dos companheiros de agora)
create or replace function public.trilha_worn(p_party text[], p_gear jsonb)
returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct v.item), '{}')
    from jsonb_each(coalesce(p_gear, '{}'::jsonb)) e
   cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) as v(item)
   where e.key = 'leader' or e.key = any (p_party);
$$;

-- o tempo da trilha: o mesmo da pesca (a cidade da pessoa; sem cidade, o simulado)
create or replace function public.trilha_weather(p_uid uuid, p_test text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  w jsonb;
  v_city text;
begin
  select pl.city into v_city from popcorn_players pl where pl.user_id = p_uid;
  if p_test in ('rain', 'fog', 'night', 'clear') then
    return jsonb_build_object('rain', p_test = 'rain', 'fog', p_test = 'fog', 'night', p_test = 'night', 'city', v_city);
  end if;
  w := popcorn_weather_for(p_uid);
  return jsonb_build_object(
    'rain', coalesce(w ->> 'sky', '') in ('drizzle', 'storm'),
    'fog', coalesce(w ->> 'sky', '') = 'fog',
    'night', coalesce(w ->> 'period', '') = 'night',
    'city', v_city);
end;
$$;

-- a força do grupo numa batalha comum, com a conta aberta (para a tela mostrar)
create or replace function public.trilha_power_parts(p_uid uuid, sw public.popcorn_swamp)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_parts jsonb := '[]'::jsonb;
  v_worn text[] := trilha_worn(sw.party, sw.gear);
  r record;
begin
  for r in
    select c.id, c.power, ro.stars
      from popcorn_swamp_roster ro join popcorn_swamp_catalog c on c.id = ro.char_id
     where ro.user_id = p_uid and ro.char_id = any (sw.party)
     order by array_position(sw.party, ro.char_id)
  loop
    v_parts := v_parts || jsonb_build_object('why', 'char', 'id', r.id, 'n', r.power);
    if r.stars > 0 then
      v_parts := v_parts || jsonb_build_object('why', 'stars', 'id', r.id, 'n', r.stars);
    end if;
  end loop;
  for r in
    select c.id, c.power from popcorn_swamp_catalog c
     where c.kind = 'item' and c.power > 0 and c.id = any (v_worn)
       and exists (select 1 from popcorn_swamp_bag b where b.user_id = p_uid and b.item_id = c.id)
     order by c.power, c.id
  loop
    v_parts := v_parts || jsonb_build_object('why', 'item', 'id', r.id, 'n', r.power);
  end loop;
  if trilha_klass(sw.code) = 'warrior' then
    v_parts := v_parts || jsonb_build_object('why', 'klass', 'id', 'warrior', 'n', 2);
  end if;
  if trilha_gift(sw.code) = 'Z' then
    v_parts := v_parts || jsonb_build_object('why', 'gift', 'id', 'Z', 'n', 1);
  end if;
  if trilha_gift(sw.code) = 'R' and coalesce(array_length(sw.party, 1), 0) >= 2 then
    v_parts := v_parts || jsonb_build_object('why', 'gift', 'id', 'R', 'n', 1);
  end if;
  return v_parts;
end;
$$;

create or replace function public.trilha_sum(p_parts jsonb)
returns int language sql immutable as $$
  select coalesce(sum((e ->> 'n')::int), 0)::int from jsonb_array_elements(p_parts) e;
$$;

-- o estado inteiro, para a tela desenhar
create or replace function public.trilha_json(p_uid uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  sw popcorn_swamp := trilha_row(p_uid);
  pl popcorn_players := popcorn_player(p_uid);
  w jackpot_wallets;
  v_ready int := trilha_ready(sw.dice_from);
  v_leader int := trilha_leader_power(p_uid);
  v_weather jsonb := trilha_weather(p_uid, sw.test_weather);
  v_worn text[] := trilha_worn(sw.party, sw.gear);
  v_fork int := 0;
  v_bump int := 2 * least(sw.exp - 1, 4);
begin
  select * into w from jackpot_wallets where user_id = p_uid;
  if sw.pos = 5 and sw.paths ->> '1' is null then v_fork := 1;
  elsif sw.pos = 14 and sw.paths ->> '2' is null then v_fork := 2;
  elsif sw.pos = 23 and sw.paths ->> '3' is null then v_fork := 3;
  end if;
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'exp', sw.exp,
    'marks', sw.marks,
    'pos', sw.pos,
    'paths', jsonb_build_object('1', sw.paths -> '1', '2', sw.paths -> '2', '3', sw.paths -> '3'),
    'at_fork', v_fork,
    'dice', v_ready,
    'dice_cap', 3,
    'dice_period_s', 28800,
    'dice_next_at', case when v_ready >= 3 then null else sw.dice_from + (v_ready + 1) * interval '8 hours' end,
    'leader', jsonb_build_object(
      'kind', case when sw.code is null then 'larva' else 'moth' end,
      'code', sw.code,
      'klass', trilha_klass(sw.code),
      'gift', trilha_gift(sw.code),
      'power', case when sw.code is null then 2 else v_leader end),
    'party', to_jsonb(sw.party),
    'gear', sw.gear,
    'roster', coalesce((select jsonb_agg(jsonb_build_object('id', ro.char_id, 'stars', ro.stars) order by ro.met_at, ro.char_id)
                          from popcorn_swamp_roster ro where ro.user_id = p_uid), '[]'::jsonb),
    'bag', coalesce((select jsonb_agg(jsonb_build_object('id', b.item_id, 'n', b.n) order by b.item_id)
                       from popcorn_swamp_bag b where b.user_id = p_uid), '[]'::jsonb),
    'power', (case when sw.code is null then 2 else v_leader end) + trilha_sum(trilha_power_parts(p_uid, sw)),
    'effects', jsonb_build_object('cap3', coalesce((sw.effects ->> 'cap3')::boolean, false), 'lift', coalesce((sw.effects ->> 'lift')::boolean, false)),
    'day', jsonb_build_object(
      'scout', coalesce((sw.day_flags ->> 'scout')::boolean, false),
      'sage', coalesce((sw.day_flags ->> 'sage')::boolean, false),
      'worm', coalesce((sw.day_flags ->> 'worm')::boolean, false),
      'trap', coalesce((sw.day_flags ->> 'trap')::boolean, false),
      'first', coalesce((sw.day_flags ->> 'first')::boolean, false)),
    'weather', v_weather,
    'fog_hidden', (v_weather ->> 'fog')::boolean
                  and not ('lantern' = any (v_worn) or 'firefly' = any (sw.party) or trilha_gift(sw.code) = 'P'),
    'rope_used', sw.rope_used,
    'boss_tired', sw.boss_tired,
    'tiles', (select jsonb_agg(jsonb_build_object('n', t.n, 'path', nullif(t.path, ''), 'kind', t.kind, 'what', t.what) order by t.n, t.path)
                from popcorn_swamp_tiles t),
    'enemies', (select jsonb_object_agg(c.id, c.power + v_bump - case when c.id = 'boss' then sw.boss_tired else 0 end)
                  from popcorn_swamp_catalog c where c.kind = 'enemy'),
    'chips', jsonb_build_object('common', coalesce(w.tickets, 0), 'special', coalesce(w.special_tickets, 0), 'legend', coalesce(w.legend_tickets, 0)),
    'bait', pl.bait,
    'spare', coalesce((select sum(b.n - 1)::int from popcorn_swamp_bag b where b.user_id = p_uid), 0),
    'tester', public.is_director_user(p_uid)
  );
end;
$$;

-- um item na mochila (devolve se já havia um)
create or replace function public.trilha_give_item(p_uid uuid, p_item text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_dup boolean;
begin
  v_dup := exists (select 1 from popcorn_swamp_bag b where b.user_id = p_uid and b.item_id = p_item);
  insert into popcorn_swamp_bag (user_id, item_id, n) values (p_uid, p_item, 1)
  on conflict (user_id, item_id) do update set n = popcorn_swamp_bag.n + 1;
  return v_dup;
end;
$$;

-- o baú: minhoca 45% (1 por dia, com isca abaixo de 5; senão vira item), item 35%, ficha comum 20%
create or replace function public.trilha_chest(p_uid uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_roll double precision := random();
  v_rar double precision := random();
  v_worm boolean;
  v_bait int;
  v_item text;
  v_dup boolean;
begin
  if v_roll < 0.45 then
    select coalesce((s.day_flags ->> 'worm')::boolean, false) into v_worm from popcorn_swamp s where s.user_id = p_uid;
    select pl.bait into v_bait from popcorn_players pl where pl.user_id = p_uid;
    if not v_worm and coalesce(v_bait, 0) < 5 then
      update popcorn_players set bait = least(5, bait + 1), updated_at = now() where user_id = p_uid;
      update popcorn_swamp set day_flags = day_flags || '{"worm": true}'::jsonb where user_id = p_uid;
      return jsonb_build_object('k', 'worm');
    end if;
  end if;
  if v_roll < 0.80 then
    select c.id into v_item from popcorn_swamp_catalog c
     where c.kind = 'item' and c.launch
       and c.rarity = case when v_rar < 0.60 then 'common' when v_rar < 0.90 then 'rare' else 'epic' end
     order by random() limit 1;
    v_dup := trilha_give_item(p_uid, v_item);
    return jsonb_build_object('k', 'item', 'id', v_item, 'dup', v_dup);
  end if;
  perform popcorn_credit_chip(p_uid, 'common');
  return jsonb_build_object('k', 'chip', 'kind', 'common');
end;
$$;

-- a canoa e a prateleira da trilha na Banca da Cobra (abertas à Conta Diretor
-- enquanto is_open = false; "já tem" = o item está na mochila)
create or replace function public.trilha_shop_json(p_uid uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'kind', i.kind, 'price', i.price,
           'open', i.is_open or public.is_director_user(p_uid),
           'requires', i.requires, 'premium', i.premium_only,
           'owned', case when i.id = 'canoe' then trilha_has_canoe(p_uid)
                         when i.id = 'trail-die' then false
                         else exists (select 1 from popcorn_swamp_bag b where b.user_id = p_uid and b.item_id = replace(i.id, 'trail-', '')) end)
           order by i.sort), '[]'::jsonb)
    from popcorn_shop i
   where i.kind = 'trail' or i.id = 'canoe';
$$;

-- recuar: nunca para trás do último acampamento
create or replace function public.trilha_back(p_pos int, p_n int)
returns int language sql immutable as $$
  select greatest(case when p_pos > 20 then 20 when p_pos > 10 then 10 else 0 end, p_pos - p_n);
$$;

-- ── As chamadas do aplicativo ────────────────────────────────────────────
create or replace function public.trilha_state()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  return trilha_json(v_uid);
end;
$$;

create or replace function public.trilha_roll(p_mode text default 'roll', p_pick int default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  sw popcorn_swamp;
  v_klass text;
  v_gift text;
  v_worn text[];
  v_weather jsonb;
  v_rain boolean;
  v_night boolean;
  v_die int;
  v_steps int;
  v_bonus jsonb := '[]'::jsonb;
  v_from int;
  v_pos int;
  v_walked jsonb := '[]'::jsonb;
  v_path text;
  t popcorn_swamp_tiles;
  v_kind text;
  v_event jsonb;
  -- batalha
  v_enemy text;
  v_boss boolean;
  v_epower int;
  v_parts jsonb;
  v_ppower int;
  v_bdie int;
  v_won boolean;
  v_back int := 0;
  v_loot jsonb;
  v_amulet boolean := false;
  v_newcode text;
  -- armadilha
  v_dodge jsonb;
  v_lost boolean := false;
  v_effect text;
  -- encontro
  v_rar double precision;
  v_char text;
  v_rarity text;
  v_stars int;
  v_first boolean;
  v_prize text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  sw := trilha_row(v_uid);
  v_klass := trilha_klass(sw.code);
  v_gift := trilha_gift(sw.code);
  v_worn := trilha_worn(sw.party, sw.gear);
  -- só vale o item que está mesmo na mochila
  select coalesce(array_agg(x), '{}') into v_worn
    from unnest(v_worn) x where exists (select 1 from popcorn_swamp_bag b where b.user_id = v_uid and b.item_id = x);

  if (sw.pos = 5 and sw.paths ->> '1' is null) or (sw.pos = 14 and sw.paths ->> '2' is null) or (sw.pos = 23 and sw.paths ->> '3' is null) then
    return jsonb_build_object('ok', false, 'error', 'fork', 'state', trilha_json(v_uid));
  end if;
  if trilha_ready(sw.dice_from) < 1 then
    return jsonb_build_object('ok', false, 'error', 'no_dice', 'state', trilha_json(v_uid));
  end if;

  if p_mode = 'scout' then
    if v_klass is distinct from 'scout' then
      return jsonb_build_object('ok', false, 'error', 'not_yours');
    end if;
    if coalesce((sw.day_flags ->> 'scout')::boolean, false) then
      return jsonb_build_object('ok', false, 'error', 'used', 'state', trilha_json(v_uid));
    end if;
    if p_pick is null or p_pick not in (1, 2) then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    v_die := p_pick;
    update popcorn_swamp set day_flags = day_flags || '{"scout": true}'::jsonb where user_id = v_uid;
  elsif p_mode = 'sage' then
    if not ('turtle' = any (sw.party)) then
      return jsonb_build_object('ok', false, 'error', 'not_yours');
    end if;
    if coalesce((sw.day_flags ->> 'sage')::boolean, false) then
      return jsonb_build_object('ok', false, 'error', 'used', 'state', trilha_json(v_uid));
    end if;
    if p_pick is null or p_pick not between 1 and 6 then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    v_die := p_pick;
    update popcorn_swamp set day_flags = day_flags || '{"sage": true}'::jsonb where user_id = v_uid;
  elsif p_mode = 'roll' then
    v_die := 1 + floor(random() * 6)::int;
  else
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;

  perform trilha_take_die(v_uid);
  v_weather := trilha_weather(v_uid, sw.test_weather);
  v_rain := (v_weather ->> 'rain')::boolean;
  v_night := (v_weather ->> 'night')::boolean;

  -- quanto o dado anda
  v_steps := v_die;
  if coalesce((sw.effects ->> 'cap3')::boolean, false) then
    if v_steps > 3 then
      v_bonus := v_bonus || jsonb_build_object('why', 'cap3', 'n', 3 - v_steps);
      v_steps := 3;
    end if;
  end if;
  if coalesce((sw.effects ->> 'lift')::boolean, false) then
    v_steps := v_steps + 2;
    v_bonus := v_bonus || jsonb_build_object('why', 'lift', 'n', 2);
  end if;
  if v_gift = 'A' and not coalesce((sw.day_flags ->> 'first')::boolean, false) then
    v_steps := v_steps + 1;
    v_bonus := v_bonus || jsonb_build_object('why', 'gift', 'id', 'A', 'n', 1);
  end if;
  if sw.pos between 5 and 8 and sw.paths ->> '1' = 'a' and 'donkey' = any (sw.party) then
    v_steps := v_steps + 1;
    v_bonus := v_bonus || jsonb_build_object('why', 'char', 'id', 'donkey', 'n', 1);
  end if;
  if sw.pos between 5 and 8 and sw.paths ->> '1' = 'b' and v_rain then
    v_steps := v_steps + 2;
    v_bonus := v_bonus || jsonb_build_object('why', 'rain', 'n', 2);
    if 'oar' = any (v_worn) then
      v_steps := v_steps + 1;
      v_bonus := v_bonus || jsonb_build_object('why', 'item', 'id', 'oar', 'n', 1);
    end if;
  end if;
  update popcorn_swamp set effects = '{}'::jsonb, day_flags = day_flags || '{"first": true}'::jsonb where user_id = v_uid;

  -- anda casa a casa; para na bifurcação, no acampamento e no chefe
  v_from := sw.pos;
  v_pos := sw.pos;
  for i in 1 .. v_steps loop
    v_pos := v_pos + 1;
    v_walked := v_walked || to_jsonb(v_pos);
    exit when v_pos in (5, 10, 14, 20, 23, 30);
  end loop;
  update popcorn_swamp set pos = v_pos, updated_at = now() where user_id = v_uid;

  v_path := case when v_pos between 6 and 9 then sw.paths ->> '1'
                 when v_pos between 15 and 19 then sw.paths ->> '2'
                 when v_pos between 24 and 28 then sw.paths ->> '3'
                 else '' end;
  select * into t from popcorn_swamp_tiles where n = v_pos and path = coalesce(v_path, '');
  v_kind := t.kind;
  if v_kind = 'flood' then
    v_kind := case when v_rain then 'enemy' else 'trail' end;
  end if;

  if v_kind = 'fork' then
    v_event := jsonb_build_object('k', 'fork', 'region', case v_pos when 5 then 1 when 14 then 2 else 3 end);

  elsif v_kind = 'camp' then
    -- a Fogueira (dom F): cada acampamento dá 1 dado, se couber na canoa
    v_lost := false;
    if v_gift = 'F' then
      v_lost := trilha_add_die(v_uid);
    end if;
    v_event := jsonb_build_object('k', 'camp', 'die', v_lost);

  elsif v_kind = 'chest' then
    v_event := jsonb_build_object('k', 'chest', 'loot', trilha_chest(v_uid));

  elsif v_kind = 'meet' then
    v_rar := random();
    v_rarity := case when v_rar < 0.60 then 'common' when v_rar < 0.88 then 'rare' when v_rar < 0.98 then 'epic' else 'legendary' end;
    select c.id into v_char from popcorn_swamp_catalog c
     where c.kind = 'char' and c.launch and c.rarity = v_rarity order by random() limit 1;
    select ro.stars into v_stars from popcorn_swamp_roster ro where ro.user_id = v_uid and ro.char_id = v_char;
    v_first := not found;
    v_prize := null;
    if v_first then
      insert into popcorn_swamp_roster (user_id, char_id) values (v_uid, v_char);
      v_stars := 0;
      v_prize := case when v_rarity = 'legendary' then 'special' else 'common' end;
    elsif v_stars < 2 then
      v_stars := v_stars + 1;
      update popcorn_swamp_roster set stars = v_stars where user_id = v_uid and char_id = v_char;
    else
      -- já com 2 estrelas: uma ficha comum de consolo
      v_prize := 'common';
    end if;
    if v_prize is not null then
      perform popcorn_credit_chip(v_uid, v_prize);
    end if;
    v_event := jsonb_build_object('k', 'meet', 'id', v_char, 'rarity', v_rarity, 'first', v_first, 'stars', v_stars, 'prize', v_prize);

  elsif v_kind in ('enemy', 'boss') then
    v_enemy := t.what;
    v_boss := v_kind = 'boss';
    select c.power + 2 * least(sw.exp - 1, 4) - case when v_boss then sw.boss_tired else 0 end
      into v_epower from popcorn_swamp_catalog c where c.id = v_enemy;
    v_parts := trilha_power_parts(v_uid, sw);
    if v_gift = 'X' and (v_enemy = 'shadows' or (v_pos between 24 and 28 and sw.paths ->> '3' = 'b')) then
      v_parts := v_parts || jsonb_build_object('why', 'gift', 'id', 'X', 'n', 2);
    end if;
    if 'gator' = any (sw.party) and v_pos between 6 and 9 and sw.paths ->> '1' = 'b' then
      v_parts := v_parts || jsonb_build_object('why', 'char', 'id', 'gator', 'n', 1);
    end if;
    if 'moonblade' = any (sw.party) and v_night then
      v_parts := v_parts || jsonb_build_object('why', 'night', 'id', 'moonblade', 'n', 2);
    end if;
    v_ppower := (case when sw.code is null then 2 else trilha_leader_power(v_uid) end) + trilha_sum(v_parts);
    v_bdie := 1 + floor(random() * 6)::int;
    if v_gift = 'M' then
      v_bdie := greatest(2, v_bdie);
    end if;
    v_won := v_ppower + v_bdie >= v_epower;
    v_prize := null;
    if v_won and not v_boss then
      v_loot := trilha_chest(v_uid);
    elsif v_won and v_boss then
      -- o chefe caiu: a ficha especial, a marca e a expedição seguinte
      perform popcorn_credit_chip(v_uid, 'special');
      v_prize := 'special';
      if sw.exp = 2 and not exists (select 1 from popcorn_swamp_bag b where b.user_id = v_uid and b.item_id = 'amulet') then
        perform trilha_give_item(v_uid, 'amulet');
        v_amulet := true;
      end if;
      v_newcode := trilha_code_of(v_uid);
      update popcorn_swamp
         set exp = exp + 1, marks = marks + 1, pos = 0, paths = '{}'::jsonb, effects = '{}'::jsonb,
             rope_used = false, boss_tired = 0, code = v_newcode, updated_at = now()
       where user_id = v_uid;
      -- a muda: a Persona mudou no caminho, e as asas novas trazem 1 dado
      if v_newcode is distinct from sw.code then
        perform trilha_add_die(v_uid);
      end if;
    elsif v_boss then
      v_back := v_pos - 27;
      update popcorn_swamp set pos = 27, boss_tired = boss_tired + 1 where user_id = v_uid;
    else
      v_back := v_pos - trilha_back(v_pos, case when v_klass = 'healer' then 1 else 3 end);
      update popcorn_swamp set pos = v_pos - v_back where user_id = v_uid;
    end if;
    if not v_won and v_gift = 'C' then
      update popcorn_swamp set effects = effects || '{"lift": true}'::jsonb where user_id = v_uid;
    end if;
    v_event := jsonb_build_object(
      'k', 'battle', 'enemy', v_enemy, 'boss', v_boss, 'enemy_power', v_epower, 'party_power', v_ppower,
      'die', v_bdie, 'bonus', v_parts, 'won', v_won, 'loot', v_loot, 'prize', v_prize, 'amulet', v_amulet,
      'back', v_back, 'new_exp', case when v_won and v_boss then sw.exp + 1 end);

  elsif v_kind = 'trap' then
    v_effect := case t.what when 'sorrow' then 'lose_die' when 'lights' then 'cap3' else 'back' end;
    -- quem livra o grupo: primeiro o que é da própria armadilha, depois o amuleto, o dom e a corda
    if t.what = 'mud' and 'boots' = any (v_worn) then
      v_dodge := jsonb_build_object('why', 'item', 'id', 'boots');
    elsif t.what = 'mud' and 'ogre' = any (sw.party) then
      v_dodge := jsonb_build_object('why', 'char', 'id', 'ogre');
    elsif t.what = 'stench' and 'goblin' = any (sw.party) then
      v_dodge := jsonb_build_object('why', 'char', 'id', 'goblin');
    elsif t.what = 'lights' and 'lantern' = any (v_worn) then
      v_dodge := jsonb_build_object('why', 'item', 'id', 'lantern');
    elsif 'amulet' = any (v_worn) then
      v_dodge := jsonb_build_object('why', 'item', 'id', 'amulet');
    elsif v_gift = 'L' and not coalesce((sw.day_flags ->> 'trap')::boolean, false) then
      v_dodge := jsonb_build_object('why', 'gift', 'id', 'L');
      update popcorn_swamp set day_flags = day_flags || '{"trap": true}'::jsonb where user_id = v_uid;
    elsif 'rope' = any (v_worn) and not sw.rope_used then
      v_dodge := jsonb_build_object('why', 'item', 'id', 'rope');
      update popcorn_swamp set rope_used = true where user_id = v_uid;
    end if;
    if v_dodge is null then
      if v_effect = 'back' then
        select c.power into v_back from popcorn_swamp_catalog c where c.id = t.what;
        if v_klass = 'healer' then
          v_back := greatest(1, v_back / 2);
        end if;
        v_back := v_pos - trilha_back(v_pos, v_back);
        update popcorn_swamp set pos = v_pos - v_back where user_id = v_uid;
      elsif v_effect = 'lose_die' then
        v_lost := trilha_take_die(v_uid);
      else
        update popcorn_swamp set effects = effects || '{"cap3": true}'::jsonb where user_id = v_uid;
      end if;
    end if;
    v_event := jsonb_build_object('k', 'trap', 'id', t.what, 'dodged', v_dodge, 'effect', v_effect, 'back', v_back, 'lost', v_lost);

  else
    v_event := jsonb_build_object('k', 'trail');
  end if;

  return jsonb_build_object('ok', true, 'die', v_die, 'bonus', v_bonus, 'walked', v_walked, 'from', v_from,
                            'landed', v_pos, 'event', v_event, 'state', trilha_json(v_uid));
end;
$$;

create or replace function public.trilha_fork(p_path text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  sw popcorn_swamp;
  v_region text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  if p_path is null or p_path not in ('a', 'b') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  sw := trilha_row(v_uid);
  v_region := case sw.pos when 5 then '1' when 14 then '2' when 23 then '3' end;
  if v_region is null or sw.paths ->> v_region is not null then
    return jsonb_build_object('ok', false, 'error', 'bad', 'state', trilha_json(v_uid));
  end if;
  update popcorn_swamp set paths = paths || jsonb_build_object(v_region, p_path), updated_at = now() where user_id = v_uid;
  return jsonb_build_object('ok', true, 'state', trilha_json(v_uid));
end;
$$;

-- o grupo inteiro de uma vez: até 2 companheiros do álbum; 1 item por membro
-- (o Carregador leva 2); cada item da mochila num membro só
create or replace function public.trilha_party(p_members text[], p_gear jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_members text[] := coalesce(p_members, '{}');
  v_gear jsonb := '{}'::jsonb;
  v_seen text[] := '{}';
  v_items text[];
  v_item text;
  m text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  perform trilha_row(v_uid);
  if coalesce(array_length(v_members, 1), 0) > 2
     or (select count(distinct x) from unnest(v_members) x) <> coalesce(array_length(v_members, 1), 0) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if exists (select 1 from unnest(v_members) x
              where not exists (select 1 from popcorn_swamp_roster ro where ro.user_id = v_uid and ro.char_id = x)) then
    return jsonb_build_object('ok', false, 'error', 'not_yours');
  end if;
  if p_gear is not null and jsonb_typeof(p_gear) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  foreach m in array array['leader'] || v_members loop
    if p_gear ? m then
      if jsonb_typeof(p_gear -> m) <> 'array' then
        return jsonb_build_object('ok', false, 'error', 'bad');
      end if;
      select coalesce(array_agg(x), '{}') into v_items from jsonb_array_elements_text(p_gear -> m) x;
      if coalesce(array_length(v_items, 1), 0) > (case when m = 'porter' then 2 else 1 end) then
        return jsonb_build_object('ok', false, 'error', 'bad');
      end if;
      foreach v_item in array v_items loop
        if v_item = any (v_seen) then
          return jsonb_build_object('ok', false, 'error', 'bad');
        end if;
        if not exists (select 1 from popcorn_swamp_bag b where b.user_id = v_uid and b.item_id = v_item) then
          return jsonb_build_object('ok', false, 'error', 'not_yours');
        end if;
        v_seen := v_seen || v_item;
      end loop;
      if coalesce(array_length(v_items, 1), 0) > 0 then
        v_gear := v_gear || jsonb_build_object(m, to_jsonb(v_items));
      end if;
    end if;
  end loop;
  update popcorn_swamp set party = v_members, gear = v_gear, updated_at = now() where user_id = v_uid;
  return jsonb_build_object('ok', true, 'state', trilha_json(v_uid));
end;
$$;

-- a Cobra paga 1 ficha comum a cada 3 itens repetidos
create or replace function public.trilha_sell()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_spare int;
  v_chips int;
  v_left int;
  v_cut int;
  r record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  select coalesce(sum(b.n - 1), 0)::int into v_spare from popcorn_swamp_bag b where b.user_id = v_uid;
  v_chips := v_spare / 3;
  if v_chips < 1 then
    return jsonb_build_object('ok', false, 'error', 'few', 'state', trilha_json(v_uid));
  end if;
  v_left := v_chips * 3;
  for r in select b.item_id, b.n from popcorn_swamp_bag b where b.user_id = v_uid and b.n > 1 order by b.n desc, b.item_id loop
    exit when v_left <= 0;
    v_cut := least(v_left, r.n - 1);
    update popcorn_swamp_bag set n = n - v_cut where user_id = v_uid and item_id = r.item_id;
    v_left := v_left - v_cut;
  end loop;
  for i in 1 .. v_chips loop
    perform popcorn_credit_chip(v_uid, 'common');
  end loop;
  return jsonb_build_object('ok', true, 'chips', v_chips, 'state', trilha_json(v_uid));
end;
$$;

-- o painel de teste: só a Conta Diretor
create or replace function public.trilha_test(p_what text, p_n int default null, p_id text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_director_user(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not trilha_has_canoe(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'no_canoe');
  end if;
  perform trilha_row(v_uid);
  if p_what = 'dice' then
    update popcorn_swamp set dice_from = now() - least(3, greatest(0, coalesce(p_n, 3))) * interval '8 hours' where user_id = v_uid;
  elsif p_what = 'pos' then
    update popcorn_swamp set pos = least(29, greatest(0, coalesce(p_n, 0))) where user_id = v_uid;
  elsif p_what = 'char' then
    if not exists (select 1 from popcorn_swamp_catalog c where c.id = p_id and c.kind = 'char') then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    insert into popcorn_swamp_roster (user_id, char_id) values (v_uid, p_id)
    on conflict (user_id, char_id) do update set stars = least(2, popcorn_swamp_roster.stars + 1);
  elsif p_what = 'item' then
    if not exists (select 1 from popcorn_swamp_catalog c where c.id = p_id and c.kind = 'item') then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    perform trilha_give_item(v_uid, p_id);
  elsif p_what = 'weather' then
    update popcorn_swamp set test_weather = case when p_id in ('rain', 'fog', 'night', 'clear') then p_id end where user_id = v_uid;
  elsif p_what = 'reset' then
    -- recomeça a própria trilha de teste (só a da Conta Diretor)
    delete from popcorn_swamp_roster where user_id = v_uid;
    delete from popcorn_swamp_bag where user_id = v_uid;
    update popcorn_swamp
       set code = trilha_code_of(v_uid), dice_from = now() - interval '24 hours', pos = 0, exp = 1, marks = 0,
           paths = '{}'::jsonb, effects = '{}'::jsonb, party = '{}', gear = '{}'::jsonb, day_flags = '{}'::jsonb,
           rope_used = false, boss_tired = 0, test_weather = null
     where user_id = v_uid;
  else
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  return trilha_json(v_uid);
end;
$$;

-- ── As funções da Pipoqueira que passam a conhecer a trilha ──────────────
-- Remendadas a partir do que está no banco (com conferência), para não
-- desfazer o que outras mudanças puseram nelas.
do $patch$
declare
  v_def text;
  v_new text;
begin
  -- popcorn_buy: a Conta Diretor compra o que ainda está fechado; a prateleira da trilha
  v_def := pg_get_functiondef('public.popcorn_buy(text)'::regprocedure);
  v_new := replace(v_def,
    $a$  if not it.is_open then
    return jsonb_build_object('ok', false, 'error', 'out_of_order');
  end if;$a$,
    $b$  -- 12/12/2026: a canoa e a prateleira da trilha estreiam só para a Conta Diretor
  if not it.is_open and not public.is_director_user(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'out_of_order');
  end if;$b$);
  assert v_new <> v_def, 'popcorn_buy: trecho is_open não encontrado';
  v_def := v_new;
  v_new := replace(v_def,
    $a$  if pl.popcorn < it.price then
    return jsonb_build_object('ok', false, 'error', 'poor', 'missing', it.price - pl.popcorn);
  end if;$a$,
    $b$  if pl.popcorn < it.price then
    return jsonb_build_object('ok', false, 'error', 'poor', 'missing', it.price - pl.popcorn);
  end if;
  -- 12/12/2026: o dado avulso não cabe numa canoa cheia
  if it.id = 'trail-die' then
    perform trilha_row(v_uid);
    if trilha_dice_of(v_uid) >= 3 then
      return jsonb_build_object('ok', false, 'error', 'full', 'state', popcorn_state(v_uid));
    end if;
  end if;$b$);
  assert v_new <> v_def, 'popcorn_buy: trecho poor não encontrado';
  v_def := v_new;
  v_new := replace(v_def,
    $a$    perform popcorn_credit_chip(v_uid, 'common');
  else
    insert into popcorn_owned (user_id, item_id) values (v_uid, it.id);
  end if;$a$,
    $b$    perform popcorn_credit_chip(v_uid, 'common');
  elsif it.kind = 'trail' then
    -- 12/12/2026 (Bruno: "a economia do jogo, bem como itens, devem estar
    -- atrelados diretamente a banca da cobra"): o dado vai para a canoa e o
    -- item, para a mochila da trilha
    perform trilha_row(v_uid);
    if it.id = 'trail-die' then
      perform trilha_add_die(v_uid);
    else
      perform trilha_give_item(v_uid, replace(it.id, 'trail-', ''));
    end if;
  else
    insert into popcorn_owned (user_id, item_id) values (v_uid, it.id);
  end if;$b$);
  assert v_new <> v_def, 'popcorn_buy: trecho chip não encontrado';
  execute v_new;

  -- popcorn_state: a canoa e a prateleira da trilha vão numa lista à parte
  -- (trail_shop). O site e o APK antigos desenham tudo o que vem em `shop`, e
  -- mostrariam itens que não conhecem, sem nome e sem desenho.
  v_def := pg_get_functiondef('public.popcorn_state(uuid)'::regprocedure);
  v_new := replace(v_def,
    $a$from popcorn_shop i),$a$,
    $b$from popcorn_shop i where i.kind <> 'trail' and i.id <> 'canoe'),
    'trail_shop', trilha_shop_json(p_uid),$b$);
  assert v_new <> v_def, 'popcorn_state: trecho shop não encontrado';
  execute v_new;

  -- popcorn_world_json: o estúdio sabe da canoa e dos dados prontos
  v_def := pg_get_functiondef('public.popcorn_world_json(uuid)'::regprocedure);
  v_new := replace(v_def,
    $a$    'ready', coalesce($a$,
    $b$    'canoe', trilha_has_canoe(p_uid),
    'dice', trilha_dice_of(p_uid),
    'ready', coalesce($b$);
  assert v_new <> v_def, 'popcorn_world_json: trecho ready não encontrado';
  execute v_new;
end
$patch$;

-- ── Quem pode chamar o quê ───────────────────────────────────────────────
revoke all on function public.trilha_has_canoe(uuid), public.trilha_ready(timestamptz), public.trilha_dice_of(uuid),
  public.trilha_code_of(uuid), public.trilha_klass(text), public.trilha_gift(text), public.trilha_leader_power(uuid),
  public.trilha_row(uuid), public.trilha_add_die(uuid), public.trilha_take_die(uuid), public.trilha_worn(text[], jsonb),
  public.trilha_weather(uuid, text), public.trilha_power_parts(uuid, public.popcorn_swamp), public.trilha_sum(jsonb),
  public.trilha_json(uuid), public.trilha_shop_json(uuid), public.trilha_give_item(uuid, text), public.trilha_chest(uuid), public.trilha_back(int, int)
  from public, anon, authenticated;

revoke all on function public.trilha_state(), public.trilha_roll(text, int), public.trilha_fork(text),
  public.trilha_party(text[], jsonb), public.trilha_sell(), public.trilha_test(text, int, text)
  from public, anon;
grant execute on function public.trilha_state(), public.trilha_roll(text, int), public.trilha_fork(text),
  public.trilha_party(text[], jsonb), public.trilha_sell(), public.trilha_test(text, int, text)
  to authenticated;
