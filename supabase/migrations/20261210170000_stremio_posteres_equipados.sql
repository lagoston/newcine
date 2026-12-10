-- Add-on do Stremio: os pôsteres equipados (10/12/2026; claude/stremio.md).
--
-- Pedido do Bruno: "Já que controlamos os pôsteres, é possível colocar os
-- pôsteres equipados pelo usuário ganhos no poster jackpot?". Agora a fileira
-- mostra, em cada título, o pôster que a pessoa equipou no site:
--   • sem efeito: a própria arte do TMDB (poster_items.file_path);
--   • com efeito (holográfico, negativo, ultra vermelho, dourado): uma imagem
--     parada com o efeito "assado" pela função stremio (rota /art/<item>/<efeito>.jpg,
--     receita de supabase/functions/stremio/art.ts, a mesma do posterJackpot.css),
--     guardada no Storage (balde stremio-art). Na primeira vez o endereço é o da
--     função, que assa, guarda e anota em stremio_art; dali em diante a fileira
--     já aponta direto para o Storage.
-- Só a função assa, e só um pôster que alguém tem equipado com aquele efeito.

-- 1. O balde das imagens assadas (público: são pôsteres) --------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stremio-art', 'stremio-art', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- 2. O que já foi assado ------------------------------------------------------

create table if not exists public.stremio_art (
  item_id integer not null references public.poster_items (id) on delete cascade,
  effect text not null,
  path text not null,
  created_at timestamptz not null default now(),
  primary key (item_id, effect),
  constraint stremio_art_effect check (effect in ('holo', 'negative', 'ultra_red', 'gold'))
);

alter table public.stremio_art enable row level security;
-- sem política: só a função stremio lê e grava

comment on table public.stremio_art is
  'Add-on do Stremio (10/12/2026): os pôsteres do Poster Jackpot com o efeito assado numa imagem, no balde stremio-art.';

-- 3. O que a função precisa para assar ---------------------------------------
-- null = ninguém tem esse pôster equipado com esse efeito (não assa).
create or replace function public.stremio_art_source(p_item integer, p_effect text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'file_path', pi.file_path,
           'path', (select sa.path from public.stremio_art sa where sa.item_id = pi.id and sa.effect = p_effect)
         )
    from public.poster_items pi
   where pi.id = p_item
     and p_effect in ('holo', 'negative', 'ultra_red', 'gold')
     and nullif(pi.file_path, '') is not null
     and exists (
       select 1
         from public.user_poster_equips e
         join public.user_posters up
           on up.user_id = e.user_id and up.item_id = e.item_id and up.effect = e.effect and up.reset_at is null
        where e.item_id = pi.id and e.effect = p_effect and e.active
     );
$$;

revoke all on function public.stremio_art_source(integer, text) from public, anon, authenticated;
grant execute on function public.stremio_art_source(integer, text) to service_role;

-- 4. A fileira com o pôster equipado (o resto da função é o mesmo) -----------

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
      -- primeiro os 9 e 10, depois os 8, depois os 7; dentro de cada nota, a
      -- roleta do "Do oráculo para você" (quanto maior a previsão, mais perto
      -- do topo), que muda a cada dia e fica a mesma no dia inteiro, para o
      -- "ver mais" do Descobrir não repetir títulos
      select c.tmdb_id, c.predicted, c.mood,
             power(
               (('x' || substr(md5(v_uid::text || ':' || v_day || ':' || v_card || ':' || c.tmdb_id::text), 1, 8))::bit(32)::bigint + 1)::double precision / 4294967297.0,
               1.0 / greatest(power(c.mu - 6.0, 2), 0.25)
             ) as draw
        from cand c
        join public.title_external_ids x
          on x.tmdb_id = c.tmdb_id and x.media_type = v_media and x.imdb_id is not null
       where c.mood is not null
       order by least(c.predicted, 9) desc, draw desc, c.tmdb_id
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
           ) order by least(r.predicted, 9) desc, r.draw desc, r.tmdb_id), '[]'::jsonb)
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
               -- o pôster que a pessoa equipou (Poster Jackpot) ganha da capa comum;
               -- com efeito, a imagem assada pela função (stremio_art)
               'poster', case
                           when eq.file_path is null then 'https://image.tmdb.org/t/p/w342'
                             || coalesce(case when v_pt then nullif(mc.poster_path_pt, '') end, nullif(mc.poster_path, ''))
                           when eq.effect not in ('holo', 'negative', 'ultra_red', 'gold') then 'https://image.tmdb.org/t/p/w342' || eq.file_path
                           when sa.path is not null then 'https://hewixvcatnuqftalzmtg.supabase.co/storage/v1/object/public/stremio-art/' || sa.path
                           else 'https://cineoracle.com/stremio/addon/art/' || eq.item_id || '/' || eq.effect || '.jpg'
                         end,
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
        -- o mesmo pôster que get_equipped_posters devolve ao site
        left join lateral (
          select e.item_id, coalesce(e.effect, 'none') as effect, pi.file_path
            from public.user_poster_equips e
            join public.poster_items pi on pi.id = e.item_id
            join public.user_posters up
              on up.user_id = e.user_id and up.item_id = e.item_id and up.effect = e.effect and up.reset_at is null
           where e.user_id = v_uid and e.media_type = v_media and e.tmdb_id = x.tmdb_id and e.active
             and nullif(pi.file_path, '') is not null
           limit 1
        ) eq on true
        left join public.stremio_art sa
          on sa.item_id = eq.item_id and sa.effect = eq.effect
    ) m;

  return jsonb_build_object('metas', v_metas, 'fill', v_fill);
end;
$$;

revoke all on function public.stremio_catalog(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.stremio_catalog(text, text, text, text, integer) to service_role;
