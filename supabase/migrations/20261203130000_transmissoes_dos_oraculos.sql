-- Transmissões dos Oráculos (03/12/2026): a carta do CineOracle por e-mail.
--
-- Pedido do Bruno (09h20): "O Próximo módulo [...] é uma módulo de agregar
-- valor ao site, uma review que vou fazer, estou pensando em uma data fixa
-- talvez [...] Transmissões dos oráculos, dentro do módulo do e-mail na conta
-- diretor, que dispara com um design personalizado para todos os usuários e é
-- possível selecionar a obra cuja qual a transmissão se refere".
--
-- Como fica:
--   • o Diretor escreve a transmissão no Correio (aba Transmissões): a obra, a
--     manchete, a prévia, o texto, o oráculo que assina, a pergunta e o botão.
--     A tela monta o e-mail (o mesmo desenho dos e-mails da conta) e guarda aqui
--     o HTML e o texto prontos, junto com as partes;
--   • o envio sai pelo Resend Broadcasts (e-mail de lista): a função de borda
--     director-mail põe as contas no segmento "Transmissões dos Oráculos" (os
--     contatos do Resend), cria o broadcast e manda na hora ou agenda. O
--     Broadcasts não gasta a cota de e-mails da conta (100 por dia no plano
--     grátis, a mesma da confirmação de cadastro) e cuida do link de sair da
--     lista: quem sai, sai para sempre, e o Resend não manda mais;
--   • quem recebe: toda conta de verdade com o e-mail confirmado (sem bots, sem
--     contas apagadas ou bloqueadas).
--
-- Quem pode: só a Conta Diretor. Escrever, salvar e mandar um teste pedem o
-- nível 2 (o código do app autenticador nesta sessão); mandar para todos ou
-- agendar pedem o nível 3 (o código digitado há menos de 15 minutos), como dar
-- o Premium: é a ferramenta que chega na caixa de todo mundo. Cada envio,
-- agendamento e cancelamento vai para o Diário.
--
-- Só acréscimos (tabelas novas no esquema director e funções novas).

create table if not exists director.transmissions (
  id uuid primary key default gen_random_uuid(),
  -- o número da transmissão (#01, #02…), dado na criação (negativo depois de
  -- jogada fora, para o número ficar livre)
  number integer not null unique,
  headline text not null default '',
  preview text not null default '',
  body text not null default '',
  -- a obra
  media_type text check (media_type in ('movie', 'tv')),
  tmdb_id integer,
  title_name text,
  title_year integer,
  poster_path text,
  backdrop_path text,
  -- quem assina
  oracle text not null default 'bogart' check (oracle in ('bogart', 'fincher', 'cypher')),
  question text not null default '',
  cta_label text not null default '',
  -- o e-mail pronto (montado pela tela)
  subject text not null default '',
  html_body text,
  text_body text,
  -- 'draft' rascunho · 'scheduled' agendada · 'sent' enviada · 'failed' o
  -- Resend recusou · 'archived' rascunho jogado fora (some da lista)
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent', 'failed', 'archived')),
  scheduled_for timestamptz,
  resend_broadcast_id text,
  recipients integer,
  sent_at timestamptz,
  last_error text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table director.transmissions enable row level security;

-- As contas que já estão nos contatos do Resend (para mandar só as novas).
create table if not exists director.transmission_contacts (
  user_id uuid primary key,
  email text not null,
  synced_at timestamptz not null default now(),
  -- a conta deixou de receber (apagada, bloqueada, virou bot) e saiu do Resend
  removed_at timestamptz
);

alter table director.transmission_contacts enable row level security;

-- Ajustes do Correio guardados pelo banco (o id do segmento no Resend).
create table if not exists director.mail_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

alter table director.mail_settings enable row level security;

-- ------------------------------------------------------------------ ajudantes

-- Quem recebe as transmissões. (O esquema director fica fora da API: o site não
-- chama esta direto, só pelas funções public.director_* abaixo.)
create or replace function director.transmission_people()
returns table (user_id uuid, email text, username text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, lower(u.email::text), p.username
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.email is not null
     and u.email_confirmed_at is not null
     and u.deleted_at is null
     and not coalesce(u.is_anonymous, false)
     and (u.banned_until is null or u.banned_until < now())
     and not exists (select 1 from public.bot_accounts b where b.user_id = u.id);
$$;

-- Uma linha da lista (sem o e-mail montado).
create or replace function director.transmission_row(t director.transmissions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'number', t.number,
    'headline', t.headline,
    'subject', t.subject,
    'media_type', t.media_type,
    'tmdb_id', t.tmdb_id,
    'title_name', t.title_name,
    'title_year', t.title_year,
    'poster_path', t.poster_path,
    'oracle', t.oracle,
    'status', t.status,
    'scheduled_for', t.scheduled_for,
    'sent_at', t.sent_at,
    'recipients', t.recipients,
    'last_error', t.last_error,
    'updated_at', t.updated_at
  );
$$;

-- ------------------------------------------------------------------ ler

create or replace function public.director_transmission_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(director.transmission_row(t) order by t.number desc)
                         from director.transmissions t where t.status <> 'archived'), '[]'::jsonb),
    'audience', (select count(*) from director.transmission_people()),
    'next_number', coalesce((select max(number) from director.transmissions where number > 0), 0) + 1
  );
end;
$$;

create or replace function public.director_transmission_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  select * into t from director.transmissions where id = p_id;
  if not found then
    raise exception 'not_found';
  end if;
  return director.transmission_row(t) || jsonb_build_object(
    'preview', t.preview,
    'body', t.body,
    'backdrop_path', t.backdrop_path,
    'question', t.question,
    'cta_label', t.cta_label,
    'html_body', t.html_body,
    'text_body', t.text_body,
    'resend_broadcast_id', t.resend_broadcast_id
  );
end;
$$;

-- ------------------------------------------------------------------ escrever

-- Cria (sem id) ou atualiza um rascunho. Agendada ou enviada não muda mais
-- (cancelar o agendamento devolve ao rascunho).
create or replace function public.director_transmission_save(p_item jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_item ->> 'id', '')::uuid;
  t director.transmissions;
  v_media text := nullif(p_item ->> 'media_type', '');
  v_oracle text := coalesce(nullif(p_item ->> 'oracle', ''), 'bogart');
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  if v_media is not null and v_media not in ('movie', 'tv') then
    raise exception 'bad_title';
  end if;
  if v_oracle not in ('bogart', 'fincher', 'cypher') then
    raise exception 'bad_oracle';
  end if;
  if length(coalesce(p_item ->> 'html_body', '')) > 200000 or length(coalesce(p_item ->> 'body', '')) > 20000 then
    raise exception 'too_long';
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('director_transmission_number'));
    insert into director.transmissions (number, created_by)
    values (coalesce((select max(number) from director.transmissions where number > 0), 0) + 1, auth.uid())
    returning id into v_id;
  end if;

  select * into t from director.transmissions where id = v_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if t.status not in ('draft', 'failed') then
    raise exception 'locked';
  end if;

  update director.transmissions set
    headline = left(coalesce(p_item ->> 'headline', ''), 200),
    preview = left(coalesce(p_item ->> 'preview', ''), 300),
    body = left(coalesce(p_item ->> 'body', ''), 20000),
    media_type = v_media,
    tmdb_id = nullif(p_item ->> 'tmdb_id', '')::integer,
    title_name = left(nullif(p_item ->> 'title_name', ''), 200),
    title_year = nullif(p_item ->> 'title_year', '')::integer,
    poster_path = left(nullif(p_item ->> 'poster_path', ''), 120),
    backdrop_path = left(nullif(p_item ->> 'backdrop_path', ''), 120),
    oracle = v_oracle,
    question = left(coalesce(p_item ->> 'question', ''), 300),
    cta_label = left(coalesce(p_item ->> 'cta_label', ''), 160),
    subject = left(coalesce(p_item ->> 'subject', ''), 300),
    html_body = nullif(p_item ->> 'html_body', ''),
    text_body = left(nullif(p_item ->> 'text_body', ''), 40000),
    status = 'draft',
    last_error = null,
    updated_at = now()
  where id = v_id
  returning * into t;

  return public.director_transmission_get(v_id);
end;
$$;

-- Joga fora um rascunho (some da lista; nada é apagado). O número dele fica
-- livre (vai para um número negativo): jogar fora a #02 não faz a próxima ser
-- a #03.
create or replace function public.director_transmission_discard(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  perform pg_advisory_xact_lock(hashtext('director_transmission_number'));
  update director.transmissions
     set status = 'archived',
         number = (select least(coalesce(min(x.number), 0), 0) - 1 from director.transmissions x),
         updated_at = now()
   where id = p_id and status in ('draft', 'failed');
  return found;
end;
$$;

-- ------------------------------------------------------------------ enviar
-- (quem chama estas é a função de borda director-mail, com o token do Diretor)

-- Pode mandar para todos? Confere o nível 3 e a transmissão ANTES de falar com
-- o Resend (para nunca sair um e-mail que o banco depois não registra).
create or replace function public.director_transmission_can_send(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  if not public.is_director(3) then
    return jsonb_build_object('ok', false, 'error', 'need_recent_code');
  end if;
  select * into t from director.transmissions where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if t.status not in ('draft', 'failed') then
    return jsonb_build_object('ok', false, 'error', 'locked');
  end if;
  if t.tmdb_id is null or coalesce(t.headline, '') = '' or coalesce(t.body, '') = '' or coalesce(t.subject, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'incomplete');
  end if;
  -- o link de sair da lista é obrigatório num e-mail de lista
  if position('{{{RESEND_UNSUBSCRIBE_URL}}}' in coalesce(t.html_body, '')) = 0 then
    return jsonb_build_object('ok', false, 'error', 'no_unsubscribe');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Quem recebe, quem já está no Resend e o segmento.
create or replace function public.director_transmission_people()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'email', p.email, 'username', p.username))
                          from director.transmission_people() p), '[]'::jsonb),
    'known', coalesce((select jsonb_agg(jsonb_build_object('user_id', c.user_id, 'email', c.email))
                         from director.transmission_contacts c where c.removed_at is null), '[]'::jsonb),
    'segment', (select s.value from director.mail_settings s where s.key = 'transmission_segment')
  );
end;
$$;

-- O que a função de borda acabou de pôr e tirar do Resend.
create or replace function public.director_transmission_synced(p_added jsonb, p_removed uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer := 0;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  insert into director.transmission_contacts (user_id, email, synced_at, removed_at)
  select (x ->> 'user_id')::uuid, lower(x ->> 'email'), now(), null
    from jsonb_array_elements(coalesce(p_added, '[]'::jsonb)) x
   where (x ->> 'user_id') is not null and (x ->> 'email') is not null
  on conflict (user_id) do update set email = excluded.email, synced_at = now(), removed_at = null;
  get diagnostics v_n = row_count;
  update director.transmission_contacts set removed_at = now()
   where user_id = any(coalesce(p_removed, '{}'::uuid[])) and removed_at is null;
  return v_n;
end;
$$;

create or replace function public.director_mail_setting(p_key text, p_value text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  if p_key not in ('transmission_segment') then
    raise exception 'bad_key';
  end if;
  if p_value is not null then
    insert into director.mail_settings (key, value, updated_at) values (p_key, left(p_value, 200), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  return (select s.value from director.mail_settings s where s.key = p_key);
end;
$$;

-- Registra o que aconteceu no Resend: enviada, agendada, cancelada (volta ao
-- rascunho), falhou, ou o agendamento que já saiu. Vai para o Diário.
create or replace function public.director_transmission_mark(p_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
  v_status text := p_patch ->> 'status';
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  select * into t from director.transmissions where id = p_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_status not in ('draft', 'scheduled', 'sent', 'failed') then
    raise exception 'bad_status';
  end if;
  -- sair para todo mundo pede o código recente (o agendamento que o Resend
  -- já mandou só é anotado)
  if v_status in ('scheduled', 'sent') and t.status in ('draft', 'failed') and not public.is_director(3) then
    raise exception 'need_recent_code';
  end if;

  update director.transmissions set
    status = v_status,
    resend_broadcast_id = case when v_status = 'draft' then null else coalesce(p_patch ->> 'resend_broadcast_id', resend_broadcast_id) end,
    scheduled_for = case when v_status = 'scheduled' then (p_patch ->> 'scheduled_for')::timestamptz
                         when v_status = 'draft' then null else scheduled_for end,
    sent_at = case when v_status = 'sent' then coalesce((p_patch ->> 'sent_at')::timestamptz, now()) else sent_at end,
    recipients = coalesce((p_patch ->> 'recipients')::integer, recipients),
    last_error = case when v_status = 'failed' then left(p_patch ->> 'error', 500) else null end,
    updated_at = now()
  where id = p_id;

  if v_status <> t.status then
    perform director.log(
      case v_status when 'sent' then 'transmission.send' when 'scheduled' then 'transmission.schedule'
                    when 'draft' then 'transmission.cancel' else 'transmission.fail' end,
      'transmission', p_id::text,
      jsonb_build_object('number', t.number, 'status', t.status, 'scheduled_for', t.scheduled_for),
      jsonb_build_object('number', t.number, 'status', v_status, 'scheduled_for', p_patch ->> 'scheduled_for',
                         'recipients', p_patch ->> 'recipients', 'subject', t.subject),
      null, false);
  end if;
  return public.director_transmission_get(p_id);
end;
$$;

grant execute on function public.director_transmission_list() to authenticated;
grant execute on function public.director_transmission_get(uuid) to authenticated;
grant execute on function public.director_transmission_save(jsonb) to authenticated;
grant execute on function public.director_transmission_discard(uuid) to authenticated;
grant execute on function public.director_transmission_can_send(uuid) to authenticated;
grant execute on function public.director_transmission_people() to authenticated;
grant execute on function public.director_transmission_synced(jsonb, uuid[]) to authenticated;
grant execute on function public.director_mail_setting(text, text) to authenticated;
grant execute on function public.director_transmission_mark(uuid, jsonb) to authenticated;
