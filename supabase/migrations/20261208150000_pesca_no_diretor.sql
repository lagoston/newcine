-- A lista de pesca na Sala do Diretor (08/12/2026).
--
-- Pedido do Bruno: "Quanto ao modal 'Diretor', preciso que adicione uma nova
-- função referente a um modal que estavamos preparando semanas atrás, um que
-- 'captava' filmes do 'popular agora' e deixava eles marinando até pegarem uma
-- nota confiável, e ficavam em uma pool para serem adicionados ou não as
-- prateleiras dos oráculos."
--
-- É a lista de pesca de 14/10/2026 (20261014010000_pesca.sql), que até hoje só
-- se via pelo painel do Supabase. Aqui entram:
--   1. o conserto do modelo de humor (curation.sugerir_humores), que tinha
--      ficado lento demais e derrubava a avaliação de todo dia;
--   2. três funções para a tela /diretor/pesca: ver a lista, pôr um título numa
--      prateleira e descartar (ou devolver) um título.
-- Só acréscimos: a tabela, as visões e as funções de 14/10 continuam como são.

-- ---------------------------------------------------------------------------
-- 1. O modelo de humor, com as mesmas contas e sem demorar
-- ---------------------------------------------------------------------------
-- O que aconteceu: a função comparava cada linha do cache do site (10 mil
-- títulos em dezembro) com a lista inteira das prateleiras, uma a uma, e depois
-- repetia a mesma varredura para cada título pedido. Passou de 2 minutos e era
-- cancelada; como ela roda dentro de pesca_avaliar(), a avaliação inteira era
-- desfeita toda madrugada: as notas e os votos continuavam sendo medidos, mas
-- nenhum título mudava de status (os "prontos" ficaram parados nos 9 de 14/10).
--
-- A conta é a mesma (Bayes ingênuo sobre palavras-chave, gêneros e diretor dos
-- títulos já curados; diretor pesa 2; característica vista em menos de 2
-- títulos de prateleira não conta; temperatura 3,5). Mudou só o caminho: as
-- características dos pedidos e as das prateleiras saem do cache pelo índice, e
-- a soma é feita de uma vez, por junção. Conferido em 08/12/2026: para os 226
-- títulos da pesca que estão no cache, 2,1 s; os três prontos que serviram de
-- amostra deram os mesmos humores e porcentagens gravados em outubro (um deles
-- com 2 pontos de diferença, porque as prateleiras cresceram desde então).
create or replace function curation.sugerir_humores(p_items jsonb)
returns table(tmdb_id integer, media_type text, humor text, pct integer, ordem integer)
language sql
stable
security definer
set search_path to 'public', 'curation'
as $function$
  with moods as (
    select unnest(array['mind-blowing', 'dark-and-scary', 'drug-trip', 'adventures', 'catharsis',
                        'adrenaline', 'romantic', 'family-time', 'laugh-out-loud']) mood
  ),
  -- cada título de prateleira com o humor dele
  lab as materialized (
    select distinct on (z.x::int, z.mt) z.x::int id, z.mt, rp.mood_key mood
    from public.recommendation_pools rp
    cross join lateral (
      select 'movie' mt, jsonb_array_elements_text(rp.movie_ids) x
      union all
      select 'tv', jsonb_array_elements_text(coalesce(rp.tv_ids, '[]'::jsonb))
    ) z
    where rp.mood_key <> 'random-surprise'
  ),
  want as materialized (
    select distinct (e ->> 'id')::int id, e ->> 'type' mt from jsonb_array_elements(p_items) e
  ),
  -- as características de cada título pedido
  wf as materialized (
    select w.id, w.mt, f.f
    from want w
    join public.movie_cache mc on mc.tmdb_id = w.id and mc.media_type = w.mt
    cross join lateral (
      select 'k:' || (k ->> 'id') f from jsonb_array_elements(coalesce(mc.keywords, '[]'::jsonb)) k
      union select 'g:' || (g ->> 'id') from jsonb_array_elements(coalesce(mc.genres_en, '[]'::jsonb)) g
      union select 'd:' || lower(mc.director) where coalesce(mc.director, '') <> ''
    ) f
  ),
  -- as características dos títulos de prateleira, já com o humor de cada um
  lf as materialized (
    select lab.mt, lab.mood, f.f
    from lab
    join public.movie_cache mc on mc.tmdb_id = lab.id and mc.media_type = lab.mt
    cross join lateral (
      select 'k:' || (k ->> 'id') f from jsonb_array_elements(coalesce(mc.keywords, '[]'::jsonb)) k
      union select 'g:' || (g ->> 'id') from jsonb_array_elements(coalesce(mc.genres_en, '[]'::jsonb)) g
      union select 'd:' || lower(mc.director) where coalesce(mc.director, '') <> ''
    ) f
  ),
  n as materialized (select mt, mood, count(*) nm from lab group by 1, 2),
  tot as materialized (select mt, sum(nm) t from n group by 1),
  -- quantos títulos de cada humor têm cada característica (só as que os pedidos têm)
  cnt as materialized (
    select lf.f, lf.mt, lf.mood, count(*) cfm
    from lf
    where (lf.f, lf.mt) in (select wf.f, wf.mt from wf)
    group by 1, 2, 3
  ),
  -- só conta a característica vista em 2 ou mais títulos de prateleira
  cf as materialized (select f, mt from cnt group by 1, 2 having sum(cfm) >= 2),
  wfm as materialized (
    select wf.id, wf.mt, wf.f, m.mood
    from wf
    join cf on cf.f = wf.f and cf.mt = wf.mt
    cross join moods m
  ),
  terms as materialized (
    select wfm.id, wfm.mt, wfm.mood,
           sum((case when wfm.f like 'd:%' then 2.0 else 1.0 end) * ln((coalesce(cnt.cfm, 0) + 0.5) / (n.nm + 1.0))) s
    from wfm
    join n on n.mt = wfm.mt and n.mood = wfm.mood
    left join cnt on cnt.f = wfm.f and cnt.mt = wfm.mt and cnt.mood = wfm.mood
    group by 1, 2, 3
  ),
  sc as (
    select w.id, w.mt, m.mood, ln((n.nm + 1.0) / (tot.t + 9)) + coalesce(t.s, 0) s
    from want w
    cross join moods m
    join n on n.mt = w.mt and n.mood = m.mood
    join tot on tot.mt = w.mt
    left join terms t on t.id = w.id and t.mt = w.mt and t.mood = m.mood
    where exists (select 1 from public.movie_cache mc where mc.tmdb_id = w.id and mc.media_type = w.mt)
  ),
  pr as (
    select id, mt, mood, exp((s - max(s) over (partition by id, mt)) / 3.5) e from sc
  ),
  rk as (
    select id, mt, mood, e / sum(e) over (partition by id, mt) p,
           row_number() over (partition by id, mt order by e desc) r
    from pr
  )
  select id, mt, mood, round(100 * p)::int, r::int from rk where r <= 3;
$function$;

-- ---------------------------------------------------------------------------
-- 2. A lista, para a tela do diretor
-- ---------------------------------------------------------------------------
-- Um status por vez (a lista "esquentando" passa de 400 títulos), com a
-- contagem de todos, uma busca pelo nome e o pôster de quem já está no cache.
-- Ordem: prontos pelos mais novos; esquentando pelos que têm mais votos (os
-- mais perto de assentar); o resto pela nota.
create or replace function public.director_pesca_list(p_status text default 'pronto', p_query text default null, p_limit integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := director.require(1);
  v_status text := coalesce(nullif(btrim(p_status), ''), 'pronto');
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := least(greatest(coalesce(p_limit, 60), 1), 200);
begin
  if v_status not in ('pronto', 'esquentando', 'abaixo', 'expirado', 'adicionado', 'descartado') then
    raise exception 'bad_args' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'status', v_status,
    'counts', coalesce((select jsonb_object_agg(z.status, z.n)
                          from (select p.status, count(*) n from public.pesca p group by p.status) z), '{}'::jsonb),
    'checked_at', (select max(p.checado_em) from public.pesca p),
    'total', (select count(*) from public.pesca p
               where p.status = v_status
                 and (v_q is null or p.titulo ilike '%' || v_q || '%' or p.titulo_original ilike '%' || v_q || '%')),
    'rows', coalesce((
      select jsonb_agg(x.j order by x.rn)
        from (
          select row_number() over (order by
                   case when v_status = 'pronto' then p.pronto_em end desc nulls last,
                   case when v_status = 'adicionado' then p.adicionado_em end desc nulls last,
                   case when v_status = 'esquentando' then p.votos end desc nulls last,
                   p.nota desc nulls last, p.tmdb_id) rn,
                 jsonb_build_object(
                   'id', p.tmdb_id, 'media', p.media_type,
                   'title', p.titulo, 'original', p.titulo_original, 'title_en', mc.title_en,
                   'released', p.lancamento, 'rating', p.nota, 'votes', p.votos,
                   'status', p.status, 'why', p.motivo,
                   'oracle', p.oraculo_sugerido, 'mood', p.humor_sugerido, 'moods', p.humores_sugeridos,
                   'source', p.origem, 'note', p.observacao,
                   'ready_at', p.pronto_em, 'added_at', p.adicionado_em,
                   'history', coalesce((
                     select jsonb_agg(h.v order by h.v ->> 'em')
                       from (select v from jsonb_array_elements(coalesce(p.historico, '[]'::jsonb)) v
                              order by v ->> 'em' desc limit 12) h), '[]'::jsonb),
                   'poster', coalesce(mc.poster_path_pt, mc.poster_path),
                   'in_db', mc.tmdb_id is not null) j
            from public.pesca p
            left join public.movie_cache mc on mc.tmdb_id = p.tmdb_id and mc.media_type = p.media_type
           where p.status = v_status
             and (v_q is null or p.titulo ilike '%' || v_q || '%' or p.titulo_original ilike '%' || v_q || '%')
           order by 1
           limit v_limit) x), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Pôr um título da lista numa prateleira
-- ---------------------------------------------------------------------------
-- Vai pelo mesmo caminho das Prateleiras dos oráculos (director_pool_add): o
-- código do app autenticador, o limite por hora, o diário e o desfazer são os
-- de lá. Aqui só se confere que o título é da lista e se marca "adicionado".
-- O título precisa estar no banco (a tela pede antes, como nas Prateleiras).
create or replace function public.director_pesca_add(p_media text, p_tmdb_id integer, p_card text, p_mood text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := director.require(2);
  r public.pesca%rowtype;
  v_res jsonb;
begin
  select * into r from public.pesca where tmdb_id = p_tmdb_id and media_type = p_media for update;
  if not found then
    raise exception 'not_in_pesca' using errcode = 'P0002';
  end if;
  -- entrou numa prateleira por outro caminho: só acerta a lista
  if exists (
    select 1 from public.recommendation_pools rp
     where rp.mood_key <> 'random-surprise'
       and (case when p_media = 'movie' then rp.movie_ids else coalesce(rp.tv_ids, '[]'::jsonb) end) @> to_jsonb(p_tmdb_id)
  ) then
    update public.pesca
       set status = 'adicionado', adicionado_em = coalesce(adicionado_em, now()), motivo = 'já está numa prateleira'
     where tmdb_id = p_tmdb_id and media_type = p_media;
    return jsonb_build_object('ok', true, 'changed', false, 'already', true);
  end if;
  v_res := public.director_pool_add(p_card, p_mood, p_media, p_tmdb_id, coalesce(nullif(btrim(p_reason), ''), 'lista de pesca'));
  update public.pesca
     set status = 'adicionado', adicionado_em = now(), humor_sugerido = p_mood, oraculo_sugerido = p_card,
         motivo = format('adicionado em %s · %s', p_card, p_mood)
   where tmdb_id = p_tmdb_id and media_type = p_media;
  return v_res;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Descartar um título, ou devolver um descartado à lista
-- ---------------------------------------------------------------------------
-- Nada é apagado: o título muda de status. Devolvido, ele volta a "esquentando"
-- e a avaliação da madrugada diz onde ele fica. As duas ações vão para o
-- diário (sem desfazer por lá: o desfazer é o botão de devolver).
create or replace function public.director_pesca_set(p_media text, p_tmdb_id integer, p_action text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := director.require(2);
  r public.pesca%rowtype;
  v_new text;
  v_why text;
  v_audit bigint;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if p_action is null or p_action not in ('discard', 'restore') then
    raise exception 'bad_args' using errcode = '22023';
  end if;
  perform director.rate('pesca.' || p_action, 120, interval '1 hour');
  select * into r from public.pesca where tmdb_id = p_tmdb_id and media_type = p_media for update;
  if not found then
    raise exception 'not_in_pesca' using errcode = 'P0002';
  end if;
  if p_action = 'discard' then
    if r.status in ('descartado', 'adicionado') then
      return jsonb_build_object('ok', true, 'changed', false, 'status', r.status);
    end if;
    v_new := 'descartado';
    v_why := coalesce(left(v_reason, 200), 'descartado na Sala do Diretor');
  else
    if r.status <> 'descartado' then
      return jsonb_build_object('ok', true, 'changed', false, 'status', r.status);
    end if;
    v_new := 'esquentando';
    v_why := 'devolvido à lista: volta a ser avaliado na próxima rodada';
  end if;
  update public.pesca set status = v_new, motivo = v_why where tmdb_id = p_tmdb_id and media_type = p_media;
  v_audit := director.log('pesca.' || p_action, 'pesca', p_media || ':' || p_tmdb_id,
    jsonb_build_object('status', r.status, 'motivo', r.motivo),
    jsonb_build_object('status', v_new, 'from', r.status, 'title', r.titulo),
    v_reason, false);
  return jsonb_build_object('ok', true, 'changed', true, 'status', v_new, 'audit_id', v_audit);
end;
$$;

revoke all on function public.director_pesca_list(text, text, integer) from public, anon;
revoke all on function public.director_pesca_add(text, integer, text, text, text) from public, anon;
revoke all on function public.director_pesca_set(text, integer, text, text) from public, anon;
grant execute on function public.director_pesca_list(text, text, integer) to authenticated;
grant execute on function public.director_pesca_add(text, integer, text, text, text) to authenticated;
grant execute on function public.director_pesca_set(text, integer, text, text) to authenticated;
