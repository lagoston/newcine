-- A raspadinha com as fichas dentro, e o presente do dia 25 (28/11/2026, tarde).
--
-- Dois pedidos do Bruno (28/11, 14h02), depois de ver o Natal no ar:
--
--   1. "Remova o escrito '2 fichas garantidas', e ao invés de dar fichas
--      garantidas ao leo, faça com que elas estejam dentro da raspadinha,
--      mantendo o padrão com floco de neve para 'nada', e agregando as fichas
--      comuns a raspadinha mantendo todas as odds atuais."
--
--      A raspadinha passa a ter seis casas. As fichas comuns (2, da tabela
--      secret_friend_prizes) e as especiais (0 a 3, com os mesmos pesos) são
--      espalhadas pelas casas; o que sobra é floco de neve. As chances não
--      mudam: o sorteio continua sendo private.secret_friend_draw(), intocado.
--      O que é novo é só ONDE cada ficha aparece (a coluna `cells`).
--
--   2. "A árvore de Natal no estúdio deve dar um presente de Natal todo dia 25
--      de todo mês, uma raspadinha. Dia 26 ela some."
--
--      Quem tem a árvore de latinha (a tag Spark of Grace, de qualquer edição)
--      pode raspar uma raspadinha em todo dia 25, no calendário de Brasília.
--      É a mesma raspadinha do amigo secreto (mesma tabela de prêmios). Não
--      acumula: o que não foi raspado no dia 25 não existe mais no dia 26.
--      Robôs da comunidade não ganham.
--
-- Só acrescenta: uma coluna, uma tabela e funções novas. As três funções do
-- amigo secreto que a tela chama continuam com o mesmo nome e os mesmos campos
-- (`spots` segue na resposta, para a tela publicada de manhã); ganham `cells`.

-- ---------------------------------------------------------------------------
-- 1. As casas da raspadinha
-- ---------------------------------------------------------------------------
-- 'chip' = ficha comum · 'special' = ficha especial · 'none' = floco de neve
alter table public.secret_friend_gifts add column if not exists cells text[];

-- seis casas: as fichas de um prêmio precisam caber nelas
do $do$
begin
  if not exists (select 1 from pg_constraint where conname = 'secret_friend_prizes_fits') then
    alter table public.secret_friend_prizes
      add constraint secret_friend_prizes_fits check (tickets + special <= 6);
  end if;
end;
$do$;

-- As casas de uma raspadinha já sorteada, embaralhadas.
create or replace function private.secret_friend_cells(p_tickets integer, p_special integer)
returns text[]
language sql
volatile
security definer
set search_path = public, pg_temp
as $fn$
  select coalesce(array_agg(q.v order by q.r), '{}'::text[])
    from (
      select case
               when s <= coalesce(p_tickets, 0) then 'chip'
               when s <= coalesce(p_tickets, 0) + coalesce(p_special, 0) then 'special'
               else 'none'
             end as v,
             random() as r
        from generate_series(1, greatest(6, coalesce(p_tickets, 0) + coalesce(p_special, 0))) s
    ) q;
$fn$;

revoke all on function private.secret_friend_cells(integer, integer) from public, anon, authenticated;

-- O estado do amigo secreto: igual ao de antes, com as casas da raspadinha já raspada.
create or replace function public.get_secret_friend(p_preview text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  c record;
  g public.secret_friend_gifts%rowtype;
  v_sent jsonb;
  v_received jsonb;
  v_friends jsonb;
  v_trial_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into c from private.secret_friend_ctx(p_preview);

  if c.trial then
    v_trial_at := director.trial_started_at(v_uid, 'christmas', c.edition);
    if exists (select 1 from director.event_trial_actions a
                where a.user_id = v_uid and a.event_id = 'christmas' and a.edition = c.edition
                  and a.kind = 'whisper' and a.movie_id is null and a.created_at >= v_trial_at) then
      v_sent := jsonb_build_object('to', null, 'via', 'trial', 'scratched', false);
    end if;
    -- a raspadinha de mostruário: dá para raspar quantas vezes quiser
    v_received := jsonb_build_object('scratched', false, 'trial', true);
  else
    select * into g from public.secret_friend_gifts x
     where x.event_id = 'christmas' and x.edition = c.edition and x.from_user = v_uid;
    if found then
      v_sent := jsonb_build_object(
        'to', case when g.via = 'friend' then private.secret_friend_person(g.to_user) end,
        'via', g.via,
        'at', g.created_at,
        'scratched', g.scratched_at is not null);
    end if;

    -- a que eu ganhei: a desta edição ou uma antiga ainda por raspar
    select * into g from public.secret_friend_gifts x
     where x.event_id = 'christmas' and x.to_user = v_uid
       and (x.edition = c.edition or x.scratched_at is null)
     order by x.edition desc
     limit 1;
    if found then
      v_received := jsonb_build_object('scratched', g.scratched_at is not null, 'at', g.created_at, 'edition', g.edition);
      if g.scratched_at is not null then
        -- o amigo só deixa de ser secreto depois da raspada
        v_received := v_received || jsonb_build_object(
          'tickets', g.prize_tickets,
          'special', g.prize_special,
          'spots', to_jsonb(coalesce(g.spots, '{}'::integer[])),
          'cells', to_jsonb(coalesce(g.cells, '{}'::text[])),
          'from', private.secret_friend_person(g.from_user));
      end if;
    end if;
  end if;

  select coalesce(jsonb_agg(s.x order by (s.x ->> 'taken')::boolean, lower(s.x ->> 'username')), '[]'::jsonb)
    into v_friends
    from (
      select jsonb_build_object(
               'id', p.id, 'username', p.username, 'avatar_url', p.avatar_url,
               'avatar_frame', p.avatar_frame, 'plan_type', p.plan_type,
               'taken', exists (select 1 from public.secret_friend_gifts t
                                 where t.event_id = 'christmas' and t.edition = c.edition and t.to_user = p.id)) as x
        from public.friendships f
        join public.profiles p on p.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
       where f.status = 'accepted' and (f.requester_id = v_uid or f.addressee_id = v_uid)
         and not exists (select 1 from public.bot_accounts b where b.user_id = p.id)
    ) s;

  return jsonb_build_object(
    'v', 2,
    'open', c.live or c.trial,
    'trial', c.trial,
    'edition', c.edition,
    'sent', v_sent,
    'received', v_received,
    'friends', v_friends);
end;
$fn$;

-- Raspar a raspadinha que eu ganhei: igual à de antes, e agora guarda e devolve as casas.
create or replace function public.secret_friend_scratch(p_preview text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  c record;
  d record;
  g public.secret_friend_gifts%rowtype;
  v_cells text[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into c from private.secret_friend_ctx(p_preview);

  if c.trial then
    select * into d from private.secret_friend_draw();
    return jsonb_build_object('ok', true, 'trial', true, 'tickets', d.tickets, 'special', d.special,
                              'spots', to_jsonb(d.spots),
                              'cells', to_jsonb(private.secret_friend_cells(d.tickets, d.special)),
                              'from', null);
  end if;

  select * into g from public.secret_friend_gifts x
   where x.event_id = 'christmas' and x.to_user = v_uid and x.scratched_at is null
   order by x.edition desc
   limit 1
   for update;

  if not found then
    select * into g from public.secret_friend_gifts x
     where x.event_id = 'christmas' and x.to_user = v_uid
     order by x.edition desc
     limit 1;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_gift');
    end if;
    -- já raspada (dois toques, duas abas): devolve o mesmo resultado
    return jsonb_build_object('ok', true, 'already', true, 'tickets', g.prize_tickets, 'special', g.prize_special,
                              'spots', to_jsonb(coalesce(g.spots, '{}'::integer[])),
                              'cells', to_jsonb(coalesce(g.cells, '{}'::text[])),
                              'from', private.secret_friend_person(g.from_user));
  end if;

  select * into d from private.secret_friend_draw();
  v_cells := private.secret_friend_cells(d.tickets, d.special);

  update public.secret_friend_gifts x
     set scratched_at = now(), prize_tickets = d.tickets, prize_special = d.special, spots = d.spots, cells = v_cells
   where x.event_id = g.event_id and x.edition = g.edition and x.from_user = g.from_user;

  insert into public.jackpot_wallets (user_id) values (v_uid) on conflict (user_id) do nothing;
  update public.jackpot_wallets w
     set tickets = w.tickets + d.tickets,
         special_tickets = w.special_tickets + d.special,
         updated_at = now()
   where w.user_id = v_uid;

  -- quem deu fica sabendo que a raspadinha foi raspada
  begin
    perform realtime.send(jsonb_build_object('kind', 'gift'), 'ping', 'user:' || g.from_user::text, true);
  exception when others then
    raise warning 'secret friend ping: %', sqlerrm;
  end;

  return jsonb_build_object('ok', true, 'tickets', d.tickets, 'special', d.special,
                            'spots', to_jsonb(d.spots), 'cells', to_jsonb(v_cells),
                            'from', private.secret_friend_person(g.from_user));
end;
$fn$;

-- ---------------------------------------------------------------------------
-- 2. O presente da árvore, todo dia 25
-- ---------------------------------------------------------------------------
-- Uma linha por raspadinha raspada (a pessoa e o dia 25 em questão). O que não
-- foi raspado no dia não deixa linha: no dia 26 simplesmente não existe.
create table if not exists public.tree_gifts (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  scratched_at timestamptz not null default now(),
  prize_tickets integer not null,
  prize_special integer not null,
  cells text[] not null,
  primary key (user_id, day)
);

alter table public.tree_gifts enable row level security;
revoke all on public.tree_gifts from anon, authenticated;

-- O estado do presente de uma pessoa num dia. O dia vem de fora para a regra
-- poder ser ensaiada fora de um dia 25 (as funções da tela passam o de hoje).
create or replace function private.tree_gift_state(p_uid uuid, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_tree boolean;
  v_today boolean := extract(day from p_day)::integer = 25;
  g public.tree_gifts%rowtype;
begin
  if exists (select 1 from public.bot_accounts b where b.user_id = p_uid) then
    return jsonb_build_object('v', 1, 'day', p_day, 'has_tree', false, 'available', false, 'scratched', false);
  end if;
  v_tree := exists (select 1 from public.user_special_tags t
                     where t.user_id = p_uid and t.tag_id ~ '^spark-of-grace(-[0-9]+)?$');
  select * into g from public.tree_gifts x where x.user_id = p_uid and x.day = p_day;
  if found then
    return jsonb_build_object('v', 1, 'day', p_day, 'has_tree', v_tree, 'available', false, 'scratched', true,
                              'tickets', g.prize_tickets, 'special', g.prize_special, 'cells', to_jsonb(g.cells));
  end if;
  return jsonb_build_object('v', 1, 'day', p_day, 'has_tree', v_tree, 'available', v_today and v_tree, 'scratched', false);
end;
$fn$;

-- Raspar o presente do dia: sorteia, guarda e credita. Chamado duas vezes no
-- mesmo dia, devolve o mesmo resultado, sem creditar de novo.
create or replace function private.tree_gift_open(p_uid uuid, p_day date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $fn$
declare
  d record;
  g public.tree_gifts%rowtype;
  v_cells text[];
  v_rows integer;
begin
  if exists (select 1 from public.bot_accounts b where b.user_id = p_uid) then
    return jsonb_build_object('ok', false, 'error', 'bot');
  end if;
  if extract(day from p_day)::integer <> 25 then
    return jsonb_build_object('ok', false, 'error', 'not_today');
  end if;
  if not exists (select 1 from public.user_special_tags t
                  where t.user_id = p_uid and t.tag_id ~ '^spark-of-grace(-[0-9]+)?$') then
    return jsonb_build_object('ok', false, 'error', 'no_tree');
  end if;

  select * into d from private.secret_friend_draw();
  v_cells := private.secret_friend_cells(d.tickets, d.special);

  insert into public.tree_gifts (user_id, day, prize_tickets, prize_special, cells)
  values (p_uid, p_day, d.tickets, d.special, v_cells)
  on conflict (user_id, day) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    -- já raspada hoje (dois toques, duas abas): o mesmo resultado, sem creditar
    select * into g from public.tree_gifts x where x.user_id = p_uid and x.day = p_day;
    return jsonb_build_object('ok', true, 'already', true, 'tickets', g.prize_tickets, 'special', g.prize_special,
                              'cells', to_jsonb(g.cells));
  end if;

  insert into public.jackpot_wallets (user_id) values (p_uid) on conflict (user_id) do nothing;
  update public.jackpot_wallets w
     set tickets = w.tickets + d.tickets,
         special_tickets = w.special_tickets + d.special,
         updated_at = now()
   where w.user_id = p_uid;

  return jsonb_build_object('ok', true, 'tickets', d.tickets, 'special', d.special, 'cells', to_jsonb(v_cells));
end;
$fn$;

revoke all on function private.tree_gift_state(uuid, date) from public, anon, authenticated;
revoke all on function private.tree_gift_open(uuid, date) from public, anon, authenticated;

-- Para a tela. p_preview só vale para a Conta Diretor: um presente de
-- mostruário em qualquer dia (sorteia de verdade, não guarda nem credita).
create or replace function public.get_tree_gift(p_preview boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce(p_preview, false) and public.is_director(1) then
    return jsonb_build_object('v', 1, 'day', v_day, 'has_tree', true, 'available', true, 'scratched', false, 'trial', true);
  end if;
  return private.tree_gift_state(v_uid, v_day);
end;
$fn$;

create or replace function public.tree_gift_scratch(p_preview boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
  d record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce(p_preview, false) and public.is_director(1) then
    select * into d from private.secret_friend_draw();
    return jsonb_build_object('ok', true, 'trial', true, 'tickets', d.tickets, 'special', d.special,
                              'cells', to_jsonb(private.secret_friend_cells(d.tickets, d.special)));
  end if;
  return private.tree_gift_open(v_uid, v_day);
end;
$fn$;

revoke all on function public.get_tree_gift(boolean) from public, anon;
revoke all on function public.tree_gift_scratch(boolean) from public, anon;
grant execute on function public.get_tree_gift(boolean) to authenticated, service_role;
grant execute on function public.tree_gift_scratch(boolean) to authenticated, service_role;
