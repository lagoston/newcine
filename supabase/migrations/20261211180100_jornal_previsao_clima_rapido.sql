-- O sorteio da Previsão da Semana recalculava a lista do Natal/Halloween para
-- cada título (2,9 s). As listas passam a ser lidas uma vez por sorteio (CTE
-- materializada). A migração 20261211180000 já traz a versão final; aqui só
-- ajusta um banco que tenha a primeira versão.
-- Desfazer: nada a desfazer além da migração 20261211180000.
do $do$
declare
  v_def text := pg_get_functiondef('public.jornal_wx_draw(uuid,text,text[],text[],text[],text[],text,text[],integer)'::regprocedure);
begin
  if v_def ~ '\), tg as \(' then
    v_def := replace(v_def, '), tg as (', '), tg as materialized (');
    v_def := replace(v_def, '), cl as (', '), cl as materialized (');
    execute v_def;
  end if;
end;
$do$;
revoke all on function public.jornal_wx_draw(uuid, text, text[], text[], text[], text[], text, text[], int) from public, anon, authenticated;
