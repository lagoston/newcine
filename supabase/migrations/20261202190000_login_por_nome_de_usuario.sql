-- Login com nome de usuário (02/12/2026).
--
-- Pedido do Bruno: "Vamos permitir login com nome de usuário a partir de
-- agora." O login do site era só por e-mail (o Auth do Supabase só conhece o
-- e-mail), e um usuário que falou com o suporte digitava o @ do perfil.
--
-- Como funciona: a tela de entrar, quando o que foi digitado não tem "@",
-- chama login_email_for_username(nome, senha). Esta função confere a senha no
-- próprio banco (o mesmo bcrypt do Auth, via pgcrypto) e só devolve o e-mail
-- da conta quando a senha bate; aí a tela entra normalmente com e-mail e
-- senha (o Auth do Supabase emite a sessão, com os limites de sempre).
--   • ninguém descobre o e-mail de alguém pelo nome: sem a senha certa a
--     resposta é nula, igual para nome que não existe e para senha errada;
--   • adivinhar senha por aqui tem trava por nome: 8 erros em 15 minutos e o
--     nome fica travado até a janela passar (o login por e-mail continua);
--   • a tabela das tentativas não tem política: só a função mexe nela.
-- Só acréscimos: o APK antigo não chama nada disso e continua igual.

create table if not exists public.username_login_attempts (
  username_key text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now()
);

alter table public.username_login_attempts enable row level security;

comment on table public.username_login_attempts is
  'Erros de senha no login por nome de usuário (02/12/2026): 8 em 15 minutos travam o nome. Só a função login_email_for_username mexe aqui.';

create or replace function public.login_email_for_username(p_username text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  -- o mesmo formato do cadastro (letras, números e _, de 3 a 20); um "@" na
  -- frente ("@DomPaulete13") também vale
  v_key text := lower(regexp_replace(btrim(coalesce(p_username, '')), '^@', ''));
  v_try record;
  v_row record;
begin
  if v_key !~ '^[a-z0-9_]{3,20}$' or coalesce(length(p_password), 0) = 0 or length(p_password) > 200 then
    return null;
  end if;

  select failures, window_start into v_try
  from public.username_login_attempts
  where username_key = v_key;
  if found and v_try.window_start > now() - interval '15 minutes' and v_try.failures >= 8 then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  -- o nome é único com maiúsculas e minúsculas; se um dia houver dois iguais
  -- sem elas, vale o que bate exatamente primeiro
  for v_row in
    select u.email, u.encrypted_password
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(p.username) = v_key
      and u.deleted_at is null
      and u.email is not null
      and coalesce(u.encrypted_password, '') <> ''
    order by (p.username = regexp_replace(btrim(p_username), '^@', '')) desc
    limit 2
  loop
    if extensions.crypt(p_password, v_row.encrypted_password) = v_row.encrypted_password then
      update public.username_login_attempts
      set failures = 0, window_start = now()
      where username_key = v_key;
      return v_row.email;
    end if;
  end loop;

  insert into public.username_login_attempts as a (username_key, failures, window_start)
  values (v_key, 1, now())
  on conflict (username_key) do update
    set failures = case when a.window_start <= now() - interval '15 minutes' then 1 else a.failures + 1 end,
        window_start = case when a.window_start <= now() - interval '15 minutes' then now() else a.window_start end;
  return null;
end;
$$;

comment on function public.login_email_for_username(text, text) is
  'Login com nome de usuário (02/12/2026): devolve o e-mail da conta só se a senha bater; 8 erros em 15 minutos travam o nome (too_many_attempts).';

grant execute on function public.login_email_for_username(text, text) to anon, authenticated;
