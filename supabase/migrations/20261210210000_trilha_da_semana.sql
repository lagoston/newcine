-- A trilha da semana no Poster Jackpot, no lugar da ficha semanal do Premium
-- (10/12/2026; claude/poster-jackpot.md, "A trilha da semana").
--
-- O Bruno: "Vamos desvincular o premium do jogo, para não envolver dinheiro.
-- Para isso a ficha especial semanal do premium vai deixar de existir, e no
-- lugar vamos implantar um 'calendário' (que não deve aparecer por inteiro por
-- ser muita informação, talvez uma trilha da semana) que 7 dias de login diário
-- dá a ficha especial no sétimo ao invés da básica, e libera a trilha da semana
-- 2 que dá 2 fichas especiais, semana 3 dá 3 fichas especiais e semana 4 dá uma
-- ficha lendária."
--
-- Como ficou:
-- • O "login diário" é a ficha grátis do dia (o balão da porta do Jackpot), a
--   mesma de sempre: pegar a ficha do dia anda um passo na trilha.
-- • Dias 1 a 6: a ficha comum de sempre. Dia 7: no lugar dela, o prêmio da
--   semana: semana 1 → 1 especial; 2 → 2 especiais; 3 → 3 especiais;
--   4 → 1 ficha lendária. Completar a semana libera a seguinte; depois da 4ª,
--   volta para a 1ª.
-- • Um dia sem pegar a ficha recomeça a semana atual do dia 1 (a semana já
--   liberada continua liberada).
-- • Na estreia, quem vinha pegando a ficha todo dia entra na semana 1 com os
--   dias seguidos que já tem (até 6: o 7º passo é a próxima ficha).
-- • O Premium não muda mais nada no Jackpot: get_jackpot_state, jackpot_pull e
--   jackpot_pull_legend deixam de chamar is_premium_active.

-- 1. A trilha de cada conta ---------------------------------------------------
create table if not exists public.jackpot_login_trail (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  week smallint not null default 1 check (week between 1 and 4),
  -- dias já feitos na semana atual (0 a 6; o 7º paga e passa de semana)
  day smallint not null default 0 check (day between 0 and 6),
  last_day date,
  updated_at timestamptz not null default now()
);
alter table public.jackpot_login_trail enable row level security;
revoke all on table public.jackpot_login_trail from anon, authenticated;

-- 2. O prêmio do 7º dia de cada semana ----------------------------------------
create or replace function public.jackpot_trail_prize(p_week integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case p_week
    when 2 then jsonb_build_object('kind', 'special', 'amount', 2)
    when 3 then jsonb_build_object('kind', 'special', 'amount', 3)
    when 4 then jsonb_build_object('kind', 'legend', 'amount', 1)
    else jsonb_build_object('kind', 'special', 'amount', 1)
  end;
$$;
revoke all on function public.jackpot_trail_prize(integer) from public, anon;

-- 3. A trilha como o site mostra ----------------------------------------------
-- week: a semana atual (1 a 4); done: dias feitos nela (0 a 6; zera se a
-- sequência quebrou); claimed_today; broken: havia dias feitos e um dia passou
-- sem ficha; prize e next_prize: o 7º dia desta semana e o da seguinte.
create or replace function public.jackpot_trail_json(p_uid uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t jackpot_login_trail;
  v_has boolean;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_week integer := 1;
  v_done integer := 0;
  v_alive boolean := false;
begin
  select * into t from jackpot_login_trail where user_id = p_uid;
  v_has := found;
  if v_has then
    v_week := t.week;
    v_alive := t.last_day is not null and t.last_day >= v_today - 1;
    v_done := case when v_alive then t.day else 0 end;
  end if;
  return jsonb_build_object(
    'week', v_week,
    'done', v_done,
    'claimed_today', v_has and t.last_day = v_today,
    'broken', v_has and t.day > 0 and not v_alive,
    'prize', jackpot_trail_prize(v_week),
    'next_prize', jackpot_trail_prize(case when v_week >= 4 then 1 else v_week + 1 end)
  );
end;
$$;
revoke all on function public.jackpot_trail_json(uuid) from public, anon, authenticated;

-- 4. A ficha do dia anda a trilha ---------------------------------------------
create or replace function public.jackpot_claim_daily()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
  v_new boolean;
  w jackpot_wallets;
  t jackpot_login_trail;
  v_step integer;
  v_week integer;
  v_kind text := 'normal';
  v_amount integer := 1;
  v_prize jsonb;
begin
  if v_uid is null or not jackpot_enabled(v_uid)
     or exists (select 1 from bot_accounts b where b.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  insert into jackpot_daily_chips (user_id, day) values (v_uid, v_day)
  on conflict do nothing
  returning true into v_new;

  w := jackpot_wallet_row(v_uid);
  if v_new is null then
    return jsonb_build_object(
      'ok', false, 'reason', 'already',
      'tickets', w.tickets, 'special_tickets', w.special_tickets, 'legend_tickets', w.legend_tickets,
      'trail', jackpot_trail_json(v_uid));
  end if;

  insert into jackpot_login_trail (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into t from jackpot_login_trail where user_id = v_uid for update;
  v_week := t.week;
  -- pegou ontem: mais um passo; senão a semana atual recomeça do dia 1
  v_step := case when t.last_day = v_day - 1 then t.day + 1 else 1 end;

  if v_step >= 7 then
    v_prize := jackpot_trail_prize(t.week);
    v_kind := v_prize ->> 'kind';
    v_amount := (v_prize ->> 'amount')::integer;
    v_step := 7;
    update jackpot_login_trail
       set week = case when week >= 4 then 1 else week + 1 end,
           day = 0, last_day = v_day, updated_at = now()
     where user_id = v_uid;
  else
    update jackpot_login_trail
       set day = v_step, last_day = v_day, updated_at = now()
     where user_id = v_uid;
  end if;

  update jackpot_wallets
     set tickets = tickets + case when v_kind = 'normal' then v_amount else 0 end,
         special_tickets = special_tickets + case when v_kind = 'special' then v_amount else 0 end,
         legend_tickets = legend_tickets + case when v_kind = 'legend' then v_amount else 0 end,
         updated_at = now()
   where user_id = v_uid
  returning * into w;

  return jsonb_build_object(
    'ok', true,
    'kind', v_kind,
    'amount', v_amount,
    'step', v_step,
    'week', v_week,
    'tickets', w.tickets,
    'special_tickets', w.special_tickets,
    'legend_tickets', w.legend_tickets,
    'trail', jackpot_trail_json(v_uid));
end;
$$;
revoke all on function public.jackpot_claim_daily() from public, anon;
grant execute on function public.jackpot_claim_daily() to authenticated;

-- 5. Sem Premium no Jackpot ---------------------------------------------------
-- As três funções são longas e mudam só em poucos trechos: a troca é feita no
-- texto que está no banco, e cada trecho precisa aparecer exatamente uma vez
-- (senão a migração para sem mudar nada).
create or replace function pg_temp.swap(p_def text, p_old text, p_new text)
returns text
language plpgsql
as $$
begin
  if position(p_old in p_def) = 0
     or position(p_old in substr(p_def, position(p_old in p_def) + length(p_old))) > 0 then
    raise exception 'trecho não encontrado exatamente uma vez: %', left(p_old, 90);
  end if;
  return replace(p_def, p_old, p_new);
end;
$$;

do $do$
declare
  d text;
begin
  -- 5a. get_jackpot_state: sem a ficha semanal; com a trilha
  d := pg_get_functiondef('public.get_jackpot_state()'::regprocedure);
  d := pg_temp.swap(d, $o$  v_premium := coalesce(is_premium_active(v_uid), false);
$o$, '');
  d := pg_temp.swap(d, $o$  v_weekly := v_premium and not exists (
    select 1 from jackpot_pulls p
     where p.user_id = v_uid and p.kind = 'special' and not p.voided and not p.from_bonus
       and p.created_at >= b.starts_at and p.created_at < b.ends_at);
$o$, '');
  d := pg_temp.swap(d, $o$    'premium', v_premium,
$o$, '');
  d := pg_temp.swap(d, $o$    'special_weekly', v_weekly,
$o$, $n$    'special_weekly', false,
$n$);
  d := pg_temp.swap(d, $o$    'special_available', v_weekly or w.special_tickets > 0,
$o$, $n$    'special_available', w.special_tickets > 0,
$n$);
  d := pg_temp.swap(d, $o$    'poker', v_poker
  );$o$, $n$    'poker', v_poker,
    -- 10/12/2026: a trilha da semana (a ficha do dia, 7 dias seguidos)
    'trail', jackpot_trail_json(v_uid)
  );$n$);
  if position('is_premium_active' in d) > 0 then
    raise exception 'get_jackpot_state ainda fala do Premium';
  end if;
  execute d;

  -- 5b. jackpot_pull: a especial sempre gasta uma ficha especial
  d := pg_get_functiondef('public.jackpot_pull(text)'::regprocedure);
  d := pg_temp.swap(d, $o$  if p_kind = 'special' then
    v_weekly := coalesce(is_premium_active(v_uid), false) and not exists (
      select 1 from jackpot_pulls p
       where p.user_id = v_uid and p.kind = 'special' and not p.voided and not p.from_bonus
         and p.created_at >= b.starts_at and p.created_at < b.ends_at);
    if not v_weekly and w.special_tickets < 1 then$o$, $n$  if p_kind = 'special' then
    -- 10/12/2026: sem a ficha semanal do Premium (o jogo não envolve dinheiro)
    if w.special_tickets < 1 then$n$);
  d := pg_temp.swap(d, $o$    'special_weekly', coalesce(is_premium_active(v_uid), false) and not exists (
      select 1 from jackpot_pulls p
       where p.user_id = v_uid and p.kind = 'special' and not p.voided and not p.from_bonus
         and p.created_at >= b.starts_at and p.created_at < b.ends_at),
$o$, $n$    'special_weekly', false,
$n$);
  if position('is_premium_active' in d) > 0 then
    raise exception 'jackpot_pull ainda fala do Premium';
  end if;
  execute d;

  -- 5c. jackpot_pull_legend: só a resposta
  d := pg_get_functiondef('public.jackpot_pull_legend()'::regprocedure);
  d := pg_temp.swap(d, $o$    'special_weekly', coalesce(is_premium_active(v_uid), false) and not exists (
      select 1 from jackpot_pulls p
       where p.user_id = v_uid and p.kind = 'special' and not p.voided and not p.from_bonus
         and p.created_at >= b.starts_at and p.created_at < b.ends_at),
$o$, $n$    'special_weekly', false,
$n$);
  if position('is_premium_active' in d) > 0 then
    raise exception 'jackpot_pull_legend ainda fala do Premium';
  end if;
  execute d;
end
$do$;

-- 6. Estreia: quem vinha pegando a ficha todo dia não começa do zero ----------
insert into public.jackpot_login_trail (user_id, week, day, last_day)
select x.user_id, 1, least(x.run_len, 6), x.last_day
  from (
    select distinct on (r.user_id) r.user_id, r.run_len, r.last_day
      from (
        select d.user_id, count(*) as run_len, max(d.day) as last_day
          from (
            select c.user_id, c.day,
                   c.day - (row_number() over (partition by c.user_id order by c.day))::integer as grp
              from public.jackpot_daily_chips c
             where not exists (select 1 from public.bot_accounts b where b.user_id = c.user_id)
          ) d
         group by d.user_id, d.grp
      ) r
     order by r.user_id, r.last_day desc
  ) x
 where x.last_day >= (now() at time zone 'America/Sao_Paulo')::date - 1
on conflict (user_id) do nothing;
