-- 11/12/2026 — Pipoqueira: o robô e o Zima Blue só com convites novos, para os dois.
--
-- Pedido do Bruno: "Os 3 convites de amigos do jackpot não valem para o robô
-- pipoqueiro e nem pro Zima blue, devem ser novos convites que dão pro usuário
-- e para o convidado os itens."
--
-- Antes, qualquer convite resgatado (de qualquer data, os mesmos que contam no
-- Jackpot) dava o robô e o Zima Blue a quem convidou. Agora só conta o convite
-- resgatado a partir de `popcorn_settings.invites_from` (a hora desta
-- migração), e ele vale para os dois lados: quem convidou e quem entrou pelo
-- convite. Os convites de antes continuam valendo para o Jackpot, como sempre.
--
-- popcorn_has_robot e popcorn_has_zima perguntam a popcorn_invites; a Conta
-- Diretor continua com o "Amigo trazido" do painel de teste.

alter table public.popcorn_settings add column if not exists invites_from timestamptz;

update public.popcorn_settings set invites_from = now(), updated_at = now() where id and invites_from is null;

create or replace function public.popcorn_invites(p_uid uuid)
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when public.is_director_user(p_uid)
              then coalesce((select pl.test_friends::int from popcorn_players pl where pl.user_id = p_uid), 1)
              else (select count(*)::int
                      from invite_redemptions r
                      join popcorn_settings s on s.id
                     where s.invites_from is not null
                       and r.created_at >= s.invites_from
                       and (r.inviter_id = p_uid or r.invitee_id = p_uid)) end;
$function$;
