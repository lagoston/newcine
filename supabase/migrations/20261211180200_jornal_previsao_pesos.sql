-- Previsão da Semana: pesos do sorteio. Festas e épocas combinam forte pela
-- palavra-chave ou pela lista (×3) e leve só pelo humor (×1,5); no título extra
-- o clima pesa mais que tudo. A migração 20261211180000 já traz esta versão.
-- Desfazer: nada a desfazer além da migração 20261211180000.

-- Sorteio ponderado sem repetição (chave = -ln(u)/peso, menores primeiro).
-- Um atributo (estação, época, festa) combina "forte" pela palavra-chave ou
-- pela lista do Natal/Halloween (×3) e "leve" só pelo humor (×1,5). A tela
-- mostra os fortes e, na estação, também o humor.
-- p_climate null: peso dos sete. Com clima: peso do título extra, em que o
-- clima pesa mais que tudo (humor +6, palavra-chave +10).
create or replace function public.jornal_wx_draw(p_uid uuid, p_seed text, p_moods text[], p_oracles text[],
  p_media text[], p_tags text[], p_climate text, p_exclude text[], p_n int)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  with sel as (
    select p.tmdb_id, p.media_type,
           array_agg(distinct p.mood_key) as moods,
           array_agg(distinct p.card_type) as oracles
      from pool_titles p
     where p.mood_key in (select mood_key from cine_moods)
       and (p_moods is null or p.mood_key = any(p_moods))
       and (p_oracles is null or p.card_type = any(p_oracles))
       and (p_media is null or p.media_type = any(p_media))
     group by p.tmdb_id, p.media_type
  ), tg as materialized (
    select t.key, t.kind, t.moods, t.keywords,
           case when t.event_id is null then '{}'::int[] else (
             select coalesce(array_agg(distinct v::text::int), '{}')
               from seasonal_events se,
                    lateral (select jsonb_path_query(coalesce(se.movie_ids, '[]'), '$[*]') as v
                             union all
                             select jsonb_path_query(coalesce(se.movie_lists, '[]'), '$[*][*]')) z
              where se.id = t.event_id and jsonb_typeof(z.v) = 'number') end as ev
      from jornal_wx_tags t
     where t.key = any(coalesce(p_tags, '{}'))
  ), cl as materialized (
    select moods, keywords from jornal_wx_tags where key = p_climate and kind = 'climate'
  ), cand as (
    select s.tmdb_id, s.media_type, s.moods, s.oracles,
           mc.title_pt, mc.title_en, mc.poster_path, mc.poster_path_pt, extract(year from mc.release_date)::int as yr,
           array(select (e ->> 'id')::int
                   from jsonb_array_elements(case when jsonb_typeof(mc.keywords) = 'array' then mc.keywords else '[]' end) e
                  where e ->> 'id' ~ '^[0-9]+$') as kw
      from sel s
      join movie_cache mc on mc.tmdb_id = s.tmdb_id and mc.media_type = s.media_type
     where (s.tmdb_id::text || ':' || s.media_type) <> all(coalesce(p_exclude, '{}'))
       and not exists (select 1 from user_movies um
                        where um.user_id = p_uid and um.movie_id = s.tmdb_id and um.media_type = s.media_type
                          and um.rating is not null)
  ), scored as (
    select c.*,
           array(select tg.key from tg
                  where tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev))) as strong,
           array(select tg.key from tg
                  where tg.moods && c.moods
                    and not (tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev)))) as soft,
           array(select tg.key from tg
                  where tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev))
                     or (tg.kind = 'season' and tg.moods && c.moods)) as shown,
           coalesce((select cl.moods && c.moods from cl), false) as cl_mood,
           coalesce((select cl.keywords && c.kw from cl), false) as cl_kw
      from cand c
  ), weighted as (
    select s.*,
           case when p_climate is null
                then power(3::float8, cardinality(s.strong)) * power(1.5::float8, cardinality(s.soft))
                else 1 + 6 * (s.cl_mood)::int + 10 * (s.cl_kw)::int + 2 * cardinality(s.strong)
                       + 0.5 * cardinality(s.soft) end as w,
           ((hashtextextended(p_seed || ':' || s.tmdb_id || ':' || s.media_type, 0) & 9007199254740991)::float8 + 0.5)
             / 9007199254740992.0 as u
      from scored s
  ), chosen as (
    select w.*, -ln(w.u) / w.w as k from weighted w order by k limit greatest(p_n, 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.tmdb_id, 'mt', c.media_type, 'tp', c.title_pt, 'te', c.title_en,
           'pp', c.poster_path, 'ppt', c.poster_path_pt, 'y', c.yr,
           'mood', (select m.mood_key from cine_moods m
                     where m.mood_key = any(c.moods)
                     order by (p_climate is not null and m.mood_key = any(coalesce((select cl.moods from cl), '{}'))) desc,
                              m.sort_order
                     limit 1),
           'oracle', (select o from unnest(c.oracles) o order by array_position(array['bogart','fincher','cypher'], o) limit 1),
           'tags', to_jsonb(c.shown),
           'climate', c.cl_mood or c.cl_kw
         ) order by c.k), '[]')
    from chosen c;
$function$;
revoke all on function public.jornal_wx_draw(uuid, text, text[], text[], text[], text[], text, text[], int) from public, anon, authenticated;
