-- Check-up antes da Play Store (10/12/2026; claude/loja-android.md).
-- Só fecha brechas e arruma o que ficou para trás; nada do que o site usa muda
-- de comportamento.

-- 1. Catálogo: só o servidor escreve ---------------------------------------
-- movies e movie_genres_cache ainda aceitavam INSERT/UPDATE de qualquer pessoa
-- logada (políticas "true" da época do Bolt). O site só lê essas tabelas; quem
-- grava é o servidor (cache-title, seed-bot-titles), com a service role. Uma
-- pessoa mal-intencionada podia trocar o tipo (filme/série) de qualquer título
-- para todo mundo. No movie_cache as permissões já tinham saído; as políticas
-- que sobraram lá não serviam para nada e saem junto.

drop policy if exists "Only authenticated users can insert movies" on public.movies;
drop policy if exists "Only authenticated users can update movies" on public.movies;
drop policy if exists "Authenticated users can cache genres" on public.movie_genres_cache;
drop policy if exists "Authenticated users can insert to cache" on public.movie_cache;
drop policy if exists "Authenticated users can update cache" on public.movie_cache;

revoke insert, update, delete, truncate on public.movies from anon, authenticated;
revoke insert, update, delete, truncate on public.movie_genres_cache from anon, authenticated;
revoke insert, update, delete, truncate on public.movie_cache from anon, authenticated;

-- 2. Fotos de perfil ---------------------------------------------------------
-- O balde avatars aceitava qualquer arquivo de qualquer tamanho (havia um GIF
-- de 12 MB). O site manda WebP (ou o GIF/WebP animado do Premium, até 2 MB);
-- fotos antigas são JPEG e PNG. O limite vale só para envios novos.
update storage.buckets
   set file_size_limit = 3145728,
       allowed_mime_types = array['image/webp', 'image/gif', 'image/jpeg', 'image/png']
 where id = 'avatars';

-- A leitura das fotos é pelo endereço público (o balde é público e isso não
-- passa por política). A política de leitura só servia para LISTAR o balde, e
-- deixava qualquer visitante listar as pastas de todo mundo (o id de cada
-- conta). Agora cada pessoa lista só a própria pasta (o site precisa disso para
-- trocar e apagar a foto).
drop policy if exists "Avatar images are publicly accessible" on storage.objects;
drop policy if exists "Avatars: cada pessoa lista a própria pasta" on storage.objects;
create policy "Avatars: cada pessoa lista a própria pasta"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3. search_path fixo nas funções security definer que ainda não tinham ------
-- O mesmo caminho que elas já usavam (o padrão do banco: public, extensions),
-- agora preso na função, como pede o conselheiro de segurança do Supabase.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.proconfig is null
  loop
    execute format('alter function %s set search_path = public, extensions', f);
  end loop;
end $$;

-- 4. Excluir a conta com assinatura ainda renovando -------------------------
-- Antes a conta sumia e a assinatura do Stripe seguia cobrando, sem ninguém
-- para cancelar. Agora a exclusão pede para cancelar antes (no site: Premium →
-- Gerenciar assinatura); quem já cancelou (cancel_at_period_end) ou não tem
-- assinatura segue como antes. O resto da função é o da versão do banco
-- (md5 dd3dfac9a8b3d9d13708fa0493314cad), sem mudança.
create or replace function public.delete_user_account(user_id_param uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
BEGIN
IF auth.uid() IS DISTINCT FROM user_id_param THEN
RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
END IF;

-- 10/12/2026 (check-up da loja): assinatura que ainda renova trava a exclusão
IF EXISTS (
  SELECT 1
    FROM stripe_subscriptions s
    JOIN stripe_customers c ON c.customer_id = s.customer_id
   WHERE c.user_id = user_id_param
     AND c.deleted_at IS NULL
     AND s.deleted_at IS NULL
     AND s.status IN ('trialing', 'active', 'past_due', 'unpaid')
     AND NOT coalesce(s.cancel_at_period_end, false)
     AND (s.current_period_end IS NULL OR to_timestamp(s.current_period_end) > now() - interval '3 days')
) THEN
RETURN jsonb_build_object('success', false, 'error', 'active_subscription');
END IF;

DELETE FROM friend_indications
WHERE from_user_id = user_id_param OR to_user_id = user_id_param;

DELETE FROM friendships
WHERE requester_id = user_id_param OR addressee_id = user_id_param;

DELETE FROM follower_notifications_log
WHERE from_user_id = user_id_param OR to_user_id = user_id_param;

DELETE FROM list_movies
WHERE list_id IN (SELECT id FROM lists WHERE user_id = user_id_param);

DELETE FROM lists
WHERE user_id = user_id_param;

DELETE FROM reviews
WHERE user_id = user_id_param;

DELETE FROM user_movies
WHERE user_id = user_id_param;

DELETE FROM user_tickets
WHERE user_id = user_id_param;

DELETE FROM user_subcategory_responses
WHERE user_id = user_id_param;

DELETE FROM user_recommendation_history
WHERE user_id = user_id_param;

DELETE FROM watched_episodes
WHERE user_id = user_id_param;

DELETE FROM stripe_subscriptions
WHERE customer_id IN (SELECT customer_id FROM stripe_customers WHERE user_id = user_id_param);

DELETE FROM stripe_customers
WHERE user_id = user_id_param;

DELETE FROM profiles
WHERE id = user_id_param;

DELETE FROM auth.users
WHERE id = user_id_param;

RETURN jsonb_build_object('success', true);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$;

-- Só a própria pessoa logada (a função confere auth.uid()); visitante não.
revoke execute on function public.delete_user_account(uuid) from public, anon;
grant execute on function public.delete_user_account(uuid) to authenticated, service_role;

-- 5. O que fica de quem excluiu a conta -------------------------------------
-- Algumas tabelas guardam o id da pessoa sem ligação com a conta, e a linha
-- sobrava depois da exclusão (LGPD: os dados saem junto com a conta). Uma
-- rodada por dia apaga essas sobras. O contato das Transmissões só sai depois
-- que a rotina do Diretor já o tirou do Resend (removed_at preenchido); antes
-- disso ele é o que avisa o Resend de que a pessoa saiu.
create or replace function private.account_leftovers_cleanup()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_n integer;
begin
  delete from director.transmission_contacts x
   where x.removed_at is not null
     and not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('transmission_contacts', v_n);

  delete from curation.persona_before_sagas x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('persona_before_sagas', v_n);

  delete from public.mesa_cards x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('mesa_cards', v_n);

  delete from public.mesa_feedback x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('mesa_feedback', v_n);

  delete from public.mesa_vec_dirty x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('mesa_vec_dirty', v_n);

  delete from director.event_trial_actions x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('event_trial_actions', v_n);

  delete from director.event_trial_runs x
   where not exists (select 1 from auth.users u where u.id = x.user_id);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('event_trial_runs', v_n);

  return v_out;
end;
$$;

revoke all on function private.account_leftovers_cleanup() from public, anon, authenticated;

-- 02h43 de Brasília
select cron.schedule('account-leftovers-cleanup', '43 5 * * *', $cron$select private.account_leftovers_cleanup();$cron$);
