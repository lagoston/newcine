-- O add-on do CineOracle para o Stremio (10/12/2026; claude/stremio.md).
--
-- O Stremio não guarda filmes: cada fileira da tela inicial dele vem de um
-- add-on, um endereço que responde JSON. O nosso responde, por pessoa: a
-- Watchlist, a biblioteca, as listas, os sussurros dos amigos e o que cada
-- oráculo escolheria para ela (só o que a previsão dá 7 ou mais). Quem
-- responde é a função stremio (Edge Function), atrás de
-- cineoracle.com/stremio/addon/<chave>/…; aqui ficam as tabelas e as funções
-- que ela chama, e as que a página /stremio usa para criar a chave.
--
-- O Stremio fala IMDb (tt…), o banco fala TMDB: title_external_ids guarda o
-- par. Quem preenche: a cache-title (todo título que entra no banco ou é
-- atualizado) e a title-imdb (a carga inicial e a rodada da madrugada, que
-- tenta de novo os lançamentos que o TMDB ainda não ligou ao IMDb).
--
-- Só acréscimos (o APK antigo não percebe nada).

-- 1. O par TMDB → IMDb --------------------------------------------------------

create table if not exists public.title_external_ids (
  tmdb_id integer not null,
  media_type text not null,
  imdb_id text,
  -- ok = tem IMDb; missing = o TMDB ainda não ligou (lançamento, obra pequena);
  -- gone = o título saiu do TMDB
  status text not null default 'missing',
  checked_at timestamptz not null default now(),
  primary key (tmdb_id, media_type),
  constraint title_external_ids_media check (media_type in ('movie', 'tv')),
  constraint title_external_ids_status check (status in ('ok', 'missing', 'gone')),
  constraint title_external_ids_imdb check (imdb_id is null or imdb_id ~ '^tt[0-9]{5,10}$'),
  constraint title_external_ids_ok check ((status = 'ok') = (imdb_id is not null))
);

alter table public.title_external_ids enable row level security;
-- sem política: só as funções do servidor leem e gravam

create index if not exists title_external_ids_imdb on public.title_external_ids (imdb_id) where imdb_id is not null;

comment on table public.title_external_ids is
  'IMDb ID de cada título do movie_cache (10/12/2026): o Stremio só entende tt…. Preenchido pela cache-title e pela title-imdb.';

-- Os títulos a procurar: os que nunca foram procurados e os que o TMDB ainda
-- não tinha ligado ao IMDb (lançamento: de novo a cada 3 dias por 6 meses;
-- o resto, a cada 30 dias). Só a title-imdb chama.
create or replace function public.title_imdb_due(p_limit integer default 300)
returns table(tmdb_id integer, media_type text)
language sql
stable
security definer
set search_path = public
as $$
  select mc.tmdb_id, mc.media_type
    from public.movie_cache mc
    left join public.title_external_ids x
      on x.tmdb_id = mc.tmdb_id and x.media_type = mc.media_type
   where x.tmdb_id is null
      or (x.status = 'missing'
          and x.checked_at < now() - case
                when coalesce(mc.release_date, mc.cached_at::date, current_date) > current_date - 180 then interval '3 days'
                else interval '30 days'
              end)
   order by (x.tmdb_id is null) desc, mc.release_date desc nulls last, mc.tmdb_id
   limit greatest(1, least(coalesce(p_limit, 300), 1000));
$$;

revoke all on function public.title_imdb_due(integer) from public, anon, authenticated;
grant execute on function public.title_imdb_due(integer) to service_role;

-- O banco pede uma rodada à title-imdb (agenda, carga inicial). Mesmo jeito
-- de curation.request_title_cache: a chave interna vai no cabeçalho.
create or replace function curation.request_title_imdb(p_limit integer default 300)
returns bigint
language plpgsql
security definer
set search_path = curation, public
as $$
declare
  v_id bigint;
begin
  select net.http_post(
    url := 'https://hewixvcatnuqftalzmtg.supabase.co/functions/v1/title-imdb',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhld2l4dmNhdG51cWZ0YWx6bXRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDQ4MTY3NDMsImV4cCI6MjA2MDM5Mjc0M30.wK9jnuFFje_AtzqokWiuVYq2otYKW3rLPrIczw6ggFs',
      'x-internal-key', curation.internal_api_key()),
    body := jsonb_build_object('mode', 'due', 'limit', greatest(1, least(coalesce(p_limit, 300), 1000))),
    timeout_milliseconds := 150000
  ) into v_id;
  return v_id;
end;
$$;

revoke all on function curation.request_title_imdb(integer) from public, anon, authenticated;

-- 2. A chave de cada pessoa ---------------------------------------------------

create table if not exists public.stremio_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- vai no endereço do add-on; quem tem o endereço lê as fileiras da pessoa
  token text not null unique,
  -- as fileiras ligadas, na ordem em que aparecem no Stremio
  modules text[] not null default array['watchlist', 'bogart', 'fincher', 'cypher', 'ten', 'whispers', 'library', 'lists'],
  types text[] not null default array['movie', 'series'],
  lang text not null default 'pt',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a última vez que o Stremio pediu alguma coisa (no máximo uma marca a cada 5 min)
  last_seen_at timestamptz,
  hits integer not null default 0,
  constraint stremio_links_token check (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  constraint stremio_links_lang check (lang in ('pt', 'en')),
  constraint stremio_links_types check (cardinality(types) >= 1 and types <@ array['movie', 'series']),
  constraint stremio_links_modules check (
    cardinality(modules) >= 1
    and modules <@ array['watchlist', 'bogart', 'fincher', 'cypher', 'ten', 'whispers', 'library', 'lists']
  )
);

alter table public.stremio_links enable row level security;
-- sem política: a pessoa lê e muda a dela pelas funções stremio_link_*

comment on table public.stremio_links is
  'Add-on do Stremio (10/12/2026): a chave de cada pessoa e as fileiras que ela escolheu.';

-- 3. As previsões guardadas ---------------------------------------------------
-- O Stremio pede as fileiras todas de uma vez a cada abertura da tela inicial.
-- A previsão de ~5 mil títulos leva 1 a 2 s; então ela é feita uma vez e
-- guardada até mudar alguma coisa (uma nota, as prateleiras, o dia).

create table if not exists public.stremio_predictions (
  user_id uuid not null references auth.users (id) on delete cascade,
  media_type text not null,
  tmdb_id integer not null,
  mu real not null,
  predicted smallint not null,
  chance10 real,
  primary key (user_id, media_type, tmdb_id),
  constraint stremio_predictions_media check (media_type in ('movie', 'tv'))
);

alter table public.stremio_predictions enable row level security;

create table if not exists public.stremio_prediction_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  media_type text not null,
  fingerprint text not null,
  computed_at timestamptz not null default now(),
  primary key (user_id, media_type)
);

alter table public.stremio_prediction_state enable row level security;

-- Garante as previsões da pessoa em dia: os títulos das prateleiras dos três
-- oráculos e os da Watchlist, menos os que ela já avaliou. Guarda só o que dá
-- 7 ou mais (e a Watchlist inteira, que mostra a previsão de cada um).
-- A marca (fingerprint) é a mesma ideia do for_you_cache: biblioteca,
-- prateleiras e o dia de Brasília. Dois pedidos ao mesmo tempo: o segundo
-- espera o primeiro (trava por pessoa e tipo) e aproveita o que ele fez.
create or replace function private.stremio_predictions_ready(p_uid uuid, p_media text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fp text;
  v_current text;
  v_ids integer[];
begin
  if p_uid is null or p_media not in ('movie', 'tv') then
    return;
  end if;

  select count(*)::text || ':' ||
         coalesce(floor(extract(epoch from max(greatest(um.created_at, coalesce(um.updated_at, um.created_at)))))::bigint::text, '0')
    into v_fp
    from public.user_movies um
   where um.user_id = p_uid;
  v_fp := v_fp || ':' || coalesce((
    select floor(extract(epoch from max(rp.updated_at)))::bigint::text from public.recommendation_pools rp
  ), '0') || ':' || ((now() at time zone 'America/Sao_Paulo')::date)::text || ':s1';

  select s.fingerprint into v_current
    from public.stremio_prediction_state s
   where s.user_id = p_uid and s.media_type = p_media;
  if v_current = v_fp then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('stremio:' || p_uid::text || ':' || p_media, 0));

  -- quem esperou a trava pode encontrar o trabalho pronto
  select s.fingerprint into v_current
    from public.stremio_prediction_state s
   where s.user_id = p_uid and s.media_type = p_media;
  if v_current = v_fp then
    return;
  end if;

  select array_agg(distinct c.tid)
    into v_ids
    from (
      select pt.tmdb_id as tid
        from public.pool_titles pt
       where pt.media_type = p_media
         and pt.card_type in ('bogart', 'fincher', 'cypher')
         and pt.mood_key <> 'random-surprise'
      union
      select um.movie_id
        from public.user_movies um
       where um.user_id = p_uid and coalesce(um.media_type, 'movie') = p_media and um.rating is null
    ) c
   where not exists (
     select 1 from public.user_movies r
      where r.user_id = p_uid and r.movie_id = c.tid
        and coalesce(r.media_type, 'movie') = p_media and r.rating is not null
   );

  delete from public.stremio_predictions sp
   where sp.user_id = p_uid and sp.media_type = p_media;

  if v_ids is not null then
    insert into public.stremio_predictions (user_id, media_type, tmdb_id, mu, predicted, chance10)
    select p_uid, p_media, p.id, p.mu, p.predicted_rating, p.chance_10
      from public.predict_ratings(p_uid, p_media, v_ids) p
     where p.mu is not null
       and p.predicted_rating is not null
       and (
         p.predicted_rating >= 7
         or exists (
           select 1 from public.user_movies w
            where w.user_id = p_uid and w.movie_id = p.id
              and coalesce(w.media_type, 'movie') = p_media and w.rating is null
         )
       )
    on conflict do nothing;
  end if;

  insert into public.stremio_prediction_state (user_id, media_type, fingerprint, computed_at)
  values (p_uid, p_media, v_fp, now())
  on conflict (user_id, media_type)
  do update set fingerprint = excluded.fingerprint, computed_at = excluded.computed_at;
end;
$$;

revoke all on function private.stremio_predictions_ready(uuid, text) from public, anon, authenticated;

-- Os títulos de uma lista pessoal, com o tipo: as listas guardam só o número.
-- O tipo vem da biblioteca da dona, depois da tabela movies (o mesmo caminho de
-- resolveMediaTypes, em src/lib/titleCards.ts); sem pista, filme.
create or replace function private.stremio_list_items(p_uid uuid, p_list uuid)
returns table(tmdb_id integer, media_type text, added_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select lm.movie_id,
         coalesce(
           (select coalesce(um.media_type, 'movie') from public.user_movies um
             where um.user_id = p_uid and um.movie_id = lm.movie_id
             order by (coalesce(um.media_type, 'movie') = 'movie') desc limit 1),
           (select m.media_type from public.movies m
             where m.id = lm.movie_id and m.media_type in ('movie', 'tv')
             order by (m.media_type = 'movie') desc limit 1),
           'movie'
         ),
         lm.added_at
    from public.list_movies lm
   where lm.list_id = p_list;
$$;

revoke all on function private.stremio_list_items(uuid, uuid) from public, anon, authenticated;

-- 4. A página /stremio (a própria pessoa, pelo login) -------------------------

create or replace function private.stremio_new_token()
returns text
language sql
volatile
as $$
  -- 24 bytes aleatórios = 32 letras em base64 "de endereço" (sem + / =)
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

revoke all on function private.stremio_new_token() from public, anon, authenticated;

-- O que a página mostra. null = a pessoa ainda não criou o add-on.
create or replace function public.stremio_link_get()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'token', l.token,
           'modules', to_jsonb(l.modules),
           'types', to_jsonb(l.types),
           'lang', l.lang,
           'createdAt', l.created_at,
           'updatedAt', l.updated_at,
           'lastSeenAt', l.last_seen_at,
           'hits', l.hits,
           'lists', coalesce((
             select jsonb_agg(jsonb_build_object('id', li.id, 'name', li.name) order by li.created_at desc)
               from public.lists li
              where li.user_id = l.user_id
           ), '[]'::jsonb)
         )
    from public.stremio_links l
   where l.user_id = auth.uid();
$$;

-- Cria (na primeira vez) ou muda as escolhas. A chave não muda aqui: o mesmo
-- endereço continua instalado no Stremio.
create or replace function public.stremio_link_save(p_modules text[], p_types text[], p_lang text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_modules text[];
  v_types text[];
  v_lang text := case when p_lang = 'en' then 'en' else 'pt' end;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- sem repetidos, na ordem escolhida, só o que existe
  select array_agg(m order by n)
    into v_modules
    from (
      select distinct on (m) m, n
        from unnest(coalesce(p_modules, '{}'::text[])) with ordinality as u(m, n)
       where m in ('watchlist', 'bogart', 'fincher', 'cypher', 'ten', 'whispers', 'library', 'lists')
       order by m, n
    ) s;
  select array_agg(t order by t)
    into v_types
    from (select distinct t from unnest(coalesce(p_types, '{}'::text[])) t where t in ('movie', 'series')) s;

  if v_modules is null then
    raise exception 'no_modules' using errcode = '22023';
  end if;
  if v_types is null then
    raise exception 'no_types' using errcode = '22023';
  end if;

  insert into public.stremio_links (user_id, token, modules, types, lang)
  values (v_uid, private.stremio_new_token(), v_modules, v_types, v_lang)
  on conflict (user_id) do update
    set modules = excluded.modules,
        types = excluded.types,
        lang = excluded.lang,
        updated_at = now();

  return public.stremio_link_get();
end;
$$;

-- Troca a chave: o endereço antigo para de responder na hora (quem o tinha
-- instalado vê as fileiras vazias e precisa instalar o novo).
create or replace function public.stremio_link_rotate()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.stremio_links
     set token = private.stremio_new_token(),
         updated_at = now(),
         last_seen_at = null,
         hits = 0
   where user_id = v_uid;
  return public.stremio_link_get();
end;
$$;

-- Desliga o add-on: apaga a chave e as previsões guardadas.
create or replace function public.stremio_link_delete()
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.stremio_links where user_id = v_uid;
  delete from public.stremio_predictions where user_id = v_uid;
  delete from public.stremio_prediction_state where user_id = v_uid;
  return true;
end;
$$;

revoke all on function public.stremio_link_get() from public, anon;
revoke all on function public.stremio_link_save(text[], text[], text) from public, anon;
revoke all on function public.stremio_link_rotate() from public, anon;
revoke all on function public.stremio_link_delete() from public, anon;
grant execute on function public.stremio_link_get() to authenticated;
grant execute on function public.stremio_link_save(text[], text[], text) to authenticated;
grant execute on function public.stremio_link_rotate() to authenticated;
grant execute on function public.stremio_link_delete() to authenticated;

-- 5. O que o Stremio pede (só a função stremio, com a chave de serviço) -------

-- Marca "o Stremio passou por aqui" (no máximo uma vez a cada 5 min).
create or replace function private.stremio_touch(p_uid uuid)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update public.stremio_links
     set last_seen_at = now(), hits = hits + 1
   where user_id = p_uid
     and (last_seen_at is null or last_seen_at < now() - interval '5 minutes');
$$;

revoke all on function private.stremio_touch(uuid) from public, anon, authenticated;

-- O manifesto: as escolhas da pessoa, as prateleiras e as listas (com quantos
-- filmes e séries cada uma tem). null = chave que não existe.
create or replace function public.stremio_manifest_data(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_link public.stremio_links%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,64}$' then
    return null;
  end if;
  select * into v_link from public.stremio_links l where l.token = p_token;
  if not found then
    return null;
  end if;

  perform private.stremio_touch(v_link.user_id);

  return jsonb_build_object(
    'username', (select p.username from public.profiles p where p.id = v_link.user_id),
    'modules', to_jsonb(v_link.modules),
    'types', to_jsonb(v_link.types),
    'lang', v_link.lang,
    'moods', coalesce((
      select jsonb_agg(jsonb_build_object('key', m.mood_key, 'name', case when v_link.lang = 'pt' then m.name_pt else m.name_en end)
                       order by m.sort_order)
        from public.cine_moods m
    ), '[]'::jsonb),
    'lists', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', li.id,
               'name', li.name,
               'movie', (select count(*) from private.stremio_list_items(v_link.user_id, li.id) i where i.media_type = 'movie'),
               'tv', (select count(*) from private.stremio_list_items(v_link.user_id, li.id) i where i.media_type = 'tv')
             ) order by li.created_at desc)
        from public.lists li
       where li.user_id = v_link.user_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.stremio_manifest_data(text) from public, anon, authenticated;
grant execute on function public.stremio_manifest_data(text) to service_role;

-- Uma página (até 100) de uma fileira, já no formato do Stremio ("metas").
--   p_type: 'movie' | 'series' (o Stremio chama série assim)
--   p_catalog: co.watchlist, co.library, co.bogart, co.fincher, co.cypher,
--              co.ten, co.whispers, co.list.<uuid>
--   p_genre: o filtro do Descobrir (a prateleira do oráculo, a nota da
--            biblioteca, a ordem da Watchlist), no idioma da pessoa
--   p_skip: quantos o Stremio já recebeu
-- Devolve { metas, fill }: fill = títulos da pessoa ainda sem IMDb, que a
-- função procura no TMDB por trás (aparecem na próxima abertura).
create or replace function public.stremio_catalog(
  p_token text,
  p_type text,
  p_catalog text,
  p_genre text default null,
  p_skip integer default 0
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_link public.stremio_links%rowtype;
  v_uid uuid;
  v_media text := case p_type when 'movie' then 'movie' when 'series' then 'tv' end;
  v_pt boolean;
  v_skip integer := greatest(coalesce(p_skip, 0), 0);
  v_page constant integer := 100;
  v_day text := ((now() at time zone 'America/Sao_Paulo')::date)::text;
  v_card text;
  v_mood text;
  v_rating integer;
  v_sort text;
  v_list uuid;
  v_list_name text;
  v_items jsonb := '[]'::jsonb;
  v_fill jsonb := '[]'::jsonb;
  v_metas jsonb;
  v_empty constant jsonb := jsonb_build_object('metas', '[]'::jsonb, 'fill', '[]'::jsonb);
begin
  if v_media is null or p_catalog is null or p_token is null
     or p_token !~ '^[A-Za-z0-9_-]{32,64}$' or v_skip > 5000 then
    return v_empty;
  end if;

  select * into v_link from public.stremio_links l where l.token = p_token;
  if not found then
    return v_empty || jsonb_build_object('revoked', true);
  end if;
  v_uid := v_link.user_id;
  v_pt := v_link.lang = 'pt';
  if not ((case when v_media = 'tv' then 'series' else 'movie' end) = any(v_link.types)) then
    return v_empty;
  end if;

  perform private.stremio_touch(v_uid);

  -- ---------------------------------------------------------------- oráculos
  if p_catalog in ('co.bogart', 'co.fincher', 'co.cypher') then
    v_card := substr(p_catalog, 4);
    if not (v_card = any(v_link.modules)) then
      return v_empty;
    end if;
    if p_genre is not null then
      select m.mood_key into v_mood
        from public.cine_moods m
       where p_genre in (m.name_pt, m.name_en, m.mood_key)
       limit 1;
      if v_mood is null then
        return v_empty;
      end if;
    end if;

    perform private.stremio_predictions_ready(v_uid, v_media);

    with cand as (
      select sp.tmdb_id, sp.mu, sp.predicted,
             (select pt.mood_key
                from public.pool_titles pt
                join public.cine_moods cm on cm.mood_key = pt.mood_key
               where pt.card_type = v_card and pt.media_type = v_media and pt.tmdb_id = sp.tmdb_id
                 and (v_mood is null or pt.mood_key = v_mood)
               order by cm.sort_order
               limit 1) as mood
        from public.stremio_predictions sp
       where sp.user_id = v_uid and sp.media_type = v_media and sp.predicted >= 7
         and not exists (
           select 1 from public.user_movies um
            where um.user_id = v_uid and um.movie_id = sp.tmdb_id
              and coalesce(um.media_type, 'movie') = v_media
         )
    ),
    ranked as (
      -- a mesma roleta do "Do oráculo para você": quanto maior a previsão, mais
      -- perto do topo, mas a ordem muda a cada dia (e fica a mesma no dia
      -- inteiro, para o "ver mais" do Descobrir não repetir títulos)
      select c.tmdb_id, c.predicted, c.mood,
             power(
               (('x' || substr(md5(v_uid::text || ':' || v_day || ':' || v_card || ':' || c.tmdb_id::text), 1, 8))::bit(32)::bigint + 1)::double precision / 4294967297.0,
               1.0 / greatest(power(c.mu - 6.0, 2), 0.25)
             ) as draw
        from cand c
        join public.title_external_ids x
          on x.tmdb_id = c.tmdb_id and x.media_type = v_media and x.imdb_id is not null
       where c.mood is not null
       order by draw desc, c.tmdb_id
      offset v_skip
       limit v_page
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', r.tmdb_id,
             'note',
               case v_card when 'bogart' then '🐸 Bogart' when 'fincher' then '🦊 Fincher' else '🐍 Cypher' end
               || case when v_pt then ' prevê ' || r.predicted || ' para você · ' || cm.name_pt
                       else ' predicts ' || r.predicted || ' for you · ' || cm.name_en end
               || coalesce(E'\n\n“' || nullif(case when v_pt then oc.pt else coalesce(oc.en, oc.pt) end, '') || '”', '')
           ) order by r.draw desc, r.tmdb_id), '[]'::jsonb)
      into v_items
      from ranked r
      join public.cine_moods cm on cm.mood_key = r.mood
      left join public.title_oracle_comments oc
        on oc.card_type = v_card and oc.mood_key = r.mood and oc.media_type = v_media and oc.tmdb_id = r.tmdb_id;

  -- ---------------------------------------------------- os possíveis 10
  elsif p_catalog = 'co.ten' then
    if not ('ten' = any(v_link.modules)) then
      return v_empty;
    end if;
    perform private.stremio_predictions_ready(v_uid, v_media);

    with best as (
      select sp.tmdb_id, sp.chance10, sp.mu,
             (select pt.card_type from public.pool_titles pt
               where pt.media_type = v_media and pt.tmdb_id = sp.tmdb_id
                 and pt.card_type in ('bogart', 'fincher', 'cypher') and pt.mood_key <> 'random-surprise'
               order by array_position(array['bogart', 'fincher', 'cypher'], pt.card_type)
               limit 1) as card
        from public.stremio_predictions sp
        join public.title_external_ids x
          on x.tmdb_id = sp.tmdb_id and x.media_type = v_media and x.imdb_id is not null
       where sp.user_id = v_uid and sp.media_type = v_media
         and sp.predicted >= 8 and sp.chance10 is not null
         and not exists (
           select 1 from public.user_movies um
            where um.user_id = v_uid and um.movie_id = sp.tmdb_id
              and coalesce(um.media_type, 'movie') = v_media
         )
       order by sp.chance10 desc, sp.mu desc, sp.tmdb_id
      -- uma fileira curta de propósito: só os 50 mais perto do 10
      offset least(v_skip, 50)
       limit greatest(0, least(v_page, 50 - v_skip))
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', b.tmdb_id,
             'note',
               '🔮 ' || case when v_pt then 'Chance de 10: ' else 'Chance of a 10: ' end
               || round(b.chance10 * 100)::int || '%'
               || case b.card when 'bogart' then ' · 🐸 Bogart' when 'fincher' then ' · 🦊 Fincher' when 'cypher' then ' · 🐍 Cypher' else '' end
           ) order by b.chance10 desc, b.mu desc, b.tmdb_id), '[]'::jsonb)
      into v_items
      from best b
     where b.card is not null;

  -- --------------------------------------------------------------- Watchlist
  elsif p_catalog = 'co.watchlist' then
    if not ('watchlist' = any(v_link.modules)) then
      return v_empty;
    end if;
    v_sort := case when p_genre in ('Maior previsão', 'Highest prediction') then 'prediction' else 'recent' end;
    perform private.stremio_predictions_ready(v_uid, v_media);

    select coalesce(jsonb_agg(jsonb_build_object(
             'id', w.movie_id,
             'note',
               concat_ws(' · ',
                 case when w.predicted is not null then
                   '🔮 ' || case when v_pt then 'O Oráculo prevê ' || w.predicted || ' para você'
                                 else 'The Oracle predicts ' || w.predicted || ' for you' end
                 end,
                 case when v_pt then 'na Watchlist desde ' || to_char(w.at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
                      else 'on your Watchlist since ' || to_char(w.at at time zone 'America/Sao_Paulo', 'Mon DD, YYYY') end)
           ) order by w.ord), '[]'::jsonb)
      into v_items
      from (
        select um.movie_id, coalesce(um.updated_at, um.created_at) as at, sp.predicted,
               row_number() over (
                 order by case when v_sort = 'prediction' then -coalesce(sp.mu, 0) else 0 end,
                          coalesce(um.updated_at, um.created_at) desc, um.movie_id
               ) as ord
          from public.user_movies um
          join public.title_external_ids x
            on x.tmdb_id = um.movie_id and x.media_type = v_media and x.imdb_id is not null
          left join public.stremio_predictions sp
            on sp.user_id = v_uid and sp.media_type = v_media and sp.tmdb_id = um.movie_id
         where um.user_id = v_uid and coalesce(um.media_type, 'movie') = v_media and um.rating is null
         order by ord
        offset v_skip
         limit v_page
      ) w;

    select coalesce(jsonb_agg(jsonb_build_object('id', f.movie_id, 'type', v_media)), '[]'::jsonb)
      into v_fill
      from (
        select um.movie_id
          from public.user_movies um
         where um.user_id = v_uid and coalesce(um.media_type, 'movie') = v_media and um.rating is null
           and not exists (select 1 from public.title_external_ids x where x.tmdb_id = um.movie_id and x.media_type = v_media)
         limit 10
      ) f;

  -- -------------------------------------------------------------- biblioteca
  elsif p_catalog = 'co.library' then
    if not ('library' = any(v_link.modules)) then
      return v_empty;
    end if;
    if p_genre is not null then
      v_rating := nullif(substring(p_genre from '([0-9]+)\s*$'), '')::integer;
      if v_rating is null then
        return v_empty;
      end if;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
             'id', b.movie_id,
             'note', '★ ' || case when v_pt then 'Sua nota: ' else 'Your rating: ' end || b.rating || '/10'
           ) order by b.rating desc, b.at desc, b.movie_id), '[]'::jsonb)
      into v_items
      from (
        select um.movie_id, um.rating, coalesce(um.updated_at, um.created_at) as at
          from public.user_movies um
          join public.title_external_ids x
            on x.tmdb_id = um.movie_id and x.media_type = v_media and x.imdb_id is not null
         where um.user_id = v_uid and coalesce(um.media_type, 'movie') = v_media and um.rating is not null
           and (v_rating is null or um.rating = v_rating)
         order by um.rating desc, coalesce(um.updated_at, um.created_at) desc, um.movie_id
        offset v_skip
         limit v_page
      ) b;

    select coalesce(jsonb_agg(jsonb_build_object('id', f.movie_id, 'type', v_media)), '[]'::jsonb)
      into v_fill
      from (
        select um.movie_id
          from public.user_movies um
         where um.user_id = v_uid and coalesce(um.media_type, 'movie') = v_media and um.rating is not null
           and not exists (select 1 from public.title_external_ids x where x.tmdb_id = um.movie_id and x.media_type = v_media)
         limit 10
      ) f;

  -- --------------------------------------------------------------- sussurros
  elsif p_catalog = 'co.whispers' then
    if not ('whispers' = any(v_link.modules)) then
      return v_empty;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.movie_id,
             'note',
               '💬 ' || coalesce('@' || s.username, case when v_pt then 'Um amigo' else 'A friend' end)
               || case when v_pt then ' sussurrou para você' else ' whispered this to you' end
               || coalesce(': “' || nullif(btrim(s.message), '') || '”', '')
           ) order by s.created_at desc, s.movie_id), '[]'::jsonb)
      into v_items
      from (
        select d.*
          from (
            select distinct on (fi.movie_id) fi.movie_id, fi.created_at, fi.message, p.username
              from public.friend_indications fi
              left join public.profiles p on p.id = fi.from_user_id
             where fi.to_user_id = v_uid and fi.type = 'movie' and fi.movie_id is not null
               and coalesce(fi.media_type, 'movie') = v_media
               -- o que a pessoa já avaliou sai da fileira (a Watchlist fica)
               and not exists (
                 select 1 from public.user_movies um
                  where um.user_id = v_uid and um.movie_id = fi.movie_id
                    and coalesce(um.media_type, 'movie') = v_media and um.rating is not null
               )
             order by fi.movie_id, fi.created_at desc
          ) d
          join public.title_external_ids x
            on x.tmdb_id = d.movie_id and x.media_type = v_media and x.imdb_id is not null
         order by d.created_at desc, d.movie_id
        offset v_skip
         limit v_page
      ) s;

    select coalesce(jsonb_agg(jsonb_build_object('id', f.movie_id, 'type', v_media)), '[]'::jsonb)
      into v_fill
      from (
        select distinct fi.movie_id
          from public.friend_indications fi
         where fi.to_user_id = v_uid and fi.type = 'movie' and fi.movie_id is not null
           and coalesce(fi.media_type, 'movie') = v_media
           and not exists (select 1 from public.title_external_ids x where x.tmdb_id = fi.movie_id and x.media_type = v_media)
         limit 10
      ) f;

  -- ------------------------------------------------------------------ listas
  elsif p_catalog ~ '^co\.list\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if not ('lists' = any(v_link.modules)) then
      return v_empty;
    end if;
    v_list := substr(p_catalog, 9)::uuid;
    select li.name into v_list_name
      from public.lists li
     where li.id = v_list and li.user_id = v_uid;
    if not found then
      return v_empty;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
             'id', i.tmdb_id,
             'note', case when v_pt then 'Na sua lista “' else 'In your list “' end || v_list_name || '”'
           ) order by i.added_at, i.tmdb_id), '[]'::jsonb)
      into v_items
      from (
        select li.tmdb_id, li.added_at
          from private.stremio_list_items(v_uid, v_list) li
          join public.title_external_ids x
            on x.tmdb_id = li.tmdb_id and x.media_type = v_media and x.imdb_id is not null
         where li.media_type = v_media
         order by li.added_at, li.tmdb_id
        offset v_skip
         limit v_page
      ) i;

    select coalesce(jsonb_agg(jsonb_build_object('id', f.tmdb_id, 'type', v_media)), '[]'::jsonb)
      into v_fill
      from (
        select li.tmdb_id
          from private.stremio_list_items(v_uid, v_list) li
         where li.media_type = v_media
           and not exists (select 1 from public.title_external_ids x where x.tmdb_id = li.tmdb_id and x.media_type = v_media)
         limit 10
      ) f;

  else
    return v_empty;
  end if;

  -- ------------------------------------------- o formato do Stremio (metas)
  select coalesce(jsonb_agg(m.meta order by m.ord), '[]'::jsonb)
    into v_metas
    from (
      select i.ord,
             jsonb_strip_nulls(jsonb_build_object(
               'id', x.imdb_id,
               'type', p_type,
               'name', coalesce(case when v_pt then nullif(mc.title_pt, '') end, nullif(mc.title_en, ''), x.imdb_id),
               'poster', 'https://image.tmdb.org/t/p/w342'
                         || coalesce(case when v_pt then nullif(mc.poster_path_pt, '') end, nullif(mc.poster_path, '')),
               'posterShape', 'poster',
               'background', 'https://image.tmdb.org/t/p/w1280' || nullif(mc.backdrop_path, ''),
               'releaseInfo',
                 to_char(mc.release_date, 'YYYY')
                 || case
                      when v_media <> 'tv' or mc.release_date is null then ''
                      when mc.status in ('Ended', 'Canceled') and mc.last_air_date is not null
                           and extract(year from mc.last_air_date) <> extract(year from mc.release_date)
                        then '–' || to_char(mc.last_air_date, 'YYYY')
                      when mc.status in ('Ended', 'Canceled') then ''
                      else '–'
                    end,
               'description', nullif(concat_ws(E'\n\n',
                 nullif(i.e ->> 'note', ''),
                 (select case when length(o) > 600 then left(o, 597) || '…' else o end
                    from (select nullif(btrim(coalesce(case when v_pt then nullif(mc.overview_pt, '') end, mc.overview_en)), '') as o) ov)
               ), ''),
               'genres', (
                 select jsonb_agg(g ->> 'name')
                   from jsonb_array_elements(
                     coalesce(
                       case when v_pt and jsonb_typeof(mc.genres_pt) = 'array' and jsonb_array_length(mc.genres_pt) > 0 then mc.genres_pt end,
                       case when jsonb_typeof(mc.genres_en) = 'array' then mc.genres_en end,
                       '[]'::jsonb
                     )
                   ) g
                  where g ->> 'name' is not null
               ),
               'links', jsonb_build_array(jsonb_build_object(
                 'name', case when v_pt then 'Abrir no CineOracle' else 'Open in CineOracle' end,
                 'category', 'CineOracle',
                 'url', 'https://cineoracle.com/?o=title.' || v_media || '.' || x.tmdb_id
               ))
             )) as meta
        from jsonb_array_elements(v_items) with ordinality as i(e, ord)
        join public.title_external_ids x
          on x.tmdb_id = (i.e ->> 'id')::integer and x.media_type = v_media and x.imdb_id is not null
        left join public.movie_cache mc
          on mc.tmdb_id = x.tmdb_id and mc.media_type = v_media
    ) m;

  return jsonb_build_object('metas', v_metas, 'fill', v_fill);
end;
$$;

revoke all on function public.stremio_catalog(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.stremio_catalog(text, text, text, text, integer) to service_role;

-- 6. Agenda -------------------------------------------------------------------

-- 00h57 de Brasília: os títulos novos e os lançamentos ainda sem IMDb.
select cron.schedule('title-imdb-sweep', '57 3 * * *', $cron$select curation.request_title_imdb(400);$cron$);

-- 01h27 de Brasília: previsões guardadas de quem não abre o Stremio há 14 dias.
create or replace function private.stremio_cleanup()
returns void
language sql
volatile
security definer
set search_path = public
as $$
  delete from public.stremio_predictions sp
   using public.stremio_prediction_state s
   where s.user_id = sp.user_id and s.media_type = sp.media_type
     and s.computed_at < now() - interval '14 days';
  delete from public.stremio_prediction_state where computed_at < now() - interval '14 days';
$$;

revoke all on function private.stremio_cleanup() from public, anon, authenticated;

select cron.schedule('stremio-cleanup', '27 4 * * *', $cron$select private.stremio_cleanup();$cron$);

-- 7. A porta /stremio é do site: nunca vira porta de reel --------------------

alter table public.reel_doors drop constraint if exists reel_doors_reserved;
alter table public.reel_doors add constraint reel_doors_reserved check (slug not in (
  'auth', 'library', 'add-movies', 'lists', 'profile', 'community', 'jornal',
  'oracle', 'sala', 'poster-poker', 'blefe', 'curadoria', 'diretor', 'premium',
  'category', 'reset-password', 'static', 'core', 'fonts', 'email', 'assets',
  'brand', 'oracles', 'api', 'index', 'offline', '404', 'stremio'
));
