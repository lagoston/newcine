-- 01/12/2026 — As listas de filmes do Natal e do Halloween, inteiras de uma vez.
--
-- Pedido do Bruno (01/12/2026, 11h14): "Vamos atualizar as pools de filmes de
-- natal e halloween para que tenham todas as pools possiveis de uma vez só ao
-- invés de parcelarmos elas, inclusive verifique o que temos já e se seria
-- interessante adicionar mais coisas, principalmente obras que tenham 'natal' e
-- 'halloween' nas keywords."
--
-- Como era: cada festa tinha DUAS listas de 30 filmes em seasonal_events.
-- movie_lists, uma por edição (seasonal_event_list escolhe a lista pelo ano:
-- 2026 a primeira, 2027 a segunda, 2028 a primeira de novo…). Em cada ano só
-- metade dos filmes valia.
--
-- Como fica: UMA lista por festa, com tudo. As duas listas que já existiam (na
-- ordem em que estavam, a de 2026 primeiro) e, depois, os filmes do catálogo
-- (movie_cache) que têm a palavra-chave da festa no TMDB e não estavam em
-- nenhuma das duas. Os acréscimos foram escolhidos à mão entre os que têm a
-- palavra-chave: ficou de fora o que só passa perto da data (O Mágico de Oz,
-- Três Dias do Condor, O Exorcista…). Com uma lista só, seasonal_event_list
-- devolve a mesma para qualquer edição: nenhuma função muda.
--
-- Só acrescenta: todo filme que valia continua valendo (o Natal de 2026 está
-- no ar), nenhuma tag é tirada, e o aplicativo antigo só vê uma lista maior.
-- Rodar de novo não muda nada (o que já está na lista não entra duas vezes).
-- Entra só o que existe em movie_cache como filme com capa.

create or replace function pg_temp.whole_list(p_event text, p_extra int[])
returns jsonb
language sql
as $f$
  select jsonb_build_array(coalesce(jsonb_agg(q.id order by q.ord), '[]'::jsonb))
  from (
    select (x.value)::int as id, min(l.i * 1000 + x.i) as ord
    from public.seasonal_events se,
         jsonb_array_elements(se.movie_lists) with ordinality l(value, i),
         jsonb_array_elements(l.value) with ordinality x(value, i)
    where se.id = p_event
    group by 1
    union all
    select a.id, 1000000 + a.ord
    from unnest(p_extra) with ordinality a(id, ord)
    where not exists (
            select 1
            from public.seasonal_events se, jsonb_array_elements(se.movie_lists) l, jsonb_array_elements(l.value) x
            where se.id = p_event and (x.value)::int = a.id)
      and exists (
            select 1 from public.movie_cache mc
            where mc.tmdb_id = a.id and mc.media_type = 'movie' and mc.poster_path is not null)
  ) q;
$f$;

-- Natal: os que já são da casa (estão nas prateleiras) e, depois, os outros do catálogo.
update public.seasonal_events
   set movie_lists = pg_temp.whole_list('christmas', array[
         772, 9479, 364, 81188, 1573, 360920, 845781, 1005331, 615665, 5994, 51052, 13398, 9021, 13313,
         14645, 5961, 20334, 632856, 11520, 454467, 15400, 606117, 10722, 3529, 1001865, 645757, 909, 1034541,
         9714, 9279, 287903, 13673, 13767, 13377, 5375, 833097, 13382, 9656, 1097870, 27414, 13675, 419680,
         384682, 431530, 602211, 12193, 9043])
 where id = 'christmas';

-- Halloween: idem. (O evento também conta a prateleira Sombrio e Assustador inteira, em bonus_moods.)
update public.seasonal_events
   set movie_lists = pg_temp.whole_list('halloween', array[
         610253, 11281, 11357, 616820, 11675, 159824, 400155, 585083, 62214, 2758, 917496, 642885, 6435,
         13151, 13509, 945729, 974931, 663712, 590995, 15762, 2662,
         2082, 10676, 24150, 11442, 11361, 10987, 617505, 257445, 417384, 13353, 463821, 24924, 62213, 26515])
 where id = 'halloween';
