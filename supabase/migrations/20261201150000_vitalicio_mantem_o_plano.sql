-- 01/12/2026 — Quem tem o Premium Vitalício tem o plano Premium, sempre.
--
-- O que o Bruno viu: cinco contas com o vitalício (LucasSaci, Samir,
-- DomPaulete13, Gustavo e aninha) apareciam sem Premium em partes do site.
-- Bruno (01/12/2026, 11h14): "sim eu dei premium para aquelas contas através do
-- modal diretor se estão com alguma pendência é porque o modal diretor não deu
-- o premium de maneira 100%".
--
-- O que havia: nas cinco, profiles.lifetime_premium = true e
-- profiles.plan_type = 'free'. O banco as tratava como Premium
-- (is_premium_active olha o vitalício primeiro), mas a tela lê plan_type em
-- vários lugares: a coroa na lista de amigos e na ficha das personalidades, a
-- Resenha do Oráculo. Nenhuma das cinco está no Diário do Diretor: a marca do
-- vitalício já estava lá de antes (posta pelo console, sem o plano), e por isso
-- "Dar o vitalício" na Sala respondia "nada mudou" e o plano continuava grátis.
-- As nove contas que o Diretor deu pela Sala estão certas.
--
-- O conserto, em duas partes:
--   1. um gatilho em profiles: gravando uma linha com lifetime_premium = true,
--      o plano vai junto para 'premium', venha a gravação de onde vier (o
--      console, a sincronia antiga com user_tickets, update_user_plan…). Tirar
--      o vitalício continua igual: revoke_lifetime_premium desliga a marca e aí
--      o plano volta a seguir a assinatura.
--   2. as contas que já estavam assim passam para 'premium' (eram as cinco).
--
-- Nada é apagado. O gatilho se chama b_… para rodar depois da guarda das
-- colunas protegidas (a_guard_profile_protected_columns), que compara com a
-- linha antiga o que quem chamou pediu.

create or replace function public.keep_lifetime_plan()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $f$
begin
  if new.lifetime_premium is true and new.plan_type is distinct from 'premium' then
    new.plan_type := 'premium';
  end if;
  return new;
end;
$f$;

revoke all on function public.keep_lifetime_plan() from public, anon, authenticated;

drop trigger if exists b_keep_lifetime_plan on public.profiles;
create trigger b_keep_lifetime_plan
  before insert or update on public.profiles
  for each row execute function public.keep_lifetime_plan();

update public.profiles
   set plan_type = 'premium', updated_at = now()
 where lifetime_premium is true
   and plan_type is distinct from 'premium';
