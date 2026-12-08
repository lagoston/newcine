-- Contas e origens, só para a Conta Diretor (08/12/2026).
--
-- Pedido do Bruno: "vamos remover \"90 membros na comunidade\" para que usuários
-- não tenham noção do tamanho do projeto, e adicionar esse dado apenas para a
-- conta diretor, bem como um histórico de criação de contas, e advindas de
-- origem definida, seja por convite de amigos, pelo link do instragram etc,
-- para conseguirmos traquear os desempenhos".
--
-- director_accounts_report(limite) devolve, para a tela /diretor/contas:
--   • members / bots / last7 / last30: quantas contas de gente (sem bots);
--   • sources: de onde vieram, com o total e os últimos 30 dias. A origem de
--     cada conta sai do que o cadastro gravou em raw_user_meta_data:
--       - 'porta:<palavra>' (a porta de um reel), com o origem_ref (ig-01,
--         ig-ads, tt-01, story, bio…);
--       - convite de amigo (invite_redemptions ou o invite_code do cadastro);
--       - 'site' com origem_ref: o cadastro normal de quem chegou por um link
--         com ?r= (o site guarda a primeira origem por 30 dias, desde 08/12);
--       - o resto: 'direto' (sem origem conhecida; todas as contas antigas);
--   • recent: as últimas contas (quando, @, origem, ref, quem convidou, se
--     confirmou o e-mail). Sem e-mail;
--   • doors: o funil de cada porta de reel por origem (chegaram, 1ª nota,
--     personagem, conta), de reel_door_events.
-- Só leitura; pede o papel de Diretor (director.require(1)). Só acrescenta.

create or replace function public.director_accounts_report(p_limit integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := director.require(1);
  v_limit integer := least(greatest(coalesce(p_limit, 60), 10), 300);
  v_result jsonb;
begin
  with base as (
    select u.id,
           u.created_at,
           u.email_confirmed_at is not null as confirmed,
           p.username,
           b.user_id is not null as bot,
           u.raw_user_meta_data ->> 'origem' as origem,
           nullif(btrim(u.raw_user_meta_data ->> 'origem_ref'), '') as ref,
           ir.inviter_id,
           (ir.invitee_id is not null or coalesce(u.raw_user_meta_data ->> 'invite_code', '') <> '') as invited
      from auth.users u
      left join public.profiles p on p.id = u.id
      left join public.bot_accounts b on b.user_id = u.id
      left join public.invite_redemptions ir on ir.invitee_id = u.id
  ),
  tagged as (
    select base.*,
           case
             when bot then 'bot'
             when origem like 'porta:%' then origem
             when invited then 'convite'
             when origem = 'site' and ref is not null then 'link'
             else 'direto'
           end as source
      from base
  )
  select jsonb_build_object(
    'v', 1,
    'members', (select count(*) from tagged where not bot),
    'bots', (select count(*) from tagged where bot),
    'last7', (select count(*) from tagged where not bot and created_at > now() - interval '7 days'),
    'last30', (select count(*) from tagged where not bot and created_at > now() - interval '30 days'),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('source', s.source, 'ref', s.ref, 'total', s.total, 'last30', s.last30)
                       order by s.total desc, s.source, s.ref)
        from (select source,
                     case when source in ('direto', 'convite') then null else ref end as ref,
                     count(*) as total,
                     count(*) filter (where created_at > now() - interval '30 days') as last30
                from tagged
               where not bot
               group by 1, 2) s
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
               'created_at', r.created_at,
               'username', r.username,
               'source', r.source,
               'ref', r.ref,
               'confirmed', r.confirmed,
               'inviter', r.inviter) order by r.created_at desc)
        from (select t.created_at, t.username, t.source, t.ref, t.confirmed, ip.username as inviter
                from tagged t
                left join public.profiles ip on ip.id = t.inviter_id
               where not t.bot
               order by t.created_at desc
               limit v_limit) r
    ), '[]'::jsonb),
    'doors', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', d.slug, 'ref', d.ref,
               'arrived', d.arrived, 'first_rating', d.first_rating,
               'persona', d.persona, 'saved', d.saved, 'last_at', d.last_at)
               order by d.last_at desc)
        from (select e.slug,
                     coalesce(e.ref, '') as ref,
                     count(*) filter (where e.step = 'arrived') as arrived,
                     count(*) filter (where e.step = 'first_rating') as first_rating,
                     count(*) filter (where e.step = 'persona') as persona,
                     count(*) filter (where e.step = 'saved') as saved,
                     max(e.created_at) as last_at
                from public.reel_door_events e
               group by 1, 2) d
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.director_accounts_report(integer) from public, anon;
grant execute on function public.director_accounts_report(integer) to authenticated;
