-- Fim dos "tickets" e limpeza dos resíduos (10/12/2026; claude/loja-android.md).
-- O Bruno: "Você citou algo sobre 'tickets' modal antigo, aposentado que deve
-- ser eliminado" e "Dados fantasma que achou 'sobrando' pode excluir".
--
-- Os tickets eram a moeda das primeiras funções do Oráculo (3 por dia no
-- grátis, 20 no Premium). Nada do site usa mais: nenhuma tela lê user_tickets
-- nem chama as funções; só as funções de borda predict-rating e
-- recommend-movie (aposentadas, desligadas no mesmo dia) ainda descontavam.
-- O banco seguia criando a linha de cada conta nova e copiando o plano para
-- lá. Saem a tabela, as 17 funções, os gatilhos e as duas visões; as três
-- funções que continuam (cadastro, ativação pelo Stripe e exclusão da conta)
-- perdem só o trecho dos tickets.
--
-- Também: as cópias e fotos antigas de curadoria, os crons de funções mortas,
-- e quatro brechas apontadas na auditoria dos agentes.

-- 1. Cadastro: o perfil continua igual; sai a linha de tickets -------------
-- (versão do banco, md5 280a59e278239de6d3e245efb800dda0)
create or replace function public.handle_new_user()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE
username_from_metadata text;
final_username          text;
avatar_from_metadata    text;
final_avatar_url        text;
avatar_pick             double precision;
BEGIN
username_from_metadata := (new.raw_user_meta_data->>'username')::text;

IF username_from_metadata IS NOT NULL AND length(username_from_metadata) > 0 THEN
final_username := username_from_metadata;
ELSIF new.email IS NOT NULL THEN
final_username := SPLIT_PART(new.email, '@', 1);
ELSE
final_username := 'user_' || substr(new.id::text, 1, 8);
END IF;

avatar_from_metadata := (new.raw_user_meta_data->>'avatar_url')::text;

IF avatar_from_metadata IS NOT NULL AND length(avatar_from_metadata) > 0 THEN
final_avatar_url := avatar_from_metadata;
ELSE
-- Sem avatar vindo do provedor (cadastro por email/senha, ou OAuth sem
-- foto) — sorteia um dos 3 avatares padrão (sapo 43%, raposa 40%,
-- cobra 17%) em vez de deixar null, que cairia no fallback de letra
-- no frontend. Arquivos estáticos na raiz de public/ (confirmado com
-- o usuário — NÃO estão em public/assets/, apesar do padrão dos
-- outros assets do site).
avatar_pick := random();
IF avatar_pick < 0.43 THEN
final_avatar_url := '/avatar-sapo.webp';
ELSIF avatar_pick < 0.83 THEN
final_avatar_url := '/avatar-raposa.webp';
ELSE
final_avatar_url := '/avatar-cobra.webp';
END IF;
END IF;

INSERT INTO public.profiles (id, username, avatar_url, bio, created_at, updated_at, plan_type, avatar_frame, banner, active_tag)
VALUES (
new.id,
final_username,
final_avatar_url,
NULL,
now(),
now(),
'free',
'',
'',
NULL
)
ON CONFLICT (id) DO NOTHING;

RETURN new;
EXCEPTION WHEN OTHERS THEN
RAISE LOG 'Error in handle_new_user: %', SQLERRM;
RETURN new;
END;
$function$;

-- 2. Ativação pelo Stripe (o plano B do webhook e do checkout) ---------------
-- (versão do banco, md5 375093e91d92201670bb13fc805fd2c4, sem os tickets)
create or replace function public.activate_premium_for_stripe_customer(customer_id_param text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE
user_id_var uuid;
profile_rows_affected int;
BEGIN
SELECT user_id INTO user_id_var
FROM stripe_customers
WHERE customer_id = customer_id_param
AND deleted_at IS NULL;

IF user_id_var IS NULL THEN
RETURN jsonb_build_object(
'success', false,
'error', 'Customer not found: ' || customer_id_param
);
END IF;

UPDATE profiles
SET
plan_type = 'premium',
updated_at = now()
WHERE id = user_id_var;

GET DIAGNOSTICS profile_rows_affected = ROW_COUNT;

UPDATE stripe_subscriptions
SET
status = 'active',
updated_at = now()
WHERE customer_id = customer_id_param
AND (status IS NULL OR status <> 'active');

RETURN jsonb_build_object(
'success', true,
'user_id', user_id_var,
'profiles_affected', profile_rows_affected
);
END;
$function$;

-- 3. Exclusão da conta: a mesma de hoje cedo (checkup_loja), sem a linha dos
-- tickets.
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

-- 4. Gatilhos dos tickets ---------------------------------------------------
drop trigger if exists on_subscription_renewed on public.stripe_subscriptions;

-- Os dois em auth.users: se o banco não deixar tirar o gatilho (a tabela é do
-- Auth), a função vira um "não faz nada" e fica.
do $do$
begin
  begin
    drop trigger if exists init_tickets on auth.users;
  exception when insufficient_privilege then
    raise notice 'init_tickets ficou (sem permissão em auth.users)';
  end;
  begin
    drop trigger if exists on_auth_user_created_tickets on auth.users;
  exception when insufficient_privilege then
    raise notice 'on_auth_user_created_tickets ficou (sem permissão em auth.users)';
  end;

  if exists (select 1 from pg_trigger where tgfoid = 'public.init_user_tickets()'::regprocedure) then
    execute $f$create or replace function public.init_user_tickets() returns trigger
      language plpgsql security definer set search_path = public as $b$ begin return new; end; $b$ $f$;
  else
    drop function public.init_user_tickets();
  end if;
  if exists (select 1 from pg_trigger where tgfoid = 'public.initialize_user_tickets()'::regprocedure) then
    execute $f$create or replace function public.initialize_user_tickets() returns trigger
      language plpgsql security definer set search_path = public as $b$ begin return new; end; $b$ $f$;
  else
    drop function public.initialize_user_tickets();
  end if;
end $do$;

-- 5. Visões, funções e a tabela ---------------------------------------------
drop view if exists public.premium_users_status;
drop view if exists public.users_needing_reset;

drop function if exists public.handle_subscription_renewed();
drop function if exists public.sync_subscription_status();
drop function if exists public.check_and_reset_tickets(uuid);
drop function if exists public.create_user_tickets_safely(uuid);
drop function if exists public.decrement_user_ticket(uuid);
drop function if exists public.decrement_user_tickets(uuid, integer);
drop function if exists public.decrement_user_tickets_by_amount(uuid, integer);
drop function if exists public.deduct_tickets(uuid, integer);
drop function if exists public.get_tickets_info(uuid);
drop function if exists public.get_user_tickets(uuid);
drop function if exists public.refund_tickets(uuid, integer);
drop function if exists public.reset_weekly_tickets();
drop function if exists public.spend_tickets(uuid, integer);
drop function if exists public.diagnose_subscription_issues();
drop function if exists public.update_user_plan(uuid, text);
drop function if exists public.activate_premium_for_user(uuid);
drop function if exists public.refresh_premium_status_for_all_users();
drop function if exists public.get_next_daily_reset();

drop table if exists public.user_tickets;

-- 6. Cópias de segurança e fotos antigas de curadoria -----------------------
-- (nada no banco, no site nem nos crons lê estas tabelas; a área de trabalho
-- da curadoria — mood_kw, tv_kw, tv_scored, genre_prior, saga_selection — fica)
drop table if exists curation.title_oracle_comments_backup_1030;
drop table if exists public.recommendation_pools_backup_20261116;
drop table if exists public.spectrogram_backup_20260926;
drop table if exists public.game_tags_revoked_20261115;
drop table if exists curation.moved_to_cypher_1014;
drop table if exists curation.terror_x_1019;
drop table if exists curation.shelf_features_1013;
drop table if exists curation.persona_before_1013;
drop table if exists curation.shelf_candidates_1013;
drop table if exists curation.persona_before_sagas;

-- a rotina das sobras de contas excluídas sem a tabela que saiu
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

  -- as tentativas de login por nome e por IP (abaixo) não precisam passar de um dia
  delete from public.username_login_attempts where window_start < now() - interval '1 day';
  delete from private.login_ip_attempts where window_start < now() - interval '1 day';

  return v_out;
end;
$$;
revoke all on function private.account_leftovers_cleanup() from public, anon, authenticated;

-- 7. Crons de funções aposentadas ------------------------------------------
do $$
begin
  perform cron.unschedule(j.jobid) from cron.job j
   where j.jobname in ('refresh-tv-shows-biweekly', 'sync-trending-movies');
end $$;

-- 8. Achados da auditoria ----------------------------------------------------

-- 8a. Visões antigas aceitavam escrita (genre_rebalance_history escrevia por
-- cima da RLS). Visão aqui é só leitura.
revoke insert, update, delete, truncate on public.cache_effectiveness, public.genre_rebalance_history,
  public.missing_movies, public.public_profiles, public.stripe_user_orders, public.stripe_user_subscriptions
  from anon, authenticated;

-- 8b. Sussurro: além do que a migração anterior pôs (amigo, sem bloqueio,
-- tipo), a mensagem tem até 500 caracteres e vale o limite do dia (5, ou 20
-- no Premium), que até aqui só a tela conferia. E quem recebe só marca como
-- lido (as curtidas vão por toggle_whisper_like).
drop policy if exists "Users can create recommendations" on public.friend_indications;
create policy "Users can create recommendations"
  on public.friend_indications for insert to authenticated
  with check (
    (select auth.uid()) = from_user_id
    and to_user_id <> from_user_id
    and char_length(coalesce(message, '')) <= 500
    and not public.blocked_with_me(to_user_id)
    and (
      (type = 'movie'
        and public.are_friends(from_user_id, to_user_id)
        and (select count(*) from public.friend_indications s
              where s.from_user_id = (select auth.uid()) and s.type = 'movie'
                and s.created_at >= current_date)
            < public.get_user_indication_limit(from_user_id))
      or (type = 'friend_request' and exists (
            select 1 from public.friendships f
             where f.requester_id = from_user_id
               and f.addressee_id = to_user_id
               and f.status = 'pending'))
    )
  );
revoke update on public.friend_indications from anon, authenticated;
grant update (read) on public.friend_indications to authenticated;

-- 8c. A marca de "resenha do Oráculo" (e as tags que ela conta) é do Premium.
-- Antes qualquer conta podia gravar is_ai_generated = true direto na tabela.
create or replace function public.guard_ai_review_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_ai_generated is true
     and coalesce(auth.role(), '') = 'authenticated'
     and (tg_op = 'INSERT' or old.is_ai_generated is distinct from true)
     and not public.is_premium_active(auth.uid()) then
    raise exception 'ai_review_requires_premium' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_ai_review_flag() from public, anon, authenticated;
drop trigger if exists guard_ai_review_flag on public.reviews;
create trigger guard_ai_review_flag
  before insert or update of is_ai_generated on public.reviews
  for each row execute function public.guard_ai_review_flag();

-- 8d. Entrar pelo nome: além do limite por nome (8 erros em 15 min), um
-- limite por endereço (30 erros em 15 min), contra quem testa uma senha comum
-- em todas as contas. (versão do banco, md5 839fb4c83fdaa3b74046126cb30bc6fc,
-- mais o limite por IP)
create table if not exists private.login_ip_attempts (
  ip text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now()
);
revoke all on private.login_ip_attempts from public, anon, authenticated;

create or replace function public.login_email_for_username(p_username text, p_password text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  -- o mesmo formato do cadastro (letras, números e _, de 3 a 20); um "@" na
  -- frente ("@DomPaulete13") também vale
  v_key text := lower(regexp_replace(btrim(coalesce(p_username, '')), '^@', ''));
  v_try record;
  v_row record;
  -- 10/12/2026: o endereço de quem tenta (o primeiro do x-forwarded-for)
  v_ip text := nullif(btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ''), ',', 1)), '');
  v_ip_try record;
begin
  if v_key !~ '^[a-z0-9_]{3,20}$' or coalesce(length(p_password), 0) = 0 or length(p_password) > 200 then
    return null;
  end if;

  if v_ip is not null then
    select failures, window_start into v_ip_try
    from private.login_ip_attempts
    where ip = v_ip;
    if found and v_ip_try.window_start > now() - interval '15 minutes' and v_ip_try.failures >= 30 then
      raise exception 'too_many_attempts' using errcode = 'P0001';
    end if;
  end if;

  select failures, window_start into v_try
  from public.username_login_attempts
  where username_key = v_key;
  if found and v_try.window_start > now() - interval '15 minutes' and v_try.failures >= 8 then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  -- o nome é único com maiúsculas e minúsculas; se um dia houver dois iguais
  -- sem elas, vale o que bate exatamente primeiro
  for v_row in
    select u.email, u.encrypted_password
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(p.username) = v_key
      and u.deleted_at is null
      and u.email is not null
      and coalesce(u.encrypted_password, '') <> ''
    order by (p.username = regexp_replace(btrim(p_username), '^@', '')) desc
    limit 2
  loop
    if extensions.crypt(p_password, v_row.encrypted_password) = v_row.encrypted_password then
      update public.username_login_attempts
      set failures = 0, window_start = now()
      where username_key = v_key;
      return v_row.email;
    end if;
  end loop;

  insert into public.username_login_attempts as a (username_key, failures, window_start)
  values (v_key, 1, now())
  on conflict (username_key) do update
    set failures = case when a.window_start <= now() - interval '15 minutes' then 1 else a.failures + 1 end,
        window_start = case when a.window_start <= now() - interval '15 minutes' then now() else a.window_start end;

  if v_ip is not null then
    insert into private.login_ip_attempts as a (ip, failures, window_start)
    values (v_ip, 1, now())
    on conflict (ip) do update
      set failures = case when a.window_start <= now() - interval '15 minutes' then 1 else a.failures + 1 end,
          window_start = case when a.window_start <= now() - interval '15 minutes' then now() else a.window_start end;
  end if;
  return null;
end;
$function$;

-- 9. Fotos de perfil órfãs ---------------------------------------------------
-- Arquivos do balde avatars que não são a foto de ninguém (nem citados num
-- cartão da Mesa), com mais de 2 dias. O banco não apaga arquivo do Storage:
-- a função de borda avatar-sweep pede esta lista e apaga pela API, toda
-- semana (o cron abaixo).
create or replace function public.avatar_orphans(p_limit integer default 500)
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select o.name
    from storage.objects o
   where o.bucket_id = 'avatars'
     and o.created_at < now() - interval '2 days'
     and not exists (select 1 from public.profiles p where position(o.name in coalesce(p.avatar_url, '')) > 0)
     and not exists (select 1 from public.mesa_cards m where position(o.name in coalesce(m.evidence::text, '')) > 0)
   order by o.created_at
   limit least(greatest(coalesce(p_limit, 500), 1), 1000);
$$;
revoke all on function public.avatar_orphans(integer) from public, anon, authenticated;
grant execute on function public.avatar_orphans(integer) to service_role;

create or replace function private.request_avatar_sweep()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  select net.http_post(
    url := 'https://hewixvcatnuqftalzmtg.supabase.co/functions/v1/avatar-sweep',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhld2l4dmNhdG51cWZ0YWx6bXRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDQ4MTY3NDMsImV4cCI6MjA2MDM5Mjc0M30.wK9jnuFFje_AtzqokWiuVYq2otYKW3rLPrIczw6ggFs',
      'x-internal-key', curation.internal_api_key()),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_id;
  return v_id;
end;
$$;
revoke all on function private.request_avatar_sweep() from public, anon, authenticated;

-- domingo, 03h17 de Brasília
select cron.schedule('avatar-sweep', '17 6 * * 0', $cron$select private.request_avatar_sweep();$cron$);
