-- Jornal, as 3 recomendações da semana: o título sai das prateleiras que
-- combinam com o momento (12/12/2026).
--
-- No ensaio de get_jornal_week(), o momento "Natal" trouxe um terror: o
-- sorteio só dava mais chance a quem combinava, e a prateleira inteira
-- concorria. Agora cada momento sorteia só entre os humores do seu clima (ou
-- da sua festa, época ou estação), dentro do que a pessoa deixou ligado; se
-- ela desligou todos esses humores, valem os do momento.

create or replace function public.jornal_wx_fit_moods(p_key text, p_prefs text[])
returns text[]
language sql
stable
set search_path to 'public'
as $function$
  select case
    when t.moods is null or cardinality(t.moods) = 0 then p_prefs
    when p_prefs is null then t.moods
    when t.moods && p_prefs then array(select unnest(t.moods) intersect select unnest(p_prefs))
    else t.moods end
    from (select 1) one
    left join jornal_wx_tags t on t.key = p_key;
$function$;
revoke all on function public.jornal_wx_fit_moods(text, text[]) from public, anon, authenticated;

do $patch$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.get_jornal_week()'::regprocedure);
  v_new := replace(v_def,
    $a$          pr.moods, pr.oracles, pr.media,
          case when m ->> 'kind' = 'tag'$a$,
    $b$          jornal_wx_fit_moods(coalesce(m ->> 'climate', m ->> 'tag'), pr.moods), pr.oracles, pr.media,
          case when m ->> 'kind' = 'tag'$b$);
  assert v_new <> v_def, 'get_jornal_week: trecho do sorteio não encontrado';
  execute v_new;
end
$patch$;
