-- O convite de amigo dá o robô pipoqueiro aos dois (11/12/2026).
--
-- Pedido do Bruno (11/12/2026, 20h03): "mudei de ideia quanto ao recebido do
-- convite ser 3 fichas para o amigo. Vamos dar sim o robô pipoqueiro, para os
-- dois [...] Só que pra equilibrar na balança, vamos deixar os convites muito
-- mais atrativos". Das opções, ele escolheu: "Os dois levam só o robô" (o
-- Zima Blue continua vindo com o 2º amigo de quem convida) e as 3 fichas
-- especiais "Saem para os dois".
--
--   • jackpot_apply_invite: o convite de amigo não credita mais fichas a
--     ninguém. Sem fichas, o limite de 3 convites por pessoa (que existia para
--     limitar as fichas, 18/11/2026) não tem mais o que limitar: todo amigo
--     novo fica registrado (inviter_rewarded = false: quem convidou não ganhou
--     fichas por ele) e ganha o robô. O convite de campanha (o QUERO do reel)
--     não muda.
--   • popcorn_has_robot: tem o robô quem trouxe um amigo novo ou quem entrou
--     pelo convite de alguém, de 11/12/2026 em diante (popcorn_settings.invites_from).
--   • get_invite_preview: o código vale mesmo depois de 3 amigos; 'reward' 0
--     e 'robot' true no convite de amigo.
--   • redeem_invite: 'reward' 0 e 'robot' true no convite de amigo.

create or replace function public.jackpot_apply_invite(p_invitee uuid, p_code text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_code text := lower(trim(coalesce(p_code, '')));
  v_inviter uuid;
  v_created timestamptz;
  v_campaign public.invite_campaigns%rowtype;
begin
  if p_invitee is null or v_code = '' then
    return 'no_code';
  end if;

  -- 08/12/2026: código de campanha (o QUERO do reel). Sem padrinho e sem
  -- limite de pessoas; uma vez por conta, só conta nova (7 dias), sem bot.
  select * into v_campaign from invite_campaigns where code = v_code;
  if found then
    if not v_campaign.active or public.is_hidden_account(p_invitee) then
      return 'invalid';
    end if;
    if exists (select 1 from invite_redemptions where invitee_id = p_invitee)
       or exists (select 1 from invite_campaign_redemptions where invitee_id = p_invitee) then
      return 'already';
    end if;
    if exists (select 1 from bot_accounts where user_id = p_invitee) then
      return 'bot';
    end if;
    select created_at into v_created from auth.users where id = p_invitee;
    if v_created is null or v_created < now() - interval '7 days' then
      return 'not_new';
    end if;
    if not exists (select 1 from profiles where id = p_invitee) then
      return 'no_profile';
    end if;
    insert into invite_campaign_redemptions (invitee_id, code, reward)
    values (p_invitee, v_code, v_campaign.reward)
    on conflict (invitee_id) do nothing;
    if not found then
      return 'already';
    end if;
    perform jackpot_wallet_row(p_invitee);
    update jackpot_wallets set special_tickets = special_tickets + v_campaign.reward, updated_at = now() where user_id = p_invitee;
    return 'ok';
  end if;

  select user_id into v_inviter from invite_codes where code = v_code;
  if v_inviter is null then
    return 'invalid';
  end if;
  -- conta diretor escondida (16/11/2026): o código dela vale como inexistente
  if public.is_hidden_account(v_inviter) or public.is_hidden_account(p_invitee) then
    return 'invalid';
  end if;
  if v_inviter = p_invitee then
    return 'self';
  end if;
  if exists (select 1 from invite_redemptions where invitee_id = p_invitee)
     or exists (select 1 from invite_campaign_redemptions where invitee_id = p_invitee) then
    return 'already';
  end if;
  if exists (select 1 from bot_accounts where user_id = p_invitee) then
    return 'bot';
  end if;
  select created_at into v_created from auth.users where id = p_invitee;
  if v_created is null or v_created < now() - interval '7 days' then
    return 'not_new';
  end if;
  if not exists (select 1 from profiles where id = p_invitee) then
    return 'no_profile';
  end if;

  -- 11/12/2026: sem fichas e sem limite; o robô vem de popcorn_has_robot
  perform pg_advisory_xact_lock(hashtext('invite:' || v_inviter::text));
  insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded)
  values (p_invitee, v_inviter, v_code, false)
  on conflict (invitee_id) do nothing;
  if not found then
    return 'already';
  end if;
  return 'ok';
end;
$function$;

create or replace function public.popcorn_has_robot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select popcorn_invites(p_uid) >= 1
      or (not public.is_director_user(p_uid)
          and exists (select 1 from invite_redemptions r join popcorn_settings s on s.id
                       where s.invites_from is not null
                         and r.created_at >= s.invites_from
                         and r.invitee_id = p_uid));
$$;

create or replace function public.get_invite_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    -- 08/12/2026: código de campanha (o QUERO do reel)
    (select jsonb_build_object('username', 'CineOracle', 'avatar_url', null, 'reward', c.reward,
                               'campaign', true, 'label', c.label)
       from invite_campaigns c
      where c.code = lower(trim(p_code)) and c.active),
    -- 11/12/2026: o convite de amigo dá o robô pipoqueiro (sem fichas e sem limite de amigos)
    (select case when p.id is null then null
                 else jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url, 'reward', 0, 'robot', true) end
       from (select 1) one
       left join invite_codes ic on ic.code = lower(trim(p_code))
       left join profiles p on p.id = ic.user_id
                          and not public.is_hidden_account(ic.user_id))  -- conta diretor escondida (16/11/2026): código dela = inexistente
  );
$function$;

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
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select coalesce(nullif(trim(p_code), ''), raw_user_meta_data->>'invite_code') into v_code
    from auth.users where id = v_uid and email_confirmed_at is not null;
  v_status := jackpot_apply_invite(v_uid, v_code);
  select reward into v_campaign_reward from invite_campaign_redemptions where invitee_id = v_uid;
  return jsonb_build_object('status', v_status,
    'campaign', v_campaign_reward is not null,
    -- 11/12/2026: o convite de amigo não dá fichas; dá o robô pipoqueiro
    'reward', coalesce(v_campaign_reward, 0),
    'robot', v_campaign_reward is null,
    'inviter', case when v_status = 'ok' then
                 coalesce((select p.username from invite_redemptions r join profiles p on p.id = r.inviter_id where r.invitee_id = v_uid),
                          case when v_campaign_reward is not null then 'CineOracle' end)
               end);
end;
$function$;
