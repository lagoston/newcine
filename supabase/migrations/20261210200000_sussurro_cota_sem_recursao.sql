-- Conserto da regra dos sussurros (10/12/2026).
-- A migração tickets_aposentados_e_residuos contava os sussurros do dia com
-- uma consulta à própria friend_indications dentro da regra de INSERT, e o
-- Postgres recusa toda inserção com "infinite recursion detected in policy".
-- A conta passa para uma função security definer (lê a tabela sem passar pelas
-- regras) que só responde por quem chama.

create or replace function public.whisper_quota_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select count(*)
            from public.friend_indications s
           where s.from_user_id = auth.uid()
             and s.type = 'movie'
             and s.created_at >= current_date)
         < public.get_user_indication_limit(auth.uid());
$$;
revoke all on function public.whisper_quota_ok() from public, anon;
grant execute on function public.whisper_quota_ok() to authenticated;

drop policy if exists "Users can create recommendations" on public.friend_indications;
create policy "Users can create recommendations"
  on public.friend_indications for insert to authenticated
  with check (
    (select auth.uid()) = from_user_id
    and to_user_id <> from_user_id
    and char_length(coalesce(message, '')) <= 500
    and not public.blocked_with_me(to_user_id)
    and (
      (type = 'movie'
        and public.are_friends(from_user_id, to_user_id)
        and public.whisper_quota_ok())
      or (type = 'friend_request' and exists (
            select 1 from public.friendships f
             where f.requester_id = from_user_id
               and f.addressee_id = to_user_id
               and f.status = 'pending'))
    )
  );
