-- Transmissões: um GIF entre os parágrafos (03/12/2026).
--
-- Pedido do Bruno (10h23): "para dar um 'flavor' a mais nas transmissões,
-- seria adicionar um espaço para introduzir Gifs entre parágrafos, não quero
-- abusar muito, apenas um gif de algum momento marcante da série que tenha
-- relação com a transmissão".
--
-- Um GIF por transmissão: o link (Giphy, Tenor ou outro endereço https de
-- imagem), depois de qual parágrafo ele entra, a legenda e o tamanho dele (a
-- tela mede ao abrir o link). O GIF não sobe para o Storage do Supabase: o
-- Cached Egress do plano grátis já passou do teto neste ciclo
-- (claude/cota-do-supabase.md); o e-mail busca a imagem onde ela já mora.
--
-- Só acréscimos: cinco colunas novas e as duas funções que leem e gravam a
-- transmissão, a partir da definição da 20261203130000 (a mesma do banco).
-- Salvar sem os campos do GIF (um site antigo) não mexe no GIF.

alter table director.transmissions add column if not exists gif_url text;
alter table director.transmissions add column if not exists gif_after integer;
alter table director.transmissions add column if not exists gif_caption text;
alter table director.transmissions add column if not exists gif_width integer;
alter table director.transmissions add column if not exists gif_height integer;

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
    'gif_height', t.gif_height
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
    status = 'draft',
    last_error = null,
    updated_at = now()
  where id = v_id
  returning * into t;

  return public.director_transmission_get(v_id);
end;
$$;
