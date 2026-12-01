-- O Correio da Conta Diretor (01/12/2026): ler e responder o support@cineoracle.com.
--
-- Pedido do Bruno (01/12/2026, 19h06): "Adicione uma central de e-mails na
-- conta diretor, referente ao support@cineoracle.com, acredito ser o e-mail que
-- utilizamos via 'Resend', o mesmo que enviamos a confirmação de contas,
-- esqueceu senha etc. Primeiramente algo apenas para ler e responder,
-- futuramente podemos fazer e-mail de campanhas, propagandas, recomendações
-- mensais, etc".
--
-- Como fica:
--   • o Resend recebe o que chega ao domínio (o "receiving" dele, com o MX que
--     o Bruno põe no DNS) e guarda; a função de borda director-mail busca o que
--     chegou (GET /emails/receiving) quando o Diretor abre o Correio ou toca em
--     Atualizar, e manda as respostas (POST /emails) de support@cineoracle.com;
--   • as mensagens ficam aqui, no esquema director (fora da API pública). Quem
--     lê e escreve são as funções abaixo, todas conferindo is_director(2) com a
--     sessão de quem chamou: a função de borda chama com o token do Diretor,
--     sem a chave de serviço. A chave do Resend só existe na função de borda.
--
-- Só acréscimos (uma tabela nova e funções novas). O banco está perto do teto
-- do plano: o corpo das mensagens é cortado (texto em 100 mil caracteres, HTML
-- em 200 mil) e os anexos ficam no Resend (aqui só o nome e o tipo).

create table if not exists director.mail_messages (
  id uuid primary key default gen_random_uuid(),
  -- 'in' = chegou; 'out' = o Diretor mandou
  direction text not null check (direction in ('in', 'out')),
  -- o id do e-mail no Resend (recebido ou enviado)
  resend_id text unique,
  -- o Message-ID do e-mail e a quem ele responde (para a conversa)
  message_id text,
  in_reply_to text,
  -- a conversa: o id da primeira mensagem dela
  thread_id uuid,
  from_addr text not null default '',
  from_name text,
  to_addrs text[] not null default '{}',
  cc_addrs text[] not null default '{}',
  reply_to text[] not null default '{}',
  subject text not null default '',
  text_body text,
  html_body text,
  attachments jsonb not null default '[]'::jsonb,
  at timestamptz not null default now(),
  read_at timestamptz,
  replied_at timestamptz,
  archived boolean not null default false,
  sent_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists mail_messages_at_idx on director.mail_messages (at desc);
create index if not exists mail_messages_thread_idx on director.mail_messages (thread_id, at);
create index if not exists mail_messages_message_id_idx on director.mail_messages (message_id);

alter table director.mail_messages enable row level security;

-- ------------------------------------------------------------------ ler

-- Uma linha da lista (sem o corpo inteiro: só o começo do texto).
create or replace function director.mail_row(m director.mail_messages)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id,
    'direction', m.direction,
    'from_addr', m.from_addr,
    'from_name', m.from_name,
    'to_addrs', to_jsonb(m.to_addrs),
    'subject', m.subject,
    'snippet', left(regexp_replace(coalesce(m.text_body, ''), '\s+', ' ', 'g'), 160),
    'at', m.at,
    'read', m.read_at is not null,
    'replied', m.replied_at is not null,
    'archived', m.archived,
    'thread_id', m.thread_id,
    'attachments', jsonb_array_length(m.attachments)
  );
$$;

-- A caixa: 'in' (chegou, fora dos arquivados), 'sent' (enviados), 'archived'.
create or replace function public.director_mail_list(p_box text default 'in', p_before timestamptz default null, p_limit int default 40)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_items jsonb;
  v_unread int;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  select coalesce(jsonb_agg(director.mail_row(m) order by m.at desc), '[]'::jsonb)
    into v_items
    from (
      select *
        from director.mail_messages x
       where (case p_box
                when 'sent' then x.direction = 'out'
                when 'archived' then x.archived
                else x.direction = 'in' and not x.archived
              end)
         and (p_before is null or x.at < p_before)
       order by x.at desc
       limit least(greatest(coalesce(p_limit, 40), 1), 100)
    ) m;
  select count(*) into v_unread from director.mail_messages x where x.direction = 'in' and not x.archived and x.read_at is null;
  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$$;

-- Uma mensagem inteira e a conversa dela; marca como lida.
create or replace function public.director_mail_get(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg director.mail_messages;
  v_thread jsonb;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  update director.mail_messages set read_at = now() where id = p_id and read_at is null and direction = 'in';
  select * into v_msg from director.mail_messages where id = p_id;
  if not found then
    raise exception 'not_found';
  end if;
  select coalesce(jsonb_agg(director.mail_row(t) || jsonb_build_object('text_body', t.text_body) order by t.at), '[]'::jsonb)
    into v_thread
    from director.mail_messages t
   where t.thread_id = coalesce(v_msg.thread_id, v_msg.id) and t.id <> v_msg.id;
  return director.mail_row(v_msg) || jsonb_build_object(
    'cc_addrs', to_jsonb(v_msg.cc_addrs),
    'reply_to', to_jsonb(v_msg.reply_to),
    'message_id', v_msg.message_id,
    'resend_id', v_msg.resend_id,
    'text_body', v_msg.text_body,
    'html_body', v_msg.html_body,
    'attachments', v_msg.attachments,
    'thread', v_thread
  );
end;
$$;

create or replace function public.director_mail_set(p_id uuid, p_archived boolean default null, p_read boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  update director.mail_messages
     set archived = coalesce(p_archived, archived),
         read_at = case when p_read is null then read_at when p_read then coalesce(read_at, now()) else null end
   where id = p_id;
end;
$$;

-- ------------------------------------------------------------------ o que a função de borda grava

-- Quais destes ids do Resend já estão aqui (para buscar só o que é novo).
create or replace function public.director_mail_known(p_ids text[])
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  return coalesce((select array_agg(m.resend_id) from director.mail_messages m where m.resend_id = any(p_ids)), '{}');
end;
$$;

-- Guarda o que chegou (uma lista de mensagens já lidas do Resend). Repetido não
-- entra duas vezes. A conversa: quem responde a uma mensagem que está aqui
-- (In-Reply-To) entra na conversa dela.
create or replace function public.director_mail_ingest(p_items jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_id uuid;
  v_parent uuid;
  v_count int := 0;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_parent := null;
    if coalesce(v_item ->> 'in_reply_to', '') <> '' then
      select coalesce(p.thread_id, p.id) into v_parent
        from director.mail_messages p
       where p.message_id = v_item ->> 'in_reply_to'
       order by p.at
       limit 1;
    end if;
    insert into director.mail_messages as m (
      direction, resend_id, message_id, in_reply_to, thread_id, from_addr, from_name,
      to_addrs, cc_addrs, reply_to, subject, text_body, html_body, attachments, at
    ) values (
      'in',
      v_item ->> 'resend_id',
      v_item ->> 'message_id',
      nullif(v_item ->> 'in_reply_to', ''),
      v_parent,
      left(coalesce(v_item ->> 'from_addr', ''), 320),
      left(v_item ->> 'from_name', 200),
      coalesce((select array_agg(left(x, 320)) from jsonb_array_elements_text(v_item -> 'to') x), '{}'),
      coalesce((select array_agg(left(x, 320)) from jsonb_array_elements_text(v_item -> 'cc') x), '{}'),
      coalesce((select array_agg(left(x, 320)) from jsonb_array_elements_text(v_item -> 'reply_to') x), '{}'),
      left(coalesce(v_item ->> 'subject', ''), 500),
      left(v_item ->> 'text', 100000),
      left(v_item ->> 'html', 200000),
      coalesce(v_item -> 'attachments', '[]'::jsonb),
      coalesce((v_item ->> 'at')::timestamptz, now())
    )
    on conflict (resend_id) do nothing
    returning m.id into v_id;
    if v_id is not null then
      v_count := v_count + 1;
      -- a primeira de uma conversa é a conversa dela mesma
      update director.mail_messages set thread_id = id where id = v_id and thread_id is null;
    end if;
    v_id := null;
  end loop;
  return v_count;
end;
$$;

-- Guarda uma resposta (ou mensagem nova) que o Diretor mandou pelo Resend e
-- marca a mensagem respondida.
create or replace function public.director_mail_sent(p_item jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reply director.mail_messages;
  v_id uuid;
begin
  if not public.is_director(2) then
    raise exception 'not_director';
  end if;
  if (p_item ->> 'reply_of') is not null then
    select * into v_reply from director.mail_messages where id = (p_item ->> 'reply_of')::uuid;
  end if;
  insert into director.mail_messages (
    direction, resend_id, message_id, in_reply_to, thread_id, from_addr, from_name,
    to_addrs, subject, text_body, html_body, at, read_at, sent_by
  ) values (
    'out',
    p_item ->> 'resend_id',
    p_item ->> 'message_id',
    v_reply.message_id,
    coalesce(v_reply.thread_id, v_reply.id),
    left(coalesce(p_item ->> 'from_addr', ''), 320),
    left(p_item ->> 'from_name', 200),
    coalesce((select array_agg(left(x, 320)) from jsonb_array_elements_text(p_item -> 'to') x), '{}'),
    left(coalesce(p_item ->> 'subject', ''), 500),
    left(p_item ->> 'text', 100000),
    left(p_item ->> 'html', 200000),
    now(),
    now(),
    auth.uid()
  )
  returning id into v_id;
  update director.mail_messages set thread_id = id where id = v_id and thread_id is null;
  if v_reply.id is not null then
    update director.mail_messages set replied_at = now(), read_at = coalesce(read_at, now()) where id = v_reply.id;
  end if;
  return v_id;
end;
$$;

grant execute on function public.director_mail_list(text, timestamptz, int) to authenticated;
grant execute on function public.director_mail_get(uuid) to authenticated;
grant execute on function public.director_mail_set(uuid, boolean, boolean) to authenticated;
grant execute on function public.director_mail_known(text[]) to authenticated;
grant execute on function public.director_mail_ingest(jsonb) to authenticated;
grant execute on function public.director_mail_sent(jsonb) to authenticated;
