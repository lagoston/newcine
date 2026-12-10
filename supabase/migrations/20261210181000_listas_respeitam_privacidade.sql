-- Check-up antes da Play Store (10/12/2026; claude/loja-android.md).
-- As listas pessoais seguem a mesma regra da biblioteca: quem tem o perfil
-- "só amigos" mostra as listas só para os amigos. A tela já respeitava isso
-- (get_user_lists_by_id confere assert_can_view), mas a tabela em si ainda era
-- aberta para leitura direta pela API ("Anyone can view all lists").
-- can_view_user_content é a regra da casa: dono, perfil público ou amigo de
-- perfil só-amigos; conta diretor escondida fica de fora.

drop policy if exists "Anyone can view all lists" on public.lists;
drop policy if exists "Listas: quem pode ver o perfil" on public.lists;
create policy "Listas: quem pode ver o perfil"
  on public.lists for select to anon, authenticated
  using (public.can_view_user_content(user_id));

drop policy if exists "Anyone can view all list movies" on public.list_movies;
drop policy if exists "Itens das listas: quem pode ver o perfil" on public.list_movies;
create policy "Itens das listas: quem pode ver o perfil"
  on public.list_movies for select to anon, authenticated
  using (exists (
    select 1 from public.lists l
     where l.id = list_movies.list_id
       and public.can_view_user_content(l.user_id)
  ));
