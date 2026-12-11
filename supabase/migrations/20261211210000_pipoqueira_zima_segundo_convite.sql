-- O Zima Blue vem com o segundo convite novo (11/12/2026).
--
-- Pedido do Bruno (11/12/2026, 19h44): "Eu achei que tinha resolvido que o
-- robô pipoqueiro ganho, o Zima blue precisaria de um NOVO convite, e não um
-- convite leva os dois."
--
-- O primeiro amigo novo que entra pelo convite (depois de
-- popcorn_settings.invites_from) traz o robô pipoqueiro; o segundo, o Zima
-- Blue. Quem conta é quem convida (popcorn_invites, desde os ajustes do
-- estudo da economia); o amigo fica com as 3 fichas especiais do Jackpot.
--
-- No painel da Conta Diretor, "Amigos trazidos" vai de 0 a 2 (antes, 0 ou 1).

alter table public.popcorn_players
  drop constraint popcorn_players_test_friends_check,
  add constraint popcorn_players_test_friends_check check (test_friends between 0 and 2);

create or replace function public.popcorn_has_zima(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select popcorn_invites(p_uid) >= 2;
$$;

do $do$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.popcorn_test(text,integer)'::regprocedure);
  v_new := replace(v_def,
    'update popcorn_players set test_friends = case when coalesce(p_n, 1) >= 1 then 1 else 0 end, updated_at = now() where user_id = v_uid;',
    'update popcorn_players set test_friends = greatest(0, least(2, coalesce(p_n, 1))), updated_at = now() where user_id = v_uid;');
  if v_new = v_def then
    raise exception 'popcorn_test mudou';
  end if;
  execute v_new;
end;
$do$;
