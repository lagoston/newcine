-- Cada convite libera o seu personagem, sem contar a ordem (12/12/2026).
--
-- Pedido do Bruno (12/12/2026, 22h58): "a abordagem de tratar como primeiro e
-- segundo amigo é uma lógica falha, porque o usuario ja pode ter convidado
-- amigos através do modal do jackpot. Apenas é mais um convite de amigos
-- qualquer que libera o robo em questão independente da ordem que foi feito,
-- se o zima for primeiro de tudo é zima pros dois primeiro".
--
--   • invite_redemptions.prize: 'robot' (o convite da pipoqueira e do Jackpot)
--     ou 'zima' (o convite do cartão do Zima Blue no aquário). O link do Zima
--     leva &premio=zima; o site guarda e manda no cadastro
--     (raw_user_meta_data.invite_prize). Sem isso, é o robô.
--   • popcorn_has_robot / popcorn_has_zima: tem o personagem quem convidou ou
--     quem entrou por um convite daquele personagem (de invites_from em
--     diante). A ordem dos amigos não conta mais.
--   • Conta Diretor: test_friends passa a ser 1 = robô, 2 = Zima Blue, 3 = os
--     dois (0 a 3). "Aceitar" no convite de teste liga só o personagem dele.
--   • redeem_invite devolve 'prize' (o aviso do primeiro login).
--
-- Até aqui nenhum amigo entrou pelo convite novo (0 registros desde
-- invites_from), então ninguém perde nada.
--
-- Desfazer: popcorn_has_zima = popcorn_invites(p_uid) >= 2; popcorn_has_robot
-- e jackpot_apply_invite como em 20261211220000; redeem_invite como em
-- 20261211220000; test_friends 0 a 2; drop column prize.

alter table public.invite_redemptions
  add column if not exists prize text not null default 'robot'
  constraint invite_redemptions_prize_check check (prize in ('robot', 'zima'));

alter table public.popcorn_players
  drop constraint popcorn_players_test_friends_check,
  add constraint popcorn_players_test_friends_check check (test_friends between 0 and 3);

-- o prêmio vem do cadastro (raw_user_meta_data.invite_prize)
do $do$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.jackpot_apply_invite(uuid,text)'::regprocedure);
  v_new := replace(v_def,
    E'insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded)\n  values (p_invitee, v_inviter, v_code, false)',
    E'insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded, prize)\n  values (p_invitee, v_inviter, v_code, false,\n          -- 12/12/2026: o convite do Zima Blue dá o Zima Blue aos dois\n          case when (select lower(raw_user_meta_data->>''invite_prize'') from auth.users where id = p_invitee) = ''zima''\n               then ''zima'' else ''robot'' end)');
  if v_new = v_def then
    raise exception 'jackpot_apply_invite mudou';
  end if;
  execute v_new;

  v_def := pg_get_functiondef('public.popcorn_test(text,integer)'::regprocedure);
  v_new := replace(replace(v_def,
    'update popcorn_players set test_friends = greatest(0, least(2, coalesce(p_n, 1))), updated_at = now() where user_id = v_uid;',
    'update popcorn_players set test_friends = greatest(0, least(3, coalesce(p_n, 1))), updated_at = now() where user_id = v_uid;'),
    'update popcorn_players set test_friends = greatest(test_friends, v_n), updated_at = now() where user_id = v_uid;',
    'update popcorn_players set test_friends = test_friends | v_n, updated_at = now() where user_id = v_uid;');
  if v_new = v_def or position('test_friends | v_n' in v_new) = 0 or position('least(3,' in v_new) = 0 then
    raise exception 'popcorn_test mudou';
  end if;
  execute v_new;
end;
$do$;

create or replace function public.popcorn_has_prize(p_uid uuid, p_prize text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select case when public.is_director_user(p_uid)
              then coalesce((select pl.test_friends::int from popcorn_players pl where pl.user_id = p_uid), 1)
                   & (case when p_prize = 'zima' then 2 else 1 end) <> 0
              else exists (select 1
                             from invite_redemptions r
                             join popcorn_settings s on s.id
                            where s.invites_from is not null
                              and r.created_at >= s.invites_from
                              and r.prize = p_prize
                              and (r.inviter_id = p_uid or r.invitee_id = p_uid)) end;
$$;

revoke all on function public.popcorn_has_prize(uuid, text) from public, anon, authenticated;

create or replace function public.popcorn_has_robot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select popcorn_has_prize(p_uid, 'robot');
$$;

create or replace function public.popcorn_has_zima(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select popcorn_has_prize(p_uid, 'zima');
$$;

create or replace function public.redeem_invite(p_code text default null::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_status text;
  v_campaign_reward integer;
  v_prize text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select coalesce(nullif(trim(p_code), ''), raw_user_meta_data->>'invite_code') into v_code
    from auth.users where id = v_uid and email_confirmed_at is not null;
  v_status := jackpot_apply_invite(v_uid, v_code);
  select reward into v_campaign_reward from invite_campaign_redemptions where invitee_id = v_uid;
  select prize into v_prize from invite_redemptions where invitee_id = v_uid;
  return jsonb_build_object('status', v_status,
    'campaign', v_campaign_reward is not null,
    -- 11/12/2026: o convite de amigo não dá fichas; dá o robô pipoqueiro
    'reward', coalesce(v_campaign_reward, 0),
    'robot', v_campaign_reward is null,
    -- 12/12/2026: ou o Zima Blue, se veio pelo convite dele
    'prize', coalesce(v_prize, 'robot'),
    'inviter', case when v_status = 'ok' then
                 coalesce((select p.username from invite_redemptions r join profiles p on p.id = r.inviter_id where r.invitee_id = v_uid),
                          case when v_campaign_reward is not null then 'CineOracle' end)
               end);
end;
$function$;
