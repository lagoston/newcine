-- Dois kits novos da Cobra, com banner vivo (03/12/2026).
--
-- Pedido do Bruno (01h57): "adicione mais kits da cobra, um do filme procurando
-- nemo, onde a borda do avatar deve ser de vidro, e o banner um aquário com
-- estética habbo, onde o usuário terá um ambiente 'vivo' por meio da
-- aleatoriedade [...] o Nemo pode ter uma vida de 7 a 30 dias, e quando morre
-- fica boiando, o primeiro usuário que clicar nele recebe uma ficha comum. Ele
-- demora 3 dias para aparecer de novo. A dori por sua vez pode viver de 30 a 90
-- dias, quando morre também fica boiando e o primeiro usuário que clicar nela,
-- seja o dono do perfil ou um visitante recebe uma ficha especial, ela demora 7
-- dias para voltar. O segundo deve ser do shrek [...] algum mecanismo que tenha
-- a ver com a história do shrek ou algum personagem específico, que em alguma
-- ação dada uma situação específica, se houver interação de algum usuário de
-- alguma maneira, ele dropará uma ficha lendária, a ação precisa ser rara e só
-- deve poder ocorrer no período aproximado de ciclo de um ano."
--
-- Nada desenha personagem (a regra dos kits desde 11/11): o aquário tem um
-- peixe-palhaço e um cirurgião-azul de verdade, e o segundo kit é um pântano de
-- conto de fadas original, com o segredo do Príncipe Sapo (conto dos Grimm).
--
--   • Kit Aquário (aquarium): moldura de vidro + o aquário vivo. No banco, cada
--     dono tem as vidas dos dois peixes (kit_aquarium_lives). O peixe-palhaço
--     ('clown') vive de 7 a 30 dias; morto, boia até alguém tocar: quem toca
--     primeiro (o dono ou um visitante) ganha 1 ficha comum, e um novo chega 3
--     dias depois. O cirurgião-azul ('tang') vive de 30 a 90 dias, dá 1 ficha
--     especial e volta em 7 dias.
--   • Kit Pântano Encantado (enchanted-swamp): moldura de madeira com musgo +
--     o pântano. Uma vez por ciclo de ~1 ano (kit_swamp_cycles), numa lua cheia
--     sorteada, um dos sapos aparece com uma coroa dourada nas três noites em
--     volta dela (18h às 6h de Brasília). Quem tocar nele primeiro (o beijo do
--     conto) ganha 1 ficha lendária. Nada anuncia: na semana antes, um brilho
--     dourado aparece no fundo do lago; a lua do banner é a lua de verdade.
--
-- Tudo vale só com o banner do kit em uso no perfil do dono. Bots não ganham.
-- Os kits entram desligados (is_active = false) e são ligados depois que o
-- site novo estiver no ar, para ninguém ganhar um kit que a tela ainda não
-- desenha. Só acréscimos: o APK antigo não chama nada disso.

-- ---------------------------------------------------------------------------
-- Os kits
-- ---------------------------------------------------------------------------
insert into public.cobra_kits (id, name_pt, name_en, frame_id, banner_id, sort, is_active) values
  ('aquarium', 'Aquário', 'Aquarium', 'aquarium', 'aquarium', 6, false),
  ('enchanted-swamp', 'Pântano Encantado', 'Enchanted Swamp', 'swamp', 'swamp', 7, false)
on conflict (id) do nothing;

insert into public.cosmetic_requirements (category, cosmetic_id, is_premium, required_tag) values
  ('frame', 'aquarium', false, 'cobra-kit'),
  ('banner', 'aquarium', false, 'cobra-kit'),
  ('frame', 'swamp', false, 'cobra-kit'),
  ('banner', 'swamp', false, 'cobra-kit')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- O aquário
-- ---------------------------------------------------------------------------
create table if not exists public.kit_aquarium_lives (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  species text not null check (species in ('clown', 'tang')),
  gen integer not null,
  born_at timestamptz not null,
  dies_at timestamptz not null,
  collected_at timestamptz,
  collected_by uuid references auth.users (id) on delete set null,
  back_at timestamptz,
  unique (owner_id, species, gen)
);

alter table public.kit_aquarium_lives enable row level security;

comment on table public.kit_aquarium_lives is
  'Kit Aquário (03/12/2026): cada vida de cada peixe de cada dono. Morto (dies_at <= agora) e sem collected_at = boiando; quem toca primeiro ganha a ficha e o próximo chega em back_at.';

-- As regras de cada peixe: quanto vive, quando volta e o que deixa.
create or replace function public.kit_aquarium_rules(p_species text, out life_min interval, out life_max interval, out back_after interval, out prize text)
language sql
immutable
as $$
  select case p_species when 'clown' then interval '7 days' else interval '30 days' end,
         case p_species when 'clown' then interval '30 days' else interval '90 days' end,
         case p_species when 'clown' then interval '3 days' else interval '7 days' end,
         case p_species when 'clown' then 'chip' else 'special' end;
$$;

-- O aquário está "ligado": o dono tem o kit e está com o banner no perfil.
create or replace function public.kit_aquarium_on(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.banner = 'aquarium' and is_cosmetic_unlocked(p.id, 'banner', 'aquarium')
                     from profiles p where p.id = p_owner), false);
$$;

-- Põe o aquário em dia (preguiçoso: só quando alguém olha). Primeira vez: os
-- dois peixes chegam agora. Peixe pescado cuja volta já passou: nasce um novo
-- na hora da volta (se ninguém olhou por muito tempo, ele pode já ter vivido e
-- morrido, e está boiando). Roda com os direitos de quem chama: só as funções
-- do site (security definer) conseguem gravar.
create or replace function public.kit_aquarium_tick(p_owner uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_sp text;
  v_last public.kit_aquarium_lives;
  v_rule record;
  v_born timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('kit_aquarium:' || p_owner::text));
  foreach v_sp in array array['clown', 'tang'] loop
    select * into v_rule from kit_aquarium_rules(v_sp);
    v_born := null;
    select * into v_last from kit_aquarium_lives
     where owner_id = p_owner and species = v_sp
     order by gen desc limit 1;
    if not found then
      v_born := now();
    elsif v_last.collected_at is not null and v_last.back_at <= now() then
      v_born := v_last.back_at;
    end if;
    if v_born is not null then
      insert into kit_aquarium_lives (owner_id, species, gen, born_at, dies_at)
      values (p_owner, v_sp, coalesce(v_last.gen, 0) + 1, v_born,
              v_born + v_rule.life_min + random() * (v_rule.life_max - v_rule.life_min))
      on conflict (owner_id, species, gen) do nothing;
    end if;
  end loop;
end;
$$;

-- O que a tela precisa saber: cada peixe vivo, boiando ou fora. A hora da
-- morte nunca sai daqui (só "frágil" no último dia, a dica para quem repara).
create or replace function public.get_kit_aquarium(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_owner is null or not kit_aquarium_on(p_owner) then
    return jsonb_build_object('ok', false, 'reason', 'off');
  end if;
  perform kit_aquarium_tick(p_owner);
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'can_collect', v_uid is not null and jackpot_enabled(v_uid)
                   and not exists (select 1 from bot_accounts b where b.user_id = v_uid),
    'fish', coalesce((
      select jsonb_agg(jsonb_build_object(
               'species', l.species,
               'gen', l.gen,
               'status', case when l.collected_at is not null then 'away'
                              when l.dies_at <= now() then 'dead'
                              else 'alive' end,
               'age_h', round((extract(epoch from (least(now(), l.dies_at) - l.born_at)) / 3600)::numeric, 1),
               'frail', l.collected_at is null and l.dies_at > now() and l.dies_at - now() < interval '24 hours',
               'by', case when l.collected_at is not null
                          then (select p.username from profiles p where p.id = l.collected_by) end
             ) order by l.species)
        from (select distinct on (species) *
                from kit_aquarium_lives
               where owner_id = p_owner
               order by species, gen desc) l), '[]'::jsonb)
  );
end;
$$;

-- Tocar no peixe que boia. Quem chega primeiro leva; o próximo chega depois.
create or replace function public.kit_aquarium_collect(p_owner uuid, p_species text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_life public.kit_aquarium_lives;
  v_rule record;
  w public.jackpot_wallets;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not jackpot_enabled(v_uid) or exists (select 1 from bot_accounts b where b.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if p_species is null or p_species not in ('clown', 'tang') then
    return jsonb_build_object('ok', false, 'error', 'bad_species');
  end if;
  if p_owner is null or not kit_aquarium_on(p_owner) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;

  perform kit_aquarium_tick(p_owner);
  select * into v_life from kit_aquarium_lives
   where owner_id = p_owner and species = p_species
   order by gen desc limit 1
   for update;
  if not found or v_life.collected_at is not null then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  if v_life.dies_at > now() then
    return jsonb_build_object('ok', false, 'error', 'alive');
  end if;

  select * into v_rule from kit_aquarium_rules(p_species);
  update kit_aquarium_lives
     set collected_at = now(), collected_by = v_uid, back_at = now() + v_rule.back_after
   where id = v_life.id;

  w := jackpot_wallet_row(v_uid);
  if v_rule.prize = 'chip' then
    update jackpot_wallets set tickets = tickets + 1, updated_at = now() where user_id = v_uid returning * into w;
  else
    update jackpot_wallets set special_tickets = special_tickets + 1, updated_at = now() where user_id = v_uid returning * into w;
  end if;

  return jsonb_build_object('ok', true, 'prize', v_rule.prize, 'gen', v_life.gen,
                            'tickets', w.tickets, 'special_tickets', w.special_tickets);
end;
$$;

-- ---------------------------------------------------------------------------
-- O pântano
-- ---------------------------------------------------------------------------
create table if not exists public.kit_swamp_cycles (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  cycle integer not null,
  full_moon timestamptz not null,
  glint_at timestamptz not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  kissed_at timestamptz,
  kissed_by uuid references auth.users (id) on delete set null,
  unique (owner_id, cycle)
);

alter table public.kit_swamp_cycles enable row level security;

comment on table public.kit_swamp_cycles is
  'Kit Pântano Encantado (03/12/2026): a noite do sapo coroado de cada ciclo (~1 ano) de cada dono. As três noites em volta de uma lua cheia sorteada; o brilho no lago começa 7 dias antes.';

-- As luas cheias entre duas datas: a lua média (2000-01-21 04:40 UTC + n meses
-- sinódicos de 29,530588853 dias). Erra até ~14 h da lua de verdade, que cabe
-- com folga nas três noites. A tela desenha a mesma lua.
create or replace function public.kit_full_moons(p_from timestamptz, p_to timestamptz)
returns setof timestamptz
language sql
immutable
as $$
  select timestamptz '2000-01-21 04:40:00+00' + make_interval(secs => n * 29.530588853 * 86400)
    from generate_series(
           ceil(extract(epoch from (p_from - timestamptz '2000-01-21 04:40:00+00')) / (29.530588853 * 86400))::int,
           floor(extract(epoch from (p_to - timestamptz '2000-01-21 04:40:00+00')) / (29.530588853 * 86400))::int) n;
$$;

create or replace function public.kit_swamp_on(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.banner = 'swamp' and is_cosmetic_unlocked(p.id, 'banner', 'swamp')
                     from profiles p where p.id = p_owner), false);
$$;

-- Marca a noite de um ciclo: uma lua cheia sorteada entre p_from e p_to. A
-- "noite da lua cheia" é a que contém o instante dela (de manhã, a da véspera);
-- a janela vai das 18h da véspera dessa noite às 6h do dia seguinte à noite
-- seguinte (três noites), no horário de Brasília.
create or replace function public.kit_swamp_schedule(p_owner uuid, p_cycle integer, p_from timestamptz, p_to timestamptz)
returns public.kit_swamp_cycles
language plpgsql
set search_path = public
as $$
declare
  v_full timestamptz;
  v_local timestamp;
  v_night date;
  v_start timestamptz;
  v_row public.kit_swamp_cycles;
begin
  select m into v_full from kit_full_moons(p_from, p_to) m order by random() limit 1;
  if v_full is null then
    v_full := (select m from kit_full_moons(p_from, p_from + interval '60 days') m limit 1);
  end if;
  v_local := v_full at time zone 'America/Sao_Paulo';
  v_night := case when extract(hour from v_local) < 12 then v_local::date - 1 else v_local::date end;
  v_start := ((v_night - 1) + time '18:00') at time zone 'America/Sao_Paulo';
  insert into kit_swamp_cycles (owner_id, cycle, full_moon, glint_at, window_start, window_end)
  values (p_owner, p_cycle, v_full, v_start - interval '7 days', v_start,
          ((v_night + 2) + time '06:00') at time zone 'America/Sao_Paulo')
  on conflict (owner_id, cycle) do nothing
  returning * into v_row;
  if v_row.id is null then
    select * into v_row from kit_swamp_cycles where owner_id = p_owner and cycle = p_cycle;
  end if;
  return v_row;
end;
$$;

-- Põe o pântano em dia: o primeiro ciclo cai numa lua cheia entre 20 dias e 1
-- ano depois de o dono pôr o banner; cada ciclo seguinte, numa lua cheia entre
-- 320 e 410 dias depois do fim do anterior (beijado ou não).
create or replace function public.kit_swamp_tick(p_owner uuid)
returns public.kit_swamp_cycles
language plpgsql
set search_path = public
as $$
declare
  c public.kit_swamp_cycles;
begin
  perform pg_advisory_xact_lock(hashtext('kit_swamp:' || p_owner::text));
  select * into c from kit_swamp_cycles where owner_id = p_owner order by cycle desc limit 1;
  if not found then
    c := kit_swamp_schedule(p_owner, 1, now() + interval '20 days', now() + interval '365 days');
  end if;
  while c.window_end <= now() loop
    c := kit_swamp_schedule(p_owner, c.cycle + 1, c.window_end + interval '320 days', c.window_end + interval '410 days');
  end loop;
  return c;
end;
$$;

create or replace function public.kit_swamp_night()
returns boolean
language sql
stable
as $$
  select extract(hour from now() at time zone 'America/Sao_Paulo') >= 18
      or extract(hour from now() at time zone 'America/Sao_Paulo') < 6;
$$;

-- O que a tela precisa saber. A data da noite nunca sai daqui.
create or replace function public.get_kit_swamp(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  c public.kit_swamp_cycles;
  v_open boolean;
begin
  if p_owner is null or not kit_swamp_on(p_owner) then
    return jsonb_build_object('ok', false, 'reason', 'off');
  end if;
  c := kit_swamp_tick(p_owner);
  v_open := c.kissed_at is null and now() >= c.window_start and now() < c.window_end;
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'night', kit_swamp_night(),
    'prince', v_open and kit_swamp_night(),
    'glint', c.kissed_at is null and now() >= c.glint_at and now() < c.window_end and not (v_open and kit_swamp_night()),
    'kissed', c.kissed_at is not null and now() < c.window_end,
    'can_kiss', v_uid is not null and jackpot_enabled(v_uid)
                and not exists (select 1 from bot_accounts b where b.user_id = v_uid)
  );
end;
$$;

-- O beijo no sapo coroado: a coroa vira uma ficha lendária para quem chegou
-- primeiro. Uma vez por ciclo.
create or replace function public.kit_swamp_kiss(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  c public.kit_swamp_cycles;
  w public.jackpot_wallets;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not jackpot_enabled(v_uid) or exists (select 1 from bot_accounts b where b.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if p_owner is null or not kit_swamp_on(p_owner) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;

  c := kit_swamp_tick(p_owner);
  select * into c from kit_swamp_cycles where id = c.id for update;
  if c.kissed_at is not null then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  if not (now() >= c.window_start and now() < c.window_end and kit_swamp_night()) then
    return jsonb_build_object('ok', false, 'error', 'not_now');
  end if;

  update kit_swamp_cycles set kissed_at = now(), kissed_by = v_uid where id = c.id;
  w := jackpot_wallet_row(v_uid);
  update jackpot_wallets set legend_tickets = legend_tickets + 1, updated_at = now()
   where user_id = v_uid returning * into w;

  return jsonb_build_object('ok', true, 'prize', 'legend', 'legend_tickets', w.legend_tickets);
end;
$$;

comment on function public.get_kit_aquarium(uuid) is
  'Kit Aquário (03/12/2026): os dois peixes do dono (vivo, boiando ou fora), sem a hora da morte.';
comment on function public.kit_aquarium_collect(uuid, text) is
  'Kit Aquário (03/12/2026): pescar o peixe que boia (clown = 1 ficha comum, tang = 1 especial). Erros: not_authenticated, closed, bad_species, off, taken, alive.';
comment on function public.get_kit_swamp(uuid) is
  'Kit Pântano Encantado (03/12/2026): noite, sapo coroado, brilho no lago e a flor depois do beijo.';
comment on function public.kit_swamp_kiss(uuid) is
  'Kit Pântano Encantado (03/12/2026): o beijo no sapo coroado (1 ficha lendária, uma vez por ciclo). Erros: not_authenticated, closed, off, taken, not_now.';

grant execute on function public.get_kit_aquarium(uuid) to authenticated;
grant execute on function public.kit_aquarium_collect(uuid, text) to authenticated;
grant execute on function public.get_kit_swamp(uuid) to authenticated;
grant execute on function public.kit_swamp_kiss(uuid) to authenticated;
