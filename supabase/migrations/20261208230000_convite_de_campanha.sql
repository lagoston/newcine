-- Convite de campanha: o QUERO do reel (08/12/2026).
--
-- Pedido do Bruno: o fim do reel diz "Link na bio, ou comenta QUERO que eu te
-- envio um convite especial". O convite de amigo não serve para isso: cada
-- conta tem 3 convites (18/11/2026), e o quarto amigo em diante não ganharia
-- nada. Aqui:
--   • invite_campaigns: códigos de campanha (o primeiro é 'quero'), sem limite
--     de pessoas. Quem cria a conta com um deles ganha `reward` fichas
--     especiais guardadas do Poster Jackpot (3), quando confirma o e-mail —
--     o mesmo caminho do convite de amigo (raw_user_meta_data.invite_code →
--     gatilho jackpot_invite_on_confirm → jackpot_apply_invite; redeem_invite
--     no login como segunda chance). Ninguém "convidou": não há fichas para
--     um padrinho;
--   • invite_campaign_redemptions: uma por conta. Quem já entrou por convite
--     de amigo não ganha de novo pela campanha, e vice-versa;
--   • get_invite_preview devolve, para um código de campanha, o aviso do
--     cadastro com username 'CineOracle' e campaign = true (o site antigo,
--     que só conhece username, mostra "CineOracle te convidou");
--   • redeem_invite devolve campaign e reward (e inviter 'CineOracle' na
--     campanha, para o aviso do site antigo não sair com o nome vazio);
--   • reel_doors ganha invite_code (a porta guarda o convite da campanha no
--     aparelho de quem chega) e demo_scene ('deck', a demo de sempre, ou
--     'site', o passeio pelo site para o fundo do reel QUERO);
--   • a porta cineoracle.com/quero: baralho → Persona → conta com o convite;
--   • director_accounts_report: a origem 'campanha:<código>' (quem usou o
--     link de campanha fora de uma porta).
-- Só acrescenta (tabelas, colunas, linhas) e troca funções mantendo os
-- mesmos argumentos.

create table if not exists public.invite_campaigns (
  code text primary key check (code ~ '^[a-z0-9]{2,16}$'),
  label text not null,
  reward integer not null default 3 check (reward between 0 and 10),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.invite_campaigns enable row level security;

create table if not exists public.invite_campaign_redemptions (
  invitee_id uuid primary key,
  code text not null references public.invite_campaigns (code),
  reward integer not null,
  created_at timestamptz not null default now()
);
alter table public.invite_campaign_redemptions enable row level security;
create index if not exists invite_campaign_redemptions_code_idx on public.invite_campaign_redemptions (code);

insert into public.invite_campaigns (code, label, reward)
values ('quero', 'Reel · QUERO', 3)
on conflict (code) do nothing;

-- o código pessoal novo nunca repete um código de campanha
create or replace function public.jackpot_new_invite_code()
 returns text
 language plpgsql
 set search_path to 'public'
as $function$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v text;
begin
  loop
    v := '';
    for i in 1..7 loop
      v := v || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from invite_codes where code = v)
          and not exists (select 1 from invite_campaigns where code = v);
  end loop;
  return v;
end;
$function$;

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
  v_rewarded boolean;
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
  -- conta diretor escondida (16/11/2026): o código dela vale como inexistente, e ela
  -- também não ganha fichas por convite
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

  -- 18/11/2026: 3 convites por pessoa, para sempre (antes: 10 a cada 30 dias)
  perform pg_advisory_xact_lock(hashtext('invite:' || v_inviter::text));
  if (select count(*) from invite_redemptions where inviter_id = v_inviter and inviter_rewarded) >= 3 then
    return 'limit';
  end if;
  v_rewarded := true;
  insert into invite_redemptions (invitee_id, inviter_id, code, inviter_rewarded)
  values (p_invitee, v_inviter, v_code, v_rewarded)
  on conflict (invitee_id) do nothing;
  if not found then
    return 'already';
  end if;

  perform jackpot_wallet_row(p_invitee);
  update jackpot_wallets set special_tickets = special_tickets + 3, updated_at = now() where user_id = p_invitee;
  if v_rewarded then
    perform jackpot_wallet_row(v_inviter);
    update jackpot_wallets set special_tickets = special_tickets + 3, updated_at = now() where user_id = v_inviter;
  end if;
  return 'ok';
end;
$function$;

create or replace function public.get_invite_preview(p_code text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(
    -- 08/12/2026: código de campanha (o QUERO do reel)
    (select jsonb_build_object('username', 'CineOracle', 'avatar_url', null, 'reward', c.reward,
                               'campaign', true, 'label', c.label)
       from invite_campaigns c
      where c.code = lower(trim(p_code)) and c.active),
    (select case when p.id is null then null
                 else jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url, 'reward', 3) end
       from (select 1) one
       left join invite_codes ic on ic.code = lower(trim(p_code))
       left join profiles p on p.id = ic.user_id
                          and (select count(*) from invite_redemptions r where r.inviter_id = ic.user_id and r.inviter_rewarded) < 3  -- 18/11/2026: os 3 convites acabaram = código sem efeito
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
    'reward', coalesce(v_campaign_reward, 3),
    'inviter', case when v_status = 'ok' then
                 coalesce((select p.username from invite_redemptions r join profiles p on p.id = r.inviter_id where r.invitee_id = v_uid),
                          case when v_campaign_reward is not null then 'CineOracle' end)
               end);
end;
$function$;

-- a porta leva o convite da campanha, e escolhe a cena da demonstração
alter table public.reel_doors add column if not exists invite_code text references public.invite_campaigns (code);
alter table public.reel_doors add column if not exists demo_scene text not null default 'deck';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reel_doors_demo_scene_check') then
    alter table public.reel_doors add constraint reel_doors_demo_scene_check check (demo_scene in ('deck', 'site'));
  end if;
end;
$$;

insert into public.reel_doors (slug, label, invite_code, demo_scene)
values ('quero', 'Convite especial', 'quero', 'site')
on conflict (slug) do nothing;

create or replace function public.get_reel_door(p_slug text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_door public.reel_doors%rowtype;
  v_title jsonb;
  v_deck jsonb;
begin
  select * into v_door
    from public.reel_doors d
   where d.slug = lower(trim(coalesce(p_slug, '')))
     and d.active;
  if not found then
    return null;
  end if;

  -- a obra do reel
  if v_door.tmdb_id is not null then
    select jsonb_build_object(
             'media_type', mc.media_type,
             'tmdb_id', mc.tmdb_id,
             'title_pt', mc.title_pt,
             'title_en', mc.title_en,
             'year', extract(year from mc.release_date)::int,
             'poster_path', mc.poster_path,
             'poster_path_pt', mc.poster_path_pt,
             'backdrop_path', mc.backdrop_path,
             'mood_key', (select min(pt.mood_key) from public.pool_titles pt
                           where pt.media_type = mc.media_type and pt.tmdb_id = mc.tmdb_id
                             and pt.mood_key <> 'random-surprise'))
      into v_title
      from public.movie_cache mc
     where mc.tmdb_id = v_door.tmdb_id
       and mc.media_type = v_door.media_type;
  end if;

  if v_door.deck is not null and jsonb_typeof(v_door.deck) = 'array' then
    -- o baralho escolhido à mão, na ordem guardada
    select coalesce(jsonb_agg(jsonb_build_object(
             'media_type', mc.media_type,
             'tmdb_id', mc.tmdb_id,
             'title_pt', mc.title_pt,
             'title_en', mc.title_en,
             'year', extract(year from mc.release_date)::int,
             'poster_path', mc.poster_path,
             'poster_path_pt', mc.poster_path_pt,
             'mood_key', (select min(pt.mood_key) from public.pool_titles pt
                           where pt.media_type = mc.media_type and pt.tmdb_id = mc.tmdb_id
                             and pt.mood_key <> 'random-surprise'))
           order by x.ord), '[]'::jsonb)
      into v_deck
      from jsonb_array_elements(v_door.deck) with ordinality x(e, ord)
      join public.movie_cache mc
        on mc.tmdb_id = case when (x.e ->> 'tmdb_id') ~ '^[0-9]{1,9}$' then (x.e ->> 'tmdb_id')::int end
       and mc.media_type = x.e ->> 'media_type'
     where not (mc.media_type is not distinct from v_door.media_type
                and mc.tmdb_id is not distinct from v_door.tmdb_id);
  else
    -- o baralho automático: os 3 títulos mais votados de cada uma das 9
    -- prateleiras, intercalados (a 1ª carta de cada prateleira, depois a 2ª…),
    -- para 10 notas já cobrirem 3 humores ou mais. Cada título conta uma vez.
    with shelf as (
      select distinct on (pt.media_type, pt.tmdb_id) pt.mood_key, pt.media_type, pt.tmdb_id
        from public.pool_titles pt
       where pt.mood_key <> 'random-surprise'
       order by pt.media_type, pt.tmdb_id, pt.mood_key
    ),
    ranked as (
      select s.mood_key, mc.media_type, mc.tmdb_id, mc.title_pt, mc.title_en,
             extract(year from mc.release_date)::int as year,
             mc.poster_path, mc.poster_path_pt,
             row_number() over (partition by s.mood_key
                                order by mc.vote_count desc nulls last, mc.tmdb_id) as rk
        from shelf s
        join public.movie_cache mc on mc.tmdb_id = s.tmdb_id and mc.media_type = s.media_type
       where mc.poster_path is not null
         and not (mc.media_type is not distinct from v_door.media_type
                  and mc.tmdb_id is not distinct from v_door.tmdb_id)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'media_type', r.media_type,
             'tmdb_id', r.tmdb_id,
             'title_pt', r.title_pt,
             'title_en', r.title_en,
             'year', r.year,
             'poster_path', r.poster_path,
             'poster_path_pt', r.poster_path_pt,
             'mood_key', r.mood_key)
           order by r.rk, m.sort_order), '[]'::jsonb)
      into v_deck
      from ranked r
      join public.cine_moods m on m.mood_key = r.mood_key
     where r.rk <= 3;
  end if;

  return jsonb_build_object(
    'slug', v_door.slug,
    'label', v_door.label,
    'title', v_title,
    'deck', coalesce(v_deck, '[]'::jsonb),
    -- 08/12/2026: o convite que a porta guarda (campanha) e a cena da demo
    'invite', v_door.invite_code,
    'demo', v_door.demo_scene
  );
end;
$function$;

-- Contas e origens: quem usou o link de campanha fora de uma porta aparece
-- como 'campanha:<código>' (antes da regra do convite de amigo).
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
           (ir.invitee_id is not null or coalesce(u.raw_user_meta_data ->> 'invite_code', '') <> '') as invited,
           coalesce(cr.code,
                    (select c.code from public.invite_campaigns c
                      where c.code = lower(btrim(coalesce(u.raw_user_meta_data ->> 'invite_code', ''))))) as campaign
      from auth.users u
      left join public.profiles p on p.id = u.id
      left join public.bot_accounts b on b.user_id = u.id
      left join public.invite_redemptions ir on ir.invitee_id = u.id
      left join public.invite_campaign_redemptions cr on cr.invitee_id = u.id
  ),
  tagged as (
    select base.*,
           case
             when bot then 'bot'
             when origem like 'porta:%' then origem
             when campaign is not null then 'campanha:' || campaign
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
