-- O carimbo de spoiler e o ingresso de cada leitor (03/12/2026).
--
-- Pedido do Bruno (15h24): "Vamos adicionar um carimbo de "spoiler" ativável
-- se a edição for comprometedora em relação a obra. vamos fazer uma adaptação
-- para a versão e-mail e a versão que vai para o jornal do usuário no site. Na
-- versão do e-mail, a pergunta sempre será "Qual nota o Oráculo prevê para
-- você nesse filme?" e o botão "Ver a previsão no CineOracle →". No jornal do
-- site, vamos adaptar para ja entregar a nota prevista para o usuário, ou caso
-- o usuário ja tenha visto adaptar a pergunta e o botão para ele escrever uma
-- resenha, e caso ele ja tenha feito os dois adaptar também, e caso não tenha
-- previsão de nota adaptar também".
--
-- 1. director.transmissions.spoiler (desligado por padrão): o Diretor liga no
--    editor; o e-mail e a folha do jornal mostram o carimbo. Salvar sem
--    "spoiler" (um site antigo) não mexe nele.
-- 2. get_jornal_edition e get_jornal_index passam a devolver "spoiler".
-- 3. get_jornal_me(p_number): o ingresso de quem lê a edição no site. Só para
--    a própria conta (auth.uid()) e só de edição que já saiu: a nota que a
--    pessoa deu à obra (null = não viu; na Watchlist, listed = true), se ela já
--    escreveu resenha e, quando não viu, a previsão (a mesma do menu do título,
--    get_title_prediction; uma falha dela não derruba o resto).
--
-- A pergunta e o botão do e-mail ficaram fixos (a tela não manda mais os
-- campos); as colunas question e cta_label ficam como estão.
--
-- Só acréscimos: uma coluna, uma função nova e quatro refeitas a partir das
-- definições da 20261203160000 (as mesmas do banco).

alter table director.transmissions add column if not exists spoiler boolean not null default false;

create or replace function public.director_transmission_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  select * into t from director.transmissions where id = p_id;
  if not found then
    raise exception 'not_found';
  end if;
  return director.transmission_row(t) || jsonb_build_object(
    'preview', t.preview,
    'body', t.body,
    'backdrop_path', t.backdrop_path,
    'question', t.question,
    'cta_label', t.cta_label,
    'html_body', t.html_body,
    'text_body', t.text_body,
    'resend_broadcast_id', t.resend_broadcast_id,
    'gif_url', t.gif_url,
    'gif_after', t.gif_after,
    'gif_caption', t.gif_caption,
    'gif_width', t.gif_width,
    'gif_height', t.gif_height,
    'sections', t.sections,
    'spoiler', t.spoiler
  );
end;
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
               'spoiler', t.spoiler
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

-- O ingresso de quem lê: a relação da conta com a obra da edição.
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
  v_rating integer;
  v_listed boolean;
  v_reviewed boolean;
  v_prediction jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('v', 1, 'status', 'anon');
  end if;

  select * into t
    from director.transmissions x
   where x.number = p_number
     and director.jornal_published(x) is not null;
  if not found or t.media_type is null or t.tmdb_id is null then
    return jsonb_build_object('v', 1, 'status', 'no_title');
  end if;

  -- a nota (null com a linha = Watchlist; sem a linha = fora da biblioteca)
  select um.rating, true
    into v_rating, v_listed
    from public.user_movies um
   where um.user_id = v_uid and um.movie_id = t.tmdb_id and um.media_type = t.media_type
   limit 1;

  -- uma resenha por pessoa e obra (índice único); a do Oráculo, pedida por ela, também conta
  v_reviewed := exists (
    select 1 from public.reviews r
     where r.user_id = v_uid and r.movie_id = t.tmdb_id and r.media_type = t.media_type
  );

  if v_rating is null then
    begin
      v_prediction := public.get_title_prediction(t.tmdb_id, t.media_type);
    exception when others then
      v_prediction := null;  -- a previsão não derruba o ingresso
    end;
  end if;

  return jsonb_build_object(
    'v', 1,
    'status', 'ok',
    'media_type', t.media_type,
    'tmdb_id', t.tmdb_id,
    'rating', v_rating,
    'listed', coalesce(v_listed, false),
    'reviewed', v_reviewed,
    'prediction', v_prediction
  );
end;
$$;

grant execute on function public.get_jornal_me(integer) to authenticated;
