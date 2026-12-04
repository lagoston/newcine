-- Transmissões cruzadas e citações de transmissões anteriores (04/12/2026).
--
-- Pedido do Bruno (11h12): "vamos adicionar mais dois mecanismos para as
-- transmissões. Adicionar referencia de transmissão anterior, que quando
-- citada de uma maneira específica a torna clicavel para acessar a
-- transmissão referida e uma transmissão cruzada, que permite conectar duas
-- obras em uma mesma transmissão."
--
-- 1. A transmissão cruzada: director.transmissions.cross_work (null = uma obra
--    só) guarda a segunda obra {media_type, tmdb_id, title_name, title_year,
--    poster_path, backdrop_path}, conferida por director.transmission_cross.
--    director_transmission_save muda só se o pedido trouxer "cross_work" (um
--    site antigo não apaga); a segunda obra não pode ser a primeira
--    (bad_cross). A lista, a edição e o arquivo do jornal devolvem
--    "cross_work"; o ingresso (get_jornal_me) ganha "cross", a relação de quem
--    lê com a segunda obra (as chaves de cima continuam sendo a primeira).
-- 2. A citação: no texto, "Transmissão #01" (com ou sem acento, maiúscula ou
--    minúscula) vira link para a edição citada. get_jornal_edition devolve
--    "refs": as edições citadas que são anteriores a esta e já saíram, com a
--    manchete (director.jornal_refs). O e-mail é montado na tela com a mesma
--    regra (src/lib/jornalShared.ts, REF_RE).
--
-- Só acréscimos: uma coluna, três funções novas no esquema privado e cinco
-- refeitas a partir das definições do banco (20261203190000 e a
-- transmission_row da 20261203130000).

alter table director.transmissions add column if not exists cross_work jsonb;

-- A segunda obra, conferida e limpa. Nulo (ou não objeto) = sem cruzamento.
create or replace function director.transmission_cross(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_media text;
  v_id text;
  v_year text;
  v_poster text;
  v_backdrop text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return null;
  end if;
  v_media := p ->> 'media_type';
  v_id := p ->> 'tmdb_id';
  v_year := nullif(p ->> 'title_year', '');
  if v_media is null or v_media not in ('movie', 'tv') or v_id is null or v_id !~ '^[0-9]{1,9}$' or v_id::integer <= 0 then
    raise exception 'bad_cross';
  end if;
  if v_year is not null and v_year !~ '^[0-9]{4}$' then
    v_year := null;
  end if;
  -- os caminhos do TMDB vão para o src das imagens: só "/nome.jpg"
  v_poster := nullif(p ->> 'poster_path', '');
  v_backdrop := nullif(p ->> 'backdrop_path', '');
  if v_poster is not null and v_poster !~ '^/[A-Za-z0-9_.-]{1,118}$' then
    v_poster := null;
  end if;
  if v_backdrop is not null and v_backdrop !~ '^/[A-Za-z0-9_.-]{1,118}$' then
    v_backdrop := null;
  end if;
  return jsonb_build_object(
    'media_type', v_media,
    'tmdb_id', v_id::integer,
    'title_name', left(nullif(btrim(coalesce(p ->> 'title_name', '')), ''), 200),
    'title_year', v_year::integer,
    'poster_path', v_poster,
    'backdrop_path', v_backdrop
  );
end;
$$;

-- As edições citadas no texto (a resenha e as seções): só as anteriores a esta
-- que já saíram, com a manchete, em ordem.
create or replace function director.jornal_refs(t director.transmissions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('number', r.number, 'headline', r.headline) order by r.number), '[]'::jsonb)
    from director.transmissions r
   where r.number > 0
     and r.number < t.number
     and director.jornal_published(r) is not null
     and r.number in (
       select (m[1])::integer
         from regexp_matches(
                coalesce(t.body, '') || E'\n' ||
                coalesce((select string_agg(coalesce(s ->> 'title', '') || E'\n' || coalesce(s ->> 'body', ''), E'\n')
                            from jsonb_array_elements(coalesce(t.sections, '[]'::jsonb)) s), ''),
                '\mTransmiss[ãaÃA]o[[:space:]]+#0*([0-9]{1,4})(?![0-9])',
                'gi') m
     );
$$;

-- A relação de uma conta com uma obra (o ingresso): a nota (null = não viu;
-- listed = na biblioteca, Watchlist incluída), se escreveu resenha e, quando
-- não viu, a previsão do menu do título (uma falha dela não derruba o resto).
-- Sai de get_jornal_me (20261203190000), agora para as duas obras.
create or replace function director.jornal_relation(p_uid uuid, p_media text, p_id integer)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_rating integer;
  v_listed boolean;
  v_reviewed boolean;
  v_prediction jsonb;
begin
  select um.rating, true
    into v_rating, v_listed
    from public.user_movies um
   where um.user_id = p_uid and um.movie_id = p_id and um.media_type = p_media
   limit 1;

  -- uma resenha por pessoa e obra (índice único); a do Oráculo, pedida por ela, também conta
  v_reviewed := exists (
    select 1 from public.reviews r
     where r.user_id = p_uid and r.movie_id = p_id and r.media_type = p_media
  );

  if v_rating is null then
    begin
      v_prediction := public.get_title_prediction(p_id, p_media);
    exception when others then
      v_prediction := null;  -- a previsão não derruba o ingresso
    end;
  end if;

  return jsonb_build_object(
    'media_type', p_media,
    'tmdb_id', p_id,
    'rating', v_rating,
    'listed', coalesce(v_listed, false),
    'reviewed', v_reviewed,
    'prediction', v_prediction
  );
end;
$$;

-- A linha da lista (e o começo do get): + a segunda obra.
create or replace function director.transmission_row(t director.transmissions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'number', t.number,
    'headline', t.headline,
    'subject', t.subject,
    'media_type', t.media_type,
    'tmdb_id', t.tmdb_id,
    'title_name', t.title_name,
    'title_year', t.title_year,
    'poster_path', t.poster_path,
    'oracle', t.oracle,
    'status', t.status,
    'scheduled_for', t.scheduled_for,
    'sent_at', t.sent_at,
    'recipients', t.recipients,
    'last_error', t.last_error,
    'updated_at', t.updated_at,
    'cross_work', t.cross_work
  );
$$;

create or replace function public.director_transmission_save(p_item jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_item ->> 'id', '')::uuid;
  t director.transmissions;
  v_media text := nullif(p_item ->> 'media_type', '');
  v_oracle text := coalesce(nullif(p_item ->> 'oracle', ''), 'bogart');
  -- o GIF (03/12/2026): só muda o que veio no pedido (um site antigo que não
  -- conhece o GIF não apaga o GIF ao salvar)
  v_gif text := nullif(btrim(coalesce(p_item ->> 'gif_url', '')), '');
  v_gif_after integer := nullif(p_item ->> 'gif_after', '')::integer;
  v_gif_w integer := nullif(p_item ->> 'gif_width', '')::integer;
  v_gif_h integer := nullif(p_item ->> 'gif_height', '')::integer;
  -- as seções do jornal (03/12/2026): conferidas por director.jornal_sections
  v_sections jsonb := case when p_item ? 'sections' then director.jornal_sections(p_item -> 'sections') end;
  -- a segunda obra da transmissão cruzada (04/12/2026)
  v_cross jsonb := case when p_item ? 'cross_work' then director.transmission_cross(p_item -> 'cross_work') end;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  if v_media is not null and v_media not in ('movie', 'tv') then
    raise exception 'bad_title';
  end if;
  if v_oracle not in ('bogart', 'fincher', 'cypher') then
    raise exception 'bad_oracle';
  end if;
  if length(coalesce(p_item ->> 'html_body', '')) > 200000 or length(coalesce(p_item ->> 'body', '')) > 20000 then
    raise exception 'too_long';
  end if;
  if v_gif is not null and (length(v_gif) > 600 or v_gif !~ '^https://[^[:space:]"''<>]+$') then
    raise exception 'bad_gif';
  end if;
  -- cruzar uma obra com ela mesma não é cruzar
  if v_cross is not null and v_cross ->> 'media_type' = v_media and v_cross ->> 'tmdb_id' = nullif(p_item ->> 'tmdb_id', '') then
    raise exception 'bad_cross';
  end if;
  if v_gif_after is not null then v_gif_after := least(greatest(v_gif_after, 1), 50); end if;
  if v_gif_w is not null then v_gif_w := least(greatest(v_gif_w, 1), 4000); end if;
  if v_gif_h is not null then v_gif_h := least(greatest(v_gif_h, 1), 4000); end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('director_transmission_number'));
    insert into director.transmissions (number, created_by)
    values (coalesce((select max(number) from director.transmissions where number > 0), 0) + 1, auth.uid())
    returning id into v_id;
  end if;

  select * into t from director.transmissions where id = v_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if t.status not in ('draft', 'failed') then
    raise exception 'locked';
  end if;

  update director.transmissions set
    headline = left(coalesce(p_item ->> 'headline', ''), 200),
    preview = left(coalesce(p_item ->> 'preview', ''), 300),
    body = left(coalesce(p_item ->> 'body', ''), 20000),
    media_type = v_media,
    tmdb_id = nullif(p_item ->> 'tmdb_id', '')::integer,
    title_name = left(nullif(p_item ->> 'title_name', ''), 200),
    title_year = nullif(p_item ->> 'title_year', '')::integer,
    poster_path = left(nullif(p_item ->> 'poster_path', ''), 120),
    backdrop_path = left(nullif(p_item ->> 'backdrop_path', ''), 120),
    oracle = v_oracle,
    question = left(coalesce(p_item ->> 'question', ''), 300),
    cta_label = left(coalesce(p_item ->> 'cta_label', ''), 160),
    subject = left(coalesce(p_item ->> 'subject', ''), 300),
    html_body = nullif(p_item ->> 'html_body', ''),
    text_body = left(nullif(p_item ->> 'text_body', ''), 40000),
    gif_url = case when p_item ? 'gif_url' then v_gif else gif_url end,
    gif_after = case when p_item ? 'gif_after' then v_gif_after else gif_after end,
    gif_caption = case when p_item ? 'gif_caption' then left(nullif(btrim(p_item ->> 'gif_caption'), ''), 200) else gif_caption end,
    gif_width = case when p_item ? 'gif_width' then v_gif_w else gif_width end,
    gif_height = case when p_item ? 'gif_height' then v_gif_h else gif_height end,
    sections = case when p_item ? 'sections' then v_sections else sections end,
    -- o carimbo de spoiler (03/12/2026): só quando o pedido traz a chave
    spoiler = case when p_item ? 'spoiler' then coalesce(p_item ->> 'spoiler', '') = 'true' else spoiler end,
    -- a segunda obra (04/12/2026): só quando o pedido traz a chave
    cross_work = case when p_item ? 'cross_work' then v_cross else cross_work end,
    status = 'draft',
    last_error = null,
    updated_at = now()
  where id = v_id
  returning * into t;

  return public.director_transmission_get(v_id);
end;
$$;

-- O arquivo: as edições que já saíram, da mais nova para a mais velha.
create or replace function public.get_jornal_index(p_before integer default null, p_limit integer default 24)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item order by x.number desc), '[]'::jsonb)
    from (
      select t.number, jsonb_build_object(
               'number', t.number,
               'headline', t.headline,
               'preview', t.preview,
               'media_type', t.media_type,
               'tmdb_id', t.tmdb_id,
               'title_name', t.title_name,
               'title_year', t.title_year,
               'poster_path', t.poster_path,
               'oracle', t.oracle,
               'published_at', director.jornal_published(t),
               'kinds', coalesce((select jsonb_agg(s ->> 'kind') from jsonb_array_elements(t.sections) s), '[]'::jsonb),
               'spoiler', t.spoiler,
               'cross_work', t.cross_work
             ) as item
        from director.transmissions t
       where director.jornal_published(t) is not null
         and (p_before is null or t.number < p_before)
       order by t.number desc
       limit least(greatest(coalesce(p_limit, 24), 1), 60)
    ) x;
$$;

-- Uma edição inteira (sem número: a última). Nunca o HTML do e-mail.
create or replace function public.get_jornal_edition(p_number integer default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'number', t.number,
           'headline', t.headline,
           'preview', t.preview,
           'body', t.body,
           'media_type', t.media_type,
           'tmdb_id', t.tmdb_id,
           'title_name', t.title_name,
           'title_year', t.title_year,
           'poster_path', t.poster_path,
           'backdrop_path', t.backdrop_path,
           'oracle', t.oracle,
           'question', t.question,
           'cta_label', t.cta_label,
           'gif_url', t.gif_url,
           'gif_after', t.gif_after,
           'gif_caption', t.gif_caption,
           'gif_width', t.gif_width,
           'gif_height', t.gif_height,
           'sections', t.sections,
           'spoiler', t.spoiler,
           'cross_work', t.cross_work,
           'refs', director.jornal_refs(t),
           'published_at', director.jornal_published(t),
           'prev', (select max(p.number) from director.transmissions p where p.number < t.number and director.jornal_published(p) is not null),
           'next', (select min(q.number) from director.transmissions q where q.number > t.number and director.jornal_published(q) is not null)
         )
    from director.transmissions t
   where director.jornal_published(t) is not null
     and (p_number is null or t.number = p_number)
   order by t.number desc
   limit 1;
$$;

-- O ingresso de quem lê: a relação da conta com a obra da edição (as chaves de
-- sempre) e, na transmissão cruzada, com a segunda ("cross").
create or replace function public.get_jornal_me(p_number integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  t director.transmissions;
  v_cross jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('v', 2, 'status', 'anon');
  end if;

  select * into t
    from director.transmissions x
   where x.number = p_number
     and director.jornal_published(x) is not null;
  if not found or t.media_type is null or t.tmdb_id is null then
    return jsonb_build_object('v', 2, 'status', 'no_title');
  end if;

  if t.cross_work is not null then
    v_cross := director.jornal_relation(v_uid, t.cross_work ->> 'media_type', (t.cross_work ->> 'tmdb_id')::integer);
  end if;

  return jsonb_build_object('v', 2, 'status', 'ok')
      || director.jornal_relation(v_uid, t.media_type, t.tmdb_id)
      || jsonb_build_object('cross', v_cross);
end;
$$;
