-- O agendamento das Transmissões passa a ser do CineOracle; o tamanho do GIF
-- e o filtro de cor da cena (04/12/2026).
--
-- Pedido do Bruno (17h28): "agendei alguns, mas percebi que o agendamento
-- falhou a partir de Click "O Resend recusou: The `scheduled_at` field must be
-- within 30 days". Imagino que voce tenha configurado para um agendamento
-- direto do resend, então para burlar isso faça uma agendamento automatico
-- pelo proprio cineoracle, que na data prevista faz o envio para o resend,
-- isso possibilita alem de um prazo infinito para criar transmissoes, uma
-- mabeabilidade para editar a transmissão até o dia do envio. [...] Também
-- faça com que o formato dos gifs introduzidos nas transmissões sejam
-- editáveis podendo redimensiona-los. Quanto ao cabeçalho com a imagem dos
-- filmes, adicione um adicionador de leves filtros de cor rosa, roxo e
-- dourado, apenas para poder dar uma diferenciada quando repetir títulos."
--
-- 1. Agendar (director_transmission_schedule, código recente do app) só anota
--    a hora no banco: nada vai para o Resend. A agendada continua editável
--    (director_transmission_save não a trava nem a devolve a rascunho) e pode
--    mudar de data ou voltar a rascunho (director_transmission_unschedule).
-- 2. A cada minuto, director.transmission_tick (pg_cron "transmissoes-agenda")
--    olha se há agendada com a hora chegada; havendo, chama a função de borda
--    director-mail (ação transmission_dispatch) como as outras rotinas do banco:
--    a chave pública no Authorization e a chave interna do cofre em
--    x-internal-key. A função pega as vencidas (director_transmission_dispatch_
--    claim marca dispatch_started_at, então nada sai duas vezes), põe as
--    contas no segmento e manda o broadcast na hora; o resultado volta por
--    director_transmission_dispatched (enviada, ou "Não saiu" com o motivo).
--    Envio que começou e não terminou em 20 minutos vira "Não saiu", para o
--    Diretor conferir no Resend antes de mandar de novo.
-- 3. As que o Resend já tinha agendado (o jeito antigo, até 30 dias) são
--    trazidas para cá: a função cancela no Resend e o banco apaga o id do
--    broadcast (director_transmission_adopt_claim / _adopted); a hora fica a
--    mesma. Tentativa que falha espera 30 minutos para a próxima.
-- 4. As funções que a rotina usa sem conta de Diretor (as pessoas, o
--    segmento, os contatos) passam a aceitar também a chave de serviço da
--    função de borda (director.is_service); as novas só aceitam ela.
-- 5. gif_scale (30 a 100, nulo = 100) e hero_tint ('rosa', 'roxo', 'dourado'
--    ou nulo), gravados só quando o pedido traz a chave.
--
-- Só acréscimos: quatro colunas, um segredo no cofre (a chave pública anon,
-- copiada da rotina do Pôster Poker, para não entrar no repositório), funções
-- novas e oito refeitas a partir das definições do banco.

alter table director.transmissions
  add column if not exists dispatch_started_at timestamptz,
  add column if not exists adopt_tried_at timestamptz,
  add column if not exists gif_scale integer,
  add column if not exists hero_tint text;

-- A chave pública (anon) das chamadas internas, no cofre (copiada uma vez da
-- rotina do Pôster Poker, que já a usa).
do $do$
declare
  v_key text;
begin
  if not exists (select 1 from vault.secrets where name = 'anon_jwt') then
    v_key := substring(pg_get_functiondef('public.poker_friends_sweep_call()'::regprocedure) from 'Bearer (eyJ[A-Za-z0-9_.-]+)');
    if v_key is null then
      raise exception 'anon_jwt_not_found';
    end if;
    perform vault.create_secret(v_key, 'anon_jwt', 'A chave pública (anon) das chamadas internas do banco às funções de borda (vai no Authorization; a chave interna vai em x-internal-key).');
  end if;
end
$do$;

create or replace function director.anon_bearer()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'anon_jwt' limit 1;
$$;

-- quem chama é a função de borda com a chave de serviço (a rotina agendada)
create or replace function director.is_service()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'role', '') = 'service_role';
$$;

-- O Diário da rotina: o banco exige um autor; fica quem agendou (ou quem
-- criou a transmissão), com o motivo dizendo que foi a agenda.
create or replace function director.log_routine(p_id uuid, p_action text, p_before jsonb, p_after jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  select l.actor into v_actor
    from director.audit_log l
   where l.target_kind = 'transmission' and l.target_id = p_id::text and l.action = 'transmission.schedule'
   order by l.at desc
   limit 1;
  if v_actor is null then
    select t.created_by into v_actor from director.transmissions t where t.id = p_id;
  end if;
  if v_actor is null then
    return;
  end if;
  insert into director.audit_log (actor, action, target_kind, target_id, before, after, reason, reversible)
  values (v_actor, p_action, 'transmission', p_id::text, p_before, p_after,
          'Feito pela agenda das Transmissões, sem ninguém na tela (quem agendou fica como autor).', false);
end;
$$;

-- ------------------------------------------------------------ as de antes

create or replace function public.director_transmission_people()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- 04/12/2026: a rotina do agendamento também (chave de serviço)
  if not (public.is_director(2) or director.is_service()) then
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

create or replace function public.director_transmission_synced(p_added jsonb, p_removed uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer := 0;
begin
  -- 04/12/2026: a rotina do agendamento também (chave de serviço)
  if not (public.is_director(2) or director.is_service()) then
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
  -- 04/12/2026: a rotina do agendamento também (chave de serviço)
  if not (public.is_director(2) or director.is_service()) then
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
    'updated_at', t.updated_at,
    'cross_work', t.cross_work,
    -- 04/12/2026: agendada no Resend (o jeito antigo) ou já saindo
    'in_resend', t.resend_broadcast_id is not null,
    'dispatching', t.dispatch_started_at is not null
  );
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
    'resend_broadcast_id', t.resend_broadcast_id,
    'gif_url', t.gif_url,
    'gif_after', t.gif_after,
    'gif_caption', t.gif_caption,
    'gif_width', t.gif_width,
    'gif_height', t.gif_height,
    'sections', t.sections,
    'spoiler', t.spoiler,
    'gif_scale', t.gif_scale,
    'hero_tint', t.hero_tint,
    'dispatch_started_at', t.dispatch_started_at
  );
end;
$$;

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
  -- o GIF (03/12/2026): só muda o que veio no pedido (um site antigo que não
  -- conhece o GIF não apaga o GIF ao salvar)
  v_gif text := nullif(btrim(coalesce(p_item ->> 'gif_url', '')), '');
  v_gif_after integer := nullif(p_item ->> 'gif_after', '')::integer;
  v_gif_w integer := nullif(p_item ->> 'gif_width', '')::integer;
  v_gif_h integer := nullif(p_item ->> 'gif_height', '')::integer;
  -- as seções do jornal (03/12/2026): conferidas por director.jornal_sections
  v_sections jsonb := case when p_item ? 'sections' then director.jornal_sections(p_item -> 'sections') end;
  -- a segunda obra da transmissão cruzada (04/12/2026)
  v_cross jsonb := case when p_item ? 'cross_work' then director.transmission_cross(p_item -> 'cross_work') end;
  -- o tamanho do GIF (30 a 100% da largura) e o filtro de cor da cena (04/12/2026, 17h28)
  v_gif_scale integer := nullif(p_item ->> 'gif_scale', '')::integer;
  v_tint text := nullif(p_item ->> 'hero_tint', '');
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
  if v_gif is not null and (length(v_gif) > 600 or v_gif !~ '^https://[^[:space:]"''<>]+$') then
    raise exception 'bad_gif';
  end if;
  -- cruzar uma obra com ela mesma não é cruzar
  if v_cross is not null and v_cross ->> 'media_type' = v_media and v_cross ->> 'tmdb_id' = nullif(p_item ->> 'tmdb_id', '') then
    raise exception 'bad_cross';
  end if;
  if v_gif_after is not null then v_gif_after := least(greatest(v_gif_after, 1), 50); end if;
  if v_gif_w is not null then v_gif_w := least(greatest(v_gif_w, 1), 4000); end if;
  if v_gif_h is not null then v_gif_h := least(greatest(v_gif_h, 1), 4000); end if;
  if v_gif_scale is not null then v_gif_scale := least(greatest(v_gif_scale, 30), 100); end if;
  if v_tint is not null and v_tint not in ('rosa', 'roxo', 'dourado') then v_tint := null; end if;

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
  -- agendada pelo CineOracle (04/12/2026) continua editável até sair; a que o
  -- Resend tem guardada (o agendamento antigo), a que está saindo e a que saiu, não
  if not (t.status in ('draft', 'failed')
          or (t.status = 'scheduled' and t.resend_broadcast_id is null and t.dispatch_started_at is null)) then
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
    gif_url = case when p_item ? 'gif_url' then v_gif else gif_url end,
    gif_after = case when p_item ? 'gif_after' then v_gif_after else gif_after end,
    gif_caption = case when p_item ? 'gif_caption' then left(nullif(btrim(p_item ->> 'gif_caption'), ''), 200) else gif_caption end,
    gif_width = case when p_item ? 'gif_width' then v_gif_w else gif_width end,
    gif_height = case when p_item ? 'gif_height' then v_gif_h else gif_height end,
    sections = case when p_item ? 'sections' then v_sections else sections end,
    -- o carimbo de spoiler (03/12/2026): só quando o pedido traz a chave
    spoiler = case when p_item ? 'spoiler' then coalesce(p_item ->> 'spoiler', '') = 'true' else spoiler end,
    -- a segunda obra (04/12/2026): só quando o pedido traz a chave
    cross_work = case when p_item ? 'cross_work' then v_cross else cross_work end,
    gif_scale = case when p_item ? 'gif_scale' then v_gif_scale else gif_scale end,
    hero_tint = case when p_item ? 'hero_tint' then v_tint else hero_tint end,
    -- editar uma agendada não tira o agendamento
    status = case when t.status = 'scheduled' then 'scheduled' else 'draft' end,
    last_error = null,
    updated_at = now()
  where id = v_id
  returning * into t;

  return public.director_transmission_get(v_id);
end;
$$;

create or replace function public.get_jornal_edition(p_number integer default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'number', t.number,
           'headline', t.headline,
           'preview', t.preview,
           'body', t.body,
           'media_type', t.media_type,
           'tmdb_id', t.tmdb_id,
           'title_name', t.title_name,
           'title_year', t.title_year,
           'poster_path', t.poster_path,
           'backdrop_path', t.backdrop_path,
           'oracle', t.oracle,
           'question', t.question,
           'cta_label', t.cta_label,
           'gif_url', t.gif_url,
           'gif_after', t.gif_after,
           'gif_caption', t.gif_caption,
           'gif_width', t.gif_width,
           'gif_height', t.gif_height,
           'sections', t.sections,
           'spoiler', t.spoiler,
           'cross_work', t.cross_work,
           'gif_scale', t.gif_scale,
           'hero_tint', t.hero_tint,
           'refs', director.jornal_refs(t),
           'published_at', director.jornal_published(t),
           'prev', (select max(p.number) from director.transmissions p where p.number < t.number and director.jornal_published(p) is not null),
           'next', (select min(q.number) from director.transmissions q where q.number > t.number and director.jornal_published(q) is not null)
         )
    from director.transmissions t
   where director.jornal_published(t) is not null
     and (p_number is null or t.number = p_number)
   order by t.number desc
   limit 1;
$$;


-- ------------------------------------------------------------ agendar

-- Agendar (ou mudar a data de uma agendada): só a hora no banco. Pede o código
-- recente do app, como mandar agora.
create or replace function public.director_transmission_schedule(p_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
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
  select * into t from director.transmissions where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not (t.status in ('draft', 'failed')
          or (t.status = 'scheduled' and t.resend_broadcast_id is null and t.dispatch_started_at is null)) then
    return jsonb_build_object('ok', false, 'error', 'locked');
  end if;
  if p_at is null or p_at < now() + interval '2 minutes' then
    return jsonb_build_object('ok', false, 'error', 'bad_time');
  end if;
  if t.tmdb_id is null or coalesce(t.headline, '') = '' or coalesce(t.body, '') = '' or coalesce(t.subject, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'incomplete');
  end if;
  if position('{{{RESEND_UNSUBSCRIBE_URL}}}' in coalesce(t.html_body, '')) = 0 then
    return jsonb_build_object('ok', false, 'error', 'no_unsubscribe');
  end if;

  update director.transmissions set
    status = 'scheduled',
    scheduled_for = p_at,
    dispatch_started_at = null,
    resend_broadcast_id = null,
    last_error = null,
    updated_at = now()
  where id = p_id;

  perform director.log('transmission.schedule', 'transmission', p_id::text,
    jsonb_build_object('number', t.number, 'status', t.status, 'scheduled_for', t.scheduled_for),
    jsonb_build_object('number', t.number, 'status', 'scheduled', 'scheduled_for', p_at, 'subject', t.subject, 'by', 'cineoracle'),
    null, false);
  return jsonb_build_object('ok', true, 'status', 'scheduled', 'scheduled_for', p_at);
end;
$$;

-- Tirar o agendamento (volta a rascunho). Não pede o código: nada sai.
create or replace function public.director_transmission_unschedule(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  select * into t from director.transmissions where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if t.status <> 'scheduled' or t.resend_broadcast_id is not null then
    return jsonb_build_object('ok', false, 'error', 'not_scheduled');
  end if;
  if t.dispatch_started_at is not null then
    return jsonb_build_object('ok', false, 'error', 'locked');
  end if;
  update director.transmissions set status = 'draft', scheduled_for = null, updated_at = now() where id = p_id;
  perform director.log('transmission.cancel', 'transmission', p_id::text,
    jsonb_build_object('number', t.number, 'status', t.status, 'scheduled_for', t.scheduled_for),
    jsonb_build_object('number', t.number, 'status', 'draft'),
    null, false);
  return jsonb_build_object('ok', true, 'status', 'draft');
end;
$$;

grant execute on function public.director_transmission_schedule(uuid, timestamptz) to authenticated;
grant execute on function public.director_transmission_unschedule(uuid) to authenticated;

-- ------------------------------------------------------------ a rotina

-- As vencidas: marca que começaram a sair (nada sai duas vezes) e devolve o
-- e-mail pronto. A que ficou incompleta vira "Não saiu".
create or replace function public.director_transmission_dispatch_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r director.transmissions;
  v_out jsonb := '[]'::jsonb;
begin
  if not director.is_service() then
    raise exception 'not_allowed';
  end if;
  for r in
    select * from director.transmissions
     where status = 'scheduled' and resend_broadcast_id is null and dispatch_started_at is null and scheduled_for <= now()
     order by scheduled_for, number
     for update skip locked
  loop
    if r.tmdb_id is null or coalesce(r.headline, '') = '' or coalesce(r.body, '') = '' or coalesce(r.subject, '') = ''
       or position('{{{RESEND_UNSUBSCRIBE_URL}}}' in coalesce(r.html_body, '')) = 0 then
      update director.transmissions set status = 'failed', last_error = 'incomplete', updated_at = now() where id = r.id;
      perform director.log_routine(r.id, 'transmission.fail',
        jsonb_build_object('number', r.number, 'status', 'scheduled', 'scheduled_for', r.scheduled_for),
        jsonb_build_object('number', r.number, 'status', 'failed', 'error', 'incomplete', 'by', 'agenda'));
      continue;
    end if;
    update director.transmissions set dispatch_started_at = now() where id = r.id;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', r.id, 'number', r.number, 'subject', r.subject, 'html_body', r.html_body, 'text_body', r.text_body));
  end loop;
  return v_out;
end;
$$;

-- O resultado do envio automático.
create or replace function public.director_transmission_dispatched(p_id uuid, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
  v_ok boolean := coalesce(p_result ->> 'ok', '') = 'true';
begin
  if not director.is_service() then
    raise exception 'not_allowed';
  end if;
  select * into t from director.transmissions where id = p_id for update;
  if not found or t.status <> 'scheduled' then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_ok then
    update director.transmissions set
      status = 'sent',
      sent_at = now(),
      recipients = coalesce(nullif(p_result ->> 'recipients', '')::integer, recipients),
      resend_broadcast_id = nullif(p_result ->> 'broadcast', ''),
      last_error = null,
      updated_at = now()
    where id = p_id;
  else
    update director.transmissions set
      status = 'failed',
      last_error = left(coalesce(p_result ->> 'error', 'failed'), 500),
      updated_at = now()
    where id = p_id;
  end if;
  perform director.log_routine(p_id, case when v_ok then 'transmission.send' else 'transmission.fail' end,
    jsonb_build_object('number', t.number, 'status', t.status, 'scheduled_for', t.scheduled_for),
    jsonb_build_object('number', t.number, 'status', case when v_ok then 'sent' else 'failed' end,
                       'recipients', p_result ->> 'recipients', 'error', p_result ->> 'error', 'subject', t.subject, 'by', 'agenda'));
  return jsonb_build_object('ok', true, 'status', case when v_ok then 'sent' else 'failed' end);
end;
$$;

-- As que o Resend tinha agendado (o jeito antigo), para trazer para cá.
create or replace function public.director_transmission_adopt_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r director.transmissions;
  v_out jsonb := '[]'::jsonb;
begin
  if not director.is_service() then
    raise exception 'not_allowed';
  end if;
  for r in
    select * from director.transmissions
     where status = 'scheduled' and resend_broadcast_id is not null
       and scheduled_for > now() + interval '15 minutes'
       and (adopt_tried_at is null or adopt_tried_at < now() - interval '30 minutes')
     order by scheduled_for
     for update skip locked
  loop
    update director.transmissions set adopt_tried_at = now() where id = r.id;
    v_out := v_out || jsonb_build_array(jsonb_build_object('id', r.id, 'number', r.number, 'broadcast', r.resend_broadcast_id));
  end loop;
  return v_out;
end;
$$;

-- Cancelada no Resend: o banco esquece o broadcast e a agendada fica daqui.
create or replace function public.director_transmission_adopted(p_id uuid, p_broadcast text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  t director.transmissions;
begin
  if not director.is_service() then
    raise exception 'not_allowed';
  end if;
  select * into t from director.transmissions
   where id = p_id and status = 'scheduled' and resend_broadcast_id = p_broadcast
   for update;
  if not found then
    return false;
  end if;
  update director.transmissions set resend_broadcast_id = null, updated_at = now() where id = p_id;
  perform director.log_routine(p_id, 'transmission.adopt',
    jsonb_build_object('number', t.number, 'resend_broadcast_id', p_broadcast, 'scheduled_for', t.scheduled_for),
    jsonb_build_object('number', t.number, 'scheduled_for', t.scheduled_for, 'by', 'cineoracle'));
  return true;
end;
$$;

-- A cada minuto (pg_cron): a hora de alguma chegou, ou há uma do Resend para
-- trazer? Então chama a função de borda (no máximo uma vez a cada 2 minutos).
create or replace function director.transmission_tick()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r director.transmissions;
  v_id bigint;
  v_last timestamptz;
begin
  -- envio que começou e não terminou em 20 minutos
  for r in
    select * from director.transmissions
     where status = 'scheduled' and dispatch_started_at < now() - interval '20 minutes'
     for update skip locked
  loop
    update director.transmissions set
      status = 'failed',
      last_error = 'O envio automático começou e não terminou. Confira no Resend (Broadcasts) se ela saiu antes de mandar de novo.',
      updated_at = now()
    where id = r.id;
    perform director.log_routine(r.id, 'transmission.fail',
      jsonb_build_object('number', r.number, 'status', 'scheduled', 'dispatch_started_at', r.dispatch_started_at),
      jsonb_build_object('number', r.number, 'status', 'failed', 'error', 'stuck', 'by', 'agenda'));
  end loop;

  if not exists (select 1 from director.transmissions
                  where status = 'scheduled' and resend_broadcast_id is null and dispatch_started_at is null and scheduled_for <= now())
     and not exists (select 1 from director.transmissions
                      where status = 'scheduled' and resend_broadcast_id is not null
                        and scheduled_for > now() + interval '15 minutes'
                        and (adopt_tried_at is null or adopt_tried_at < now() - interval '30 minutes')) then
    return null;
  end if;

  select s.updated_at into v_last from director.mail_settings s where s.key = 'transmission_tick';
  if v_last is not null and v_last > now() - interval '2 minutes' then
    return null;
  end if;
  insert into director.mail_settings (key, value, updated_at) values ('transmission_tick', 'called', now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  select net.http_post(
    url := 'https://hewixvcatnuqftalzmtg.supabase.co/functions/v1/director-mail',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || director.anon_bearer(),
      'x-internal-key', curation.internal_api_key()),
    body := jsonb_build_object('action', 'transmission_dispatch'),
    timeout_milliseconds := 150000
  ) into v_id;
  return v_id;
end;
$$;

select cron.schedule('transmissoes-agenda', '* * * * *', 'select director.transmission_tick()');
