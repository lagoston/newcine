-- Denunciar e bloquear (10/12/2026; claude/denunciar-e-bloquear.md).
-- Pedido do Bruno: "implemente o mínimo necessário para essas funções" — a
-- Play exige, para apps com conteúdo de usuários, denunciar conteúdo e
-- pessoas, bloquear pessoas e moderar; o ECA Digital (art. 28) pede o mesmo
-- canal de denúncia.
--
-- E duas brechas achadas no caminho (as duas da época do Bolt):
--   • amizade forçada: a política de INSERT de friendships aceitava qualquer
--     status, e a de UPDATE deixava QUEM PEDIU mudar o próprio pedido para
--     'accepted' — dava para virar "amigo" de qualquer pessoa sem ela aceitar
--     (e ver perfil só-amigos, mandar sussurro, convite de pôquer…);
--   • sussurro para qualquer um: o INSERT de friend_indications só conferia o
--     remetente, então dava para mandar mensagem (ou um aviso falso de troca,
--     tag, episódio…) para qualquer conta, amiga ou não.
-- O site só escreve nessas duas tabelas por funções do banco (amizade) ou com
-- os tipos 'movie' (para amigos) e 'friend_request' (logo depois do pedido).

-- 1. Bloqueios ---------------------------------------------------------------

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;

-- Quem chama e p_other se bloquearam (em qualquer sentido)? Para as políticas.
create or replace function public.blocked_with_me(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_other is not null
     and (select auth.uid()) is not null
     and exists (
       select 1 from public.user_blocks x
        where (x.blocker_id = (select auth.uid()) and x.blocked_id = p_other)
           or (x.blocker_id = p_other and x.blocked_id = (select auth.uid()))
     );
$$;
revoke all on function public.blocked_with_me(uuid) from public, anon;
grant execute on function public.blocked_with_me(uuid) to authenticated, service_role;

create or replace function public.block_user(p_user uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_user is null or p_user = v_me then
    return jsonb_build_object('ok', false, 'error', 'bad_user');
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  insert into public.user_blocks (blocker_id, blocked_id) values (v_me, p_user)
  on conflict do nothing;

  -- a amizade (ou o pedido pendente) sai, nos dois sentidos
  delete from public.friendships
   where (requester_id = v_me and addressee_id = p_user)
      or (requester_id = p_user and addressee_id = v_me);

  -- o que a pessoa bloqueada deixou esperando na caixa de quem bloqueou
  delete from public.friend_indications
   where from_user_id = p_user and to_user_id = v_me
     and type in ('friend_request', 'movie');

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.unblock_user(p_user uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from public.user_blocks where blocker_id = v_me and blocked_id = p_user;
  return jsonb_build_object('ok', true);
end;
$$;

-- Quem eu bloqueei (para as Configurações e o perfil).
create or replace function public.get_my_blocks()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.blocked_id,
           'username', p.username,
           'avatar_url', p.avatar_url,
           'blocked_at', b.created_at
         ) order by b.created_at desc), '[]'::jsonb)
    from public.user_blocks b
    left join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = (select auth.uid());
$$;

revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.get_my_blocks() from public, anon;
grant execute on function public.block_user(uuid) to authenticated, service_role;
grant execute on function public.unblock_user(uuid) to authenticated, service_role;
grant execute on function public.get_my_blocks() to authenticated, service_role;

-- 2. O que o bloqueio corta -------------------------------------------------

-- Pedido de amizade: recusa com 'blocked' (versão do banco, md5
-- 89d4ba05af3025705bdc63fb707fe674, mais a conferência do bloqueio).
create or replace function public.send_friend_request(p_requester_id uuid, p_addressee_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE
  v_existing record;
BEGIN
  PERFORM public.assert_caller_is(p_requester_id);
  IF p_requester_id = p_addressee_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'cannot_friend_yourself');
  END IF;

  -- 10/12/2026: bloqueio em qualquer sentido impede o pedido
  IF public.blocked_with_me(p_addressee_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'blocked');
  END IF;

  SELECT * INTO v_existing FROM friendships
  WHERE (requester_id = p_requester_id AND addressee_id = p_addressee_id)
     OR (requester_id = p_addressee_id AND addressee_id = p_requester_id);

  IF FOUND THEN
    IF v_existing.status = 'accepted' THEN
      RETURN jsonb_build_object('success', false, 'error', 'already_friends');
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'request_already_pending');
    END IF;
  END IF;

  INSERT INTO friendships (requester_id, addressee_id, status)
  VALUES (p_requester_id, p_addressee_id, 'pending');

  RETURN jsonb_build_object('success', true);
END;
$function$;

-- Amizade: pedir só como 'pending'; aceitar só quem recebeu.
drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert to authenticated
  with check (
    (select auth.uid()) = requester_id
    and requester_id <> addressee_id
    and status = 'pending'
    and not public.blocked_with_me(addressee_id)
  );

drop policy if exists "Addressee can update status, either party can update own row" on public.friendships;
drop policy if exists "Quem recebeu aceita o pedido" on public.friendships;
create policy "Quem recebeu aceita o pedido"
  on public.friendships for update to authenticated
  using ((select auth.uid()) = addressee_id and status = 'pending')
  with check ((select auth.uid()) = addressee_id and status = 'accepted' and not public.blocked_with_me(requester_id));

-- Sussurros escritos pelo site: indicação só para amigo; aviso de pedido só
-- com o pedido pendente de verdade; nada entre quem se bloqueou. Os outros
-- tipos (trocas, tags, episódios, curtidas, comentários) nascem nas funções do
-- banco, que não passam por esta política.
drop policy if exists "Users can create recommendations" on public.friend_indications;
create policy "Users can create recommendations"
  on public.friend_indications for insert to authenticated
  with check (
    (select auth.uid()) = from_user_id
    and to_user_id <> from_user_id
    and not public.blocked_with_me(to_user_id)
    and (
      (type = 'movie' and public.are_friends(from_user_id, to_user_id))
      or (type = 'friend_request' and exists (
            select 1 from public.friendships f
             where f.requester_id = from_user_id
               and f.addressee_id = to_user_id
               and f.status = 'pending'))
    )
  );

-- Resenhas de quem se bloqueou somem para os dois.
drop policy if exists "Bloqueio esconde resenhas" on public.reviews;
create policy "Bloqueio esconde resenhas"
  on public.reviews as restrictive for select to authenticated
  using (not public.blocked_with_me(user_id));

-- Comentários dos stories: os de quem se bloqueou saem da lista (versão do
-- banco, md5 3b112d6a370ce9d60b780331fd1e291b, mais uma linha no filtro).
create or replace function public.get_feed_comments(p_owner uuid, p_movie_id integer, p_media_type text default 'movie'::text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  v_out jsonb;
begin
  if not public.feed_story_visible(uid, p_owner, p_movie_id, p_media_type) then
    return '[]'::jsonb;
  end if;
  select coalesce(jsonb_agg(public.feed_comment_json(x, uid) order by x.created_at), '[]'::jsonb)
  into v_out
  from (
    select * from public.feed_story_comments c
    where c.owner_id = p_owner and c.movie_id = p_movie_id and c.media_type = coalesce(p_media_type, 'movie')
      and c.removed_at is null
      and not public.blocked_with_me(c.author_id)
    order by c.created_at desc
    limit 100
  ) x;
  return v_out;
end;
$function$;

-- 3. Denúncias ---------------------------------------------------------------

create table if not exists public.content_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references auth.users (id) on delete set null,
  target_user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('user', 'review', 'whisper', 'story_comment', 'ai_text')),
  target_ref text check (char_length(target_ref) <= 200),
  -- cópia do que foi denunciado na hora (a moderação vê mesmo se sumir)
  excerpt text check (char_length(excerpt) <= 1000),
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'impersonation', 'misinformation', 'other')),
  details text check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text check (char_length(resolution_note) <= 500)
);
create index if not exists content_reports_open_idx on public.content_reports (created_at desc) where status = 'open';
create index if not exists content_reports_target_idx on public.content_reports (target_user_id);
create index if not exists content_reports_reporter_idx on public.content_reports (reporter_id, created_at desc);
-- a mesma pessoa não abre duas denúncias iguais enquanto a primeira está aberta
create unique index if not exists content_reports_once
  on public.content_reports (reporter_id, kind, (coalesce(target_ref, target_user_id::text)))
  where status = 'open';
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;

create or replace function public.report_content(
  p_kind text,
  p_reason text,
  p_target_user uuid default null,
  p_target_ref text default null,
  p_excerpt text default null,
  p_details text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_target uuid := p_target_user;
  v_found uuid;
  v_excerpt text;
  v_id bigint;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_kind not in ('user', 'review', 'whisper', 'story_comment', 'ai_text')
     or p_reason not in ('spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'impersonation', 'misinformation', 'other') then
    return jsonb_build_object('ok', false, 'error', 'bad_args');
  end if;
  if (select count(*) from public.content_reports r
       where r.reporter_id = v_me and r.created_at > now() - interval '24 hours') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  -- o que dá para conferir, o banco preenche (o texto do aparelho é reserva)
  if p_kind = 'review' and p_target_ref is not null then
    select r.user_id, left(concat_ws(' — ', nullif(r.title, ''), r.content), 1000)
      into v_found, v_excerpt
      from public.reviews r where r.id::text = p_target_ref;
  elsif p_kind = 'story_comment' and p_target_ref is not null then
    select c.author_id, left(c.content, 1000)
      into v_found, v_excerpt
      from public.feed_story_comments c where c.id::text = p_target_ref;
  elsif p_kind = 'whisper' and p_target_ref is not null then
    select f.from_user_id, left(concat_ws(' — ', f.movie_title, f.message), 1000)
      into v_found, v_excerpt
      from public.friend_indications f
     where f.id::text = p_target_ref and f.to_user_id = v_me;
  elsif p_kind = 'user' and p_target_user is not null then
    select left(concat_ws(' · ', '@' || p.username, nullif(p.bio, '')), 1000)
      into v_excerpt
      from public.profiles p where p.id = p_target_user;
  end if;

  v_target := coalesce(v_found, v_target);
  v_excerpt := coalesce(v_excerpt, left(nullif(btrim(coalesce(p_excerpt, '')), ''), 1000));
  if v_target = v_me then
    return jsonb_build_object('ok', false, 'error', 'self');
  end if;

  insert into public.content_reports (reporter_id, target_user_id, kind, target_ref, excerpt, reason, details)
  values (v_me, v_target, p_kind, left(p_target_ref, 200), v_excerpt, p_reason,
          nullif(left(btrim(coalesce(p_details, '')), 500), ''))
  on conflict do nothing
  returning id into v_id;

  return jsonb_build_object('ok', true, 'duplicate', v_id is null);
end;
$$;
revoke all on function public.report_content(text, text, uuid, text, text, text) from public, anon;
grant execute on function public.report_content(text, text, uuid, text, text, text) to authenticated, service_role;

-- 4. A fila do Diretor -------------------------------------------------------

create or replace function public.director_reports_open_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when public.is_director(1)
              then (select count(*)::integer from public.content_reports where status = 'open')
         end;
$$;

create or replace function public.director_reports_list(p_status text default 'open', p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_director(2) then
    raise exception 'not_director' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(s.item order by s.created_at desc)
      from (
        select r.created_at,
               jsonb_build_object(
                 'id', r.id, 'kind', r.kind, 'reason', r.reason, 'details', r.details,
                 'excerpt', r.excerpt, 'target_ref', r.target_ref, 'status', r.status,
                 'created_at', r.created_at, 'resolved_at', r.resolved_at,
                 'resolution_note', r.resolution_note,
                 'reporter', (select jsonb_build_object('id', p.id, 'username', p.username)
                                from public.profiles p where p.id = r.reporter_id),
                 'target', (select jsonb_build_object('id', p.id, 'username', p.username, 'avatar_url', p.avatar_url)
                              from public.profiles p where p.id = r.target_user_id),
                 'target_reports', (select count(*) from public.content_reports z
                                     where r.target_user_id is not null and z.target_user_id = r.target_user_id)
               ) as item
          from public.content_reports r
         where coalesce(p_status, 'open') = 'all' or r.status = coalesce(p_status, 'open')
         order by r.created_at desc
         limit least(greatest(coalesce(p_limit, 100), 1), 300)
      ) s
  ), '[]'::jsonb);
end;
$$;

-- Resolver: arquivar ('dismissed') ou agir ('actioned'). Com p_remove, tira o
-- conteúdo: resenha apagada, comentário retirado, sussurro apagado; num perfil,
-- a bio sai e a foto volta para um avatar padrão. Fecha junto as outras
-- denúncias abertas do mesmo conteúdo.
create or replace function public.director_report_resolve(p_id bigint, p_status text, p_note text default null, p_remove boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r public.content_reports;
  v_removed integer := 0;
begin
  if not public.is_director(2) then
    raise exception 'not_director' using errcode = '42501';
  end if;
  if p_status not in ('dismissed', 'actioned') then
    raise exception 'bad_status' using errcode = '22023';
  end if;
  select * into r from public.content_reports where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if coalesce(p_remove, false) then
    if r.kind = 'review' and r.target_ref is not null then
      delete from public.reviews where id::text = r.target_ref;
    elsif r.kind = 'story_comment' and r.target_ref is not null then
      update public.feed_story_comments set removed_at = now() where id::text = r.target_ref and removed_at is null;
    elsif r.kind = 'whisper' and r.target_ref is not null then
      delete from public.friend_indications where id::text = r.target_ref;
    elsif r.kind = 'user' and r.target_user_id is not null then
      update public.profiles
         set bio = null, avatar_url = '/avatar-sapo.webp', updated_at = now()
       where id = r.target_user_id;
    end if;
    get diagnostics v_removed = row_count;
  end if;

  update public.content_reports
     set status = p_status, resolved_at = now(), resolved_by = auth.uid(),
         resolution_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
   where id = p_id
      or (status = 'open' and kind = r.kind
          and coalesce(target_ref, target_user_id::text) is not distinct from coalesce(r.target_ref, r.target_user_id::text));

  perform director.log('report.resolve', 'content_report', p_id::text,
    jsonb_build_object('kind', r.kind, 'reason', r.reason, 'target', r.target_user_id, 'ref', r.target_ref),
    jsonb_build_object('status', p_status, 'removed', v_removed),
    p_note, false);

  return jsonb_build_object('ok', true, 'removed', v_removed);
end;
$$;

revoke all on function public.director_reports_open_count() from public, anon;
revoke all on function public.director_reports_list(text, integer) from public, anon;
revoke all on function public.director_report_resolve(bigint, text, text, boolean) from public, anon;
grant execute on function public.director_reports_open_count() to authenticated, service_role;
grant execute on function public.director_reports_list(text, integer) to authenticated, service_role;
grant execute on function public.director_report_resolve(bigint, text, text, boolean) to authenticated, service_role;

-- 5. As páginas legais não viram porta de reel ------------------------------
alter table public.reel_doors drop constraint if exists reel_doors_reserved;
alter table public.reel_doors add constraint reel_doors_reserved check (slug not in (
  'auth', 'library', 'add-movies', 'lists', 'profile', 'community', 'jornal',
  'oracle', 'sala', 'poster-poker', 'blefe', 'curadoria', 'diretor', 'premium',
  'category', 'reset-password', 'static', 'core', 'fonts', 'email', 'assets',
  'brand', 'oracles', 'api', 'index', 'offline', '404', 'stremio',
  'privacidade', 'privacy', 'termos', 'terms', 'excluir-conta', 'delete-account', 'sobre', 'about'
));
