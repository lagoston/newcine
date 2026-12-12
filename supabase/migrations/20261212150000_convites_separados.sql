-- Convites separados: o do Jackpot volta a dar fichas; os do Robô Pipoqueiro
-- e do Zima Blue são outros convites (12/12/2026).
--
-- Pedido do Bruno (12/12/2026, 11h44): "os convites dos amigos do jackpot
-- devem permancer dando 3 fichas para quem convida e para o convidado com
-- limite de tres. Os novos convites do robo pipoqueiro e do zima sao outros
-- convites, não é para mistura-los como foi feito".
--
-- Quem decide o tipo é o link: sem `premio`, é o convite do Jackpot (3 fichas
-- especiais para cada um, 3 convites por pessoa, como era até 11/12/2026);
-- com `premio=robo` ou `premio=zima`, é o convite do personagem (o personagem
-- para os dois, sem fichas e sem limite). O link guarda a escolha no cadastro
-- (invite_prize) e o banco lê de lá.
--
-- Na tabela, prize = null passa a ser o convite do Jackpot. Nenhum convite foi
-- aceito desde a troca de 11/12/2026, então ninguém perde nem ganha nada aqui.

alter table public.invite_redemptions alter column prize drop default, alter column prize drop not null;

-- os convites antigos eram todos do Jackpot (o 'robot' deles era só o valor padrão da coluna)
update public.invite_redemptions r
   set prize = null
 where r.prize is not null
   and r.created_at < coalesce((select s.invites_from from public.popcorn_settings s where s.id), now());

do $patch$
declare
  v_def text;
  v_new text;
begin
  -- jackpot_apply_invite: o fim do caminho do amigo
  v_def := pg_get_functiondef('public.jackpot_apply_invite(uuid, text)'::regprocedure);
  v_new := replace(v_def,
    $a$  -- 11/12/2026: sem fichas e sem limite; o robô vem de popcorn_has_robot
  perform pg_advisory_xact_lock(hashtext('invite:' || v_inviter::text));
  insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded, prize)
  values (p_invitee, v_inviter, v_code, false,
          -- 12/12/2026: o convite do Zima Blue dá o Zima Blue aos dois
          case when (select lower(raw_user_meta_data->>'invite_prize') from auth.users where id = p_invitee) = 'zima'
               then 'zima' else 'robot' end)
  on conflict (invitee_id) do nothing;
  if not found then
    return 'already';
  end if;
  return 'ok';$a$,
    $b$  -- 12/12/2026 (Bruno: "Os novos convites do robo pipoqueiro e do zima sao
  -- outros convites, não é para mistura-los"): o link diz qual convite é.
  perform pg_advisory_xact_lock(hashtext('invite:' || v_inviter::text));
  if (select lower(raw_user_meta_data->>'invite_prize') from auth.users where id = p_invitee) in ('robot', 'robo', 'zima') then
    -- o convite de um personagem: o personagem para os dois, sem fichas e sem limite
    insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded, prize)
    values (p_invitee, v_inviter, v_code, false,
            case when (select lower(raw_user_meta_data->>'invite_prize') from auth.users where id = p_invitee) = 'zima'
                 then 'zima' else 'robot' end)
    on conflict (invitee_id) do nothing;
    if not found then
      return 'already';
    end if;
    return 'ok';
  end if;

  -- o convite do Jackpot: 3 fichas especiais para cada um, 3 convites por pessoa
  if (select count(*) from invite_redemptions where inviter_id = v_inviter and inviter_rewarded) >= 3 then
    return 'limit';
  end if;
  insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded, prize)
  values (p_invitee, v_inviter, v_code, true, null)
  on conflict (invitee_id) do nothing;
  if not found then
    return 'already';
  end if;
  perform jackpot_wallet_row(p_invitee);
  update jackpot_wallets set special_tickets = special_tickets + 3, updated_at = now() where user_id = p_invitee;
  perform jackpot_wallet_row(v_inviter);
  update jackpot_wallets set special_tickets = special_tickets + 3, updated_at = now() where user_id = v_inviter;
  return 'ok';$b$);
  assert v_new <> v_def, 'jackpot_apply_invite: trecho do amigo não encontrado';
  execute v_new;

  -- redeem_invite: as fichas do convite do Jackpot voltam à resposta
  v_def := pg_get_functiondef('public.redeem_invite(text)'::regprocedure);
  v_new := replace(v_def,
    $a$    'reward', coalesce(v_campaign_reward, 0),
    'robot', v_campaign_reward is null,
    'prize', coalesce(v_prize, 'robot'),$a$,
    $b$    -- 12/12/2026: prize null = o convite do Jackpot (3 fichas)
    'reward', coalesce(v_campaign_reward, case when v_prize is null and v_status = 'ok' then 3 else 0 end),
    'robot', v_campaign_reward is null and v_prize is not null,
    'prize', v_prize,$b$);
  assert v_new <> v_def, 'redeem_invite: trecho da resposta não encontrado';
  execute v_new;

  -- get_invite_preview: sozinho, o código é o convite do Jackpot (o personagem vem do link)
  v_def := pg_get_functiondef('public.get_invite_preview(text)'::regprocedure);
  v_new := replace(v_def,
    $a$'reward', 0, 'robot', true)$a$,
    $b$'reward', 3)$b$);
  assert v_new <> v_def, 'get_invite_preview: trecho do amigo não encontrado';
  execute v_new;
end
$patch$;
