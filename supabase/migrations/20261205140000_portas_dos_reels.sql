-- As portas dos reels (05/12/2026; claude/ponte-reels.md).
--
-- Cada palavra falada no fim de um reel ("Comenta ESQUECER que eu te mando o
-- link") é também um endereço: cineoracle.com/esquecer. A porta abre um
-- baralho de títulos conhecidos, sem cadastro; com 10 notas em 3 prateleiras
-- ou mais, os oráculos revelam a Persona; só então a pessoa dá o e-mail (com
-- código de 6 dígitos) para guardar. Uma porta nova é uma linha nesta tabela:
-- o site não muda.
--
-- Só acréscimos (o APK antigo não percebe nada).

-- 1. As portas ---------------------------------------------------------------

create table if not exists public.reel_doors (
  slug text primary key,
  active boolean not null default true,
  -- o selo no alto da porta (ex.: 'Transmissão #01 · Westworld'); nulo = sem selo
  label text,
  -- a obra do reel: a primeira carta do baralho (nula numa porta genérica)
  media_type text,
  tmdb_id integer,
  -- opcional: um baralho escolhido à mão, [{"media_type": "movie", "tmdb_id": 27205}, ...];
  -- nulo = o baralho automático (3 títulos mais votados de cada prateleira)
  deck jsonb,
  created_at timestamptz not null default now(),
  constraint reel_doors_slug_format check (slug ~ '^[a-z0-9-]{2,30}$'),
  constraint reel_doors_title_pair check ((media_type is null) = (tmdb_id is null)),
  constraint reel_doors_media check (media_type is null or media_type in ('movie', 'tv')),
  -- os caminhos que o site (ou o Netlify) já usam nunca viram porta
  constraint reel_doors_reserved check (slug not in (
    'auth', 'library', 'add-movies', 'lists', 'profile', 'community', 'jornal',
    'oracle', 'sala', 'poster-poker', 'blefe', 'curadoria', 'diretor', 'premium',
    'category', 'reset-password', 'static', 'core', 'fonts', 'email', 'assets',
    'brand', 'oracles', 'api', 'index', 'offline', '404'
  ))
);

alter table public.reel_doors enable row level security;
-- sem política: só as funções abaixo leem

comment on table public.reel_doors is
  'Portas dos reels (05/12/2026): cada palavra falada num reel vira cineoracle.com/<slug>, o baralho da Persona sem cadastro.';

-- 2. Os passos de cada visita (para medir a ponte) ---------------------------

create table if not exists public.reel_door_events (
  id bigint generated always as identity primary key,
  slug text not null,
  ref text,
  visit uuid not null,
  step text not null,
  created_at timestamptz not null default now(),
  constraint reel_door_events_step check (step in ('arrived', 'first_rating', 'persona', 'saved')),
  constraint reel_door_events_once unique (visit, step)
);

alter table public.reel_door_events enable row level security;
-- sem política: grava só pela função reel_door_mark; lê quem tem acesso ao banco

create index if not exists reel_door_events_slug_created
  on public.reel_door_events (slug, created_at);

-- 3. A porta e o baralho -----------------------------------------------------

-- Devolve null para porta que não existe (ou desligada). Lê tabelas fechadas
-- (reel_doors, pool_titles), então é DEFINER; não recebe usuário nem grava nada.
create or replace function public.get_reel_door(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_door public.reel_doors%rowtype;
  v_title jsonb;
  v_deck jsonb;
begin
  select * into v_door
    from public.reel_doors d
   where d.slug = lower(trim(coalesce(p_slug, '')))
     and d.active;
  if not found then
    return null;
  end if;

  -- a obra do reel
  if v_door.tmdb_id is not null then
    select jsonb_build_object(
             'media_type', mc.media_type,
             'tmdb_id', mc.tmdb_id,
             'title_pt', mc.title_pt,
             'title_en', mc.title_en,
             'year', extract(year from mc.release_date)::int,
             'poster_path', mc.poster_path,
             'poster_path_pt', mc.poster_path_pt,
             'backdrop_path', mc.backdrop_path,
             'mood_key', (select min(pt.mood_key) from public.pool_titles pt
                           where pt.media_type = mc.media_type and pt.tmdb_id = mc.tmdb_id
                             and pt.mood_key <> 'random-surprise'))
      into v_title
      from public.movie_cache mc
     where mc.tmdb_id = v_door.tmdb_id
       and mc.media_type = v_door.media_type;
  end if;

  if v_door.deck is not null and jsonb_typeof(v_door.deck) = 'array' then
    -- o baralho escolhido à mão, na ordem guardada
    select coalesce(jsonb_agg(jsonb_build_object(
             'media_type', mc.media_type,
             'tmdb_id', mc.tmdb_id,
             'title_pt', mc.title_pt,
             'title_en', mc.title_en,
             'year', extract(year from mc.release_date)::int,
             'poster_path', mc.poster_path,
             'poster_path_pt', mc.poster_path_pt,
             'mood_key', (select min(pt.mood_key) from public.pool_titles pt
                           where pt.media_type = mc.media_type and pt.tmdb_id = mc.tmdb_id
                             and pt.mood_key <> 'random-surprise'))
           order by x.ord), '[]'::jsonb)
      into v_deck
      from jsonb_array_elements(v_door.deck) with ordinality x(e, ord)
      join public.movie_cache mc
        on mc.tmdb_id = case when (x.e ->> 'tmdb_id') ~ '^[0-9]{1,9}$' then (x.e ->> 'tmdb_id')::int end
       and mc.media_type = x.e ->> 'media_type'
     where not (mc.media_type is not distinct from v_door.media_type
                and mc.tmdb_id is not distinct from v_door.tmdb_id);
  else
    -- o baralho automático: os 3 títulos mais votados de cada uma das 9
    -- prateleiras, intercalados (a 1ª carta de cada prateleira, depois a 2ª…),
    -- para 10 notas já cobrirem 3 humores ou mais. Cada título conta uma vez.
    with shelf as (
      select distinct on (pt.media_type, pt.tmdb_id) pt.mood_key, pt.media_type, pt.tmdb_id
        from public.pool_titles pt
       where pt.mood_key <> 'random-surprise'
       order by pt.media_type, pt.tmdb_id, pt.mood_key
    ),
    ranked as (
      select s.mood_key, mc.media_type, mc.tmdb_id, mc.title_pt, mc.title_en,
             extract(year from mc.release_date)::int as year,
             mc.poster_path, mc.poster_path_pt,
             row_number() over (partition by s.mood_key
                                order by mc.vote_count desc nulls last, mc.tmdb_id) as rk
        from shelf s
        join public.movie_cache mc on mc.tmdb_id = s.tmdb_id and mc.media_type = s.media_type
       where mc.poster_path is not null
         and not (mc.media_type is not distinct from v_door.media_type
                  and mc.tmdb_id is not distinct from v_door.tmdb_id)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'media_type', r.media_type,
             'tmdb_id', r.tmdb_id,
             'title_pt', r.title_pt,
             'title_en', r.title_en,
             'year', r.year,
             'poster_path', r.poster_path,
             'poster_path_pt', r.poster_path_pt,
             'mood_key', r.mood_key)
           order by r.rk, m.sort_order), '[]'::jsonb)
      into v_deck
      from ranked r
      join public.cine_moods m on m.mood_key = r.mood_key
     where r.rk <= 3;
  end if;

  return jsonb_build_object(
    'slug', v_door.slug,
    'label', v_door.label,
    'title', v_title,
    'deck', coalesce(v_deck, '[]'::jsonb)
  );
end;
$$;

comment on function public.get_reel_door(text) is
  'A porta de um reel (05/12/2026): o selo, a obra do reel e o baralho da Persona sem cadastro. Null = não existe.';

-- 4. A Persona de quem ainda não tem conta -----------------------------------

-- A mesma conta do refresh_user_persona (a Persona nasce pelo top 3 de pontos:
-- cada título de prateleira soma a própria nota na prateleira dele; mínimo de
-- 10 títulos em 3 prateleiras), mas sobre as notas que vêm no pedido, guardadas
-- no aparelho. Não grava nada e não recebe usuário. Devolve o mesmo formato
-- de get_user_persona, para a revelação de sempre desenhar.
create or replace function public.preview_persona(p_ratings jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_scores jsonb;
  v_counted integer;
  v_moods_used integer;
  v_raw text;
  v_persona jsonb;
begin
  if p_ratings is null or jsonb_typeof(p_ratings) <> 'array' or jsonb_array_length(p_ratings) > 80 then
    return null;
  end if;

  with input as (
    select distinct on (x.media_type, x.tmdb_id) x.media_type, x.tmdb_id, x.rating
      from (
        select e ->> 'media_type' as media_type,
               case when (e ->> 'tmdb_id') ~ '^[0-9]{1,9}$' then (e ->> 'tmdb_id')::int end as tmdb_id,
               case when (e ->> 'rating') ~ '^[0-9]{1,2}(\.[0-9]+)?$' then (e ->> 'rating')::numeric end as rating
          from jsonb_array_elements(p_ratings) e
      ) x
     where x.media_type in ('movie', 'tv')
       and x.tmdb_id is not null
       and x.rating between 0 and 10
     order by x.media_type, x.tmdb_id
  ),
  curated as materialized (
    select distinct pt.mood_key, pt.media_type, pt.tmdb_id
      from input r
      join public.pool_titles pt on pt.media_type = r.media_type and pt.tmdb_id = r.tmdb_id
     where pt.mood_key <> 'random-surprise'
  ),
  per_mood as (
    select m.mood_key, m.letter, m.sort_order,
           coalesce(sum(r.rating), 0) as score,
           count(r.tmdb_id) as films
      from public.cine_moods m
      left join curated c on c.mood_key = m.mood_key
      left join input r on r.tmdb_id = c.tmdb_id and r.media_type = c.media_type
     group by m.mood_key, m.letter, m.sort_order
  ),
  ranked as (
    select pm.*, row_number() over (order by pm.score desc, pm.films desc, pm.sort_order) as rk
      from per_mood pm
  )
  select jsonb_agg(jsonb_build_object('mood_key', mood_key, 'score', score, 'films', films) order by rk),
         coalesce(sum(films), 0)::integer,
         (count(*) filter (where films > 0))::integer,
         string_agg(letter, '' order by sort_order) filter (where rk <= 3 and films > 0)
    into v_scores, v_counted, v_moods_used, v_raw
    from ranked;

  if v_counted >= 10 and v_moods_used >= 3 and length(coalesce(v_raw, '')) = 3 then
    select to_jsonb(cp) into v_persona from public.cine_personas cp where cp.code = v_raw;
  end if;

  return jsonb_build_object(
    'code', case when v_persona is not null then v_raw end,
    'counted', coalesce(v_counted, 0),
    'threshold', 10,
    'scores', coalesce(v_scores, '[]'::jsonb),
    'persona', v_persona,
    'works_seen', '{}'::jsonb
  );
end;
$$;

comment on function public.preview_persona(jsonb) is
  'A Persona calculada sobre notas que ainda não estão no banco (porta dos reels, 05/12/2026). Mesma regra do refresh_user_persona para quem ainda não tem Persona. Não grava nada.';

-- 5. Os passos da visita -----------------------------------------------------

-- Um passo por visita (chegou, primeira nota, Persona, salvou). Sem conta.
-- Porta inexistente, passo desconhecido ou mais de 20 mil passos da mesma
-- porta em 24 h: ignora em silêncio.
create or replace function public.reel_door_mark(p_slug text, p_visit uuid, p_step text, p_ref text default null)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_ref text := nullif(left(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9_-]', '', 'g'), 40), '');
begin
  if p_visit is null or p_step not in ('arrived', 'first_rating', 'persona', 'saved') then
    return;
  end if;
  if not exists (select 1 from public.reel_doors d where d.slug = v_slug and d.active) then
    return;
  end if;
  if (select count(*) from public.reel_door_events e
       where e.slug = v_slug and e.created_at > now() - interval '24 hours') >= 20000 then
    return;
  end if;
  insert into public.reel_door_events (slug, ref, visit, step)
  values (v_slug, v_ref, p_visit, p_step)
  on conflict on constraint reel_door_events_once do nothing;
end;
$$;

comment on function public.reel_door_mark(text, uuid, text, text) is
  'Registra um passo de uma visita à porta de um reel (chegou, primeira nota, Persona, salvou). Para medir a ponte.';

grant execute on function public.get_reel_door(text) to anon, authenticated;
grant execute on function public.preview_persona(jsonb) to anon, authenticated;
grant execute on function public.reel_door_mark(text, uuid, text, text) to anon, authenticated;

-- 6. As primeiras portas -----------------------------------------------------

insert into public.reel_doors (slug, label, media_type, tmdb_id) values
  ('esquecer', 'Transmissão #01 · Westworld', 'tv', 63247),
  -- portas genéricas: a palavra de reserva da automação e a da bio
  ('oraculo', null, null, null),
  ('persona', null, null, null)
on conflict (slug) do nothing;
