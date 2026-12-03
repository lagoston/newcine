-- O jornal dos oráculos (03/12/2026): seções e a leitura no site.
--
-- Pedido do Bruno (13h25): "semana que vem, vamos fazer quase como o
-- jornalzinho mensal com as notícias do club penguin, quero botar a resenha
-- filosófica de uma obra, uma noticia da semana relevante, e talvez uma
-- homenagem a um falecido de relevancia, ou alguma outra coisa que posso
-- resolver fazer, algo inspirado no estilo do jornal The News. Ao lado do botão
-- das métricas mensais [...] vamos fazer um iconezinho com o jornal, onde vamos
-- lançar uma nova edição toda quinta feira (que posso deixar inclusive pré
-- engatilhadas através dos rascunhos".
--
-- Cada edição do jornal é uma Transmissão (o mesmo número): a resenha de uma
-- obra continua sendo a matéria principal e, além dela, até 6 seções:
--   news     Notícia da semana: título, texto, imagem (link), fonte (link);
--   tribute  Homenagem: nome, anos, foto (do TMDB), texto;
--   note     Extra (o que o Diretor quiser): título, texto, imagem ou GIF.
-- O e-mail continua saindo pelo Resend; no site, a edição aparece na hora em
-- que foi mandada ou agendada (agendar a quinta é "engatilhar").
--
-- Quem lê no site: qualquer conta logada (get_jornal_*), só o que já saiu:
-- estado enviada ou agendada, com a hora já passada. Nunca o HTML do e-mail, o
-- id do Resend, o número de pessoas nem o erro.
--
-- Só acréscimos: uma coluna, uma ajudante, três funções de leitura e as duas
-- que leem e gravam a transmissão (a partir da definição da 20261203140000, a
-- mesma do banco). Salvar sem "sections" (um site antigo) não mexe nas seções.

alter table director.transmissions add column if not exists sections jsonb not null default '[]'::jsonb;

-- Confere e limpa as seções que a tela mandou: até 6; cada uma com um tipo
-- conhecido, textos com limite e links só https (sem espaço, aspas ou < >).
create or replace function director.jornal_sections(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  v_out jsonb := '[]'::jsonb;
  v_kind text;
  v_url text;
  v_link text;
  n integer := 0;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 6 then
    raise exception 'bad_sections';
  end if;
  for s in select value from jsonb_array_elements(p) loop
    n := n + 1;
    v_kind := s ->> 'kind';
    if jsonb_typeof(s) <> 'object' or v_kind is null or v_kind not in ('news', 'tribute', 'note') then
      raise exception 'bad_sections';
    end if;
    v_url := nullif(btrim(coalesce(s ->> 'image_url', '')), '');
    v_link := nullif(btrim(coalesce(s ->> 'link_url', '')), '');
    if (v_url is not null and (length(v_url) > 600 or v_url !~ '^https://[^[:space:]"''<>]+$'))
       or (v_link is not null and (length(v_link) > 600 or v_link !~ '^https://[^[:space:]"''<>]+$')) then
      raise exception 'bad_link';
    end if;
    if length(coalesce(s ->> 'body', '')) > 8000 then
      raise exception 'too_long';
    end if;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'id', left(coalesce(nullif(s ->> 'id', ''), 's' || n), 40),
      'kind', v_kind,
      'title', left(coalesce(s ->> 'title', ''), 200),
      'body', coalesce(s ->> 'body', ''),
      'image_url', v_url,
      'image_w', case when (s ->> 'image_w') ~ '^[0-9]{1,4}$' then (s ->> 'image_w')::integer end,
      'image_h', case when (s ->> 'image_h') ~ '^[0-9]{1,4}$' then (s ->> 'image_h')::integer end,
      'caption', left(nullif(btrim(coalesce(s ->> 'caption', '')), ''), 200),
      'link_url', v_link,
      'link_label', left(nullif(btrim(coalesce(s ->> 'link_label', '')), ''), 80),
      'person_name', left(nullif(btrim(coalesce(s ->> 'person_name', '')), ''), 120),
      'person_years', left(nullif(btrim(coalesce(s ->> 'person_years', '')), ''), 40),
      'person_tmdb', case when (s ->> 'person_tmdb') ~ '^[0-9]{1,9}$' then (s ->> 'person_tmdb')::integer end
    )));
  end loop;
  return v_out;
end;
$$;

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
    'sections', t.sections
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
    status = 'draft',
    last_error = null,
    updated_at = now()
  where id = v_id
  returning * into t;

  return public.director_transmission_get(v_id);
end;
$$;

-- ------------------------------------------------------------- o site lê

-- Quando a edição "saiu": a hora agendada (ou a do envio, se saiu na hora).
create or replace function director.jornal_published(t director.transmissions)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when t.status in ('scheduled', 'sent') and coalesce(t.scheduled_for, t.sent_at) <= now()
              then coalesce(t.scheduled_for, t.sent_at) end;
$$;

-- A última edição (o ponto de "nova" no ícone da Home).
create or replace function public.get_jornal_latest()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('number', t.number, 'published_at', director.jornal_published(t))
    from director.transmissions t
   where director.jornal_published(t) is not null
   order by director.jornal_published(t) desc, t.number desc
   limit 1;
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
               'kinds', coalesce((select jsonb_agg(s ->> 'kind') from jsonb_array_elements(t.sections) s), '[]'::jsonb)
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

grant execute on function public.get_jornal_latest() to authenticated;
grant execute on function public.get_jornal_index(integer, integer) to authenticated;
grant execute on function public.get_jornal_edition(integer) to authenticated;
