-- 30/11/2026 — A Biblioteca dos Oráculos (a Mesa): as três correções do QA na
-- construção do catálogo, que esperavam a aprovação do Bruno desde 05/11
-- ("Aplique a correção mesa upkeep", 30/11/2026). Precisavam entrar antes de
-- 01/12: a ficha "Natal" lê direto os encaixes que elas corrigem.
--
-- O que muda em mesa_build_titles(), no passo 4 (encaixe título × ocasião):
--   M3  "season": a época aplica as exclusões da própria linha. No Natal
--       (exclude_flags {heavy}, exclude_moods {dark-and-scary, drug-trip}) não
--       entram mais A Caça, Elle, Terrifier 3, Noite do Terror…
--   m9  "hallo": o Halloween respeita os vetos −1 de "susto" e tira os pesados
--       (A Serbian Film, Salò, Nekromantik, Holocausto Canibal).
--   M5  "plus": os +1 curados respeitam a idade máxima e as marcas excluídas
--       da ocasião. Em "Domingo em família" saem Wandinha, Big Time Rush,
--       Enola Holmes 3 e Os Goldbergs.
--
-- POR QUE NÃO É O ARQUIVO QUE ESTAVA EM supabase/pending/
-- (20261105145000_mesa_upkeep_fixes.sql): ele trazia a função INTEIRA, copiada
-- da versão de 05/11. Em 18/11 (Protocolo Reborn, onda 2 do banco,
-- 20261118180200_mesa_acervo_e_construcao.sql) a função passou a gravar só o
-- que muda. Aplicar o arquivo antigo desfaria isso (voltaria a reescrever ~30
-- mil linhas toda noite). Aqui as mesmas três condições entram na definição
-- que ESTÁ no banco, pelo padrão da casa: definição vinda do banco, troca de
-- trechos conferidos. O arquivo antigo saiu de supabase/pending/.
--
-- A função continua apagando linhas como antes (sempre com WHERE, só em
-- tabelas mesa_*). Depois de aplicar: select public.mesa_build_titles();

create or replace function pg_temp.swap_n(p_def text, p_old text, p_new text, p_times integer, p_label text)
returns text
language plpgsql
as $f$
begin
  if (length(p_def) - length(replace(p_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '%: o trecho não aparece % vez(es)', p_label, p_times;
  end if;
  return replace(p_def, p_old, p_new);
end;
$f$;

do $do$
declare
  v_def text := pg_get_functiondef('public.mesa_build_titles()'::regprocedure);
begin
  if position('M3 (05/11/2026)' in v_def) > 0 then
    raise exception 'mesa_build_titles: as correções já estão aplicadas';
  end if;

  -- M3: a época
  v_def := pg_temp.swap_n(v_def,
$s$   where o.is_active and o.season_event is not null
  ),
$s$,
$s$   where o.is_active and o.season_event is not null
     -- M3 (05/11/2026): a época aplica as exclusões da própria linha, como a
     -- regra: no Natal (exclude_flags {heavy}, exclude_moods {dark-and-scary,
     -- drug-trip}) não entram mais A Caça, Elle, Terrifier 3, Noite do Terror…
     -- As exceções curadas (Gremlins) entram pelos +1 do "plus".
     and not (t.mood = any(o.exclude_moods))
     and not ('heavy' = any(o.exclude_flags) and t.heavy)
     and not ('heavy_family' = any(o.exclude_flags) and t.heavy_family)
     and not ('sad' = any(o.exclude_flags) and t.sad)
  ),
$s$, 1, 'mesa_build_titles season');

  -- m9: o Halloween
  v_def := pg_temp.swap_n(v_def,
$s$   where o.is_active and o.season_event = 'halloween'
  ),
$s$,
$s$   where o.is_active and o.season_event = 'halloween'
     -- m9 (05/11/2026): a regra de "susto" roda antes dos vetos −1 de "susto";
     -- sem isto A Serbian Film, Salò, Nekromantik e Holocausto Canibal entravam
     -- no Halloween. Os títulos pesados também ficam de fora.
     and not t.heavy
     and not exists (select 1 from public.mesa_occasion_overrides ov
                      where ov.occasion_key = 'susto' and ov.media_type = r.mt and ov.tmdb_id = r.id and ov.sign = -1)
  ),
$s$, 1, 'mesa_build_titles hallo');

  -- M5: os +1 curados
  v_def := pg_temp.swap_n(v_def,
$s$   where ov.sign = 1 and (o.media is null or t.media_type = o.media)
  ),
$s$,
$s$   where ov.sign = 1 and (o.media is null or t.media_type = o.media)
     -- M5 (05/11/2026): o +1 acrescenta, mas nunca passa por cima da segurança
     -- da ocasião: idade máxima e marcas excluídas (heavy, heavy_family, sad)
     -- valem também para ele. Em "Domingo em família" saem FNAF (heavy_family),
     -- Wandinha (16), Big Time Rush, Enola Holmes 3 e Os Goldbergs (14).
     -- O humor excluído (exclude_moods) é tom, não segurança: é justamente o
     -- que o +1 curado corrige (Goosebumps e A Hora do Arrepio, livres até 10
     -- anos, na família; Gremlins no Natal), e por isso não vale aqui.
     and (o.age_max is null or t.age is null or t.age <= o.age_max)
     and not ('heavy' = any(o.exclude_flags) and t.heavy)
     and not ('heavy_family' = any(o.exclude_flags) and t.heavy_family)
     and not ('sad' = any(o.exclude_flags) and t.sad)
  ),
$s$, 1, 'mesa_build_titles plus');

  execute v_def;
end;
$do$;
