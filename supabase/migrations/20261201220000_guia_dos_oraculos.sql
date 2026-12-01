-- O Guia dos Oráculos (01/12/2026): o que cada pessoa já ouviu dos oráculos.
--
-- Pedido do Bruno (01/12/2026, 16h13): "trazer os Oráculos como guias de
-- tutorial que aparecem e indicam os primeiros movimentos que o usuário deve
-- tomar ao abrir a conta [...] é necessário adaptar para usuários ja ativos que
-- não precisam passar por um 'tutorial'. [...] nada massivo e continuo, algo
-- progressivo conforme vão investigando e explorando." Aprovado às 19h06:
-- "Faça todos os ajustes recomendados." O estudo, o roteiro e as regras estão
-- em claude/guia-dos-oraculos.md.
--
-- Só acréscimos: uma tabela nova e três funções novas. Nada que existe muda (o
-- app antigo não percebe nada). Uma tabela própria, e não uma coluna em
-- profiles, porque profiles é legível por qualquer um (política "Public
-- profiles are viewable by everyone") e o que a pessoa já ouviu é só dela.

create table if not exists public.guide_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- as dicas que a pessoa já ouviu (ids curtos: 'chegada', 'titulo', ...)
  seen text[] not null default '{}',
  -- "Chega de dicas" (ou três dicas ignoradas seguidas)
  off boolean not null default false,
  -- a formatura: a Persona nasceu, os três se despediram (ou 30 dias passaram)
  done boolean not null default false,
  -- quando a primeira dica tocou (o guia termina em silêncio 30 dias depois)
  first_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.guide_progress enable row level security;

-- Cada um lê só a própria linha. Ninguém escreve direto: só pela guide_mark
-- (com a RLS ligada e só esta política de leitura, inserir, mudar e apagar
-- ficam fechados para anon e authenticated; a tabela é nova, então não há
-- política antiga para tirar).
create policy "guide_progress_own_read" on public.guide_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

-- O estado do guia de quem chama, numa ida só: quantos títulos tem (com nota e
-- na Watchlist), quantos das prateleiras e em quantos humores (o mesmo número
-- que a Persona usa), se a Persona nasceu, quando a conta foi criada e o que já
-- ouviu. É a única consulta que o guia faz ao abrir.
create or replace function public.get_guide_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rated int;
  v_watch int;
  v_prof record;
  v_moods int;
  v_row public.guide_progress;
begin
  if v_uid is null then
    return null;
  end if;

  select count(*) filter (where um.rating is not null), count(*) filter (where um.rating is null)
    into v_rated, v_watch
    from public.user_movies um
   where um.user_id = v_uid;

  select p.personalidade_completa, p.persona_counted, p.persona_scores, p.created_at
    into v_prof
    from public.profiles p
   where p.id = v_uid;

  -- em quantos humores a pessoa tem algum título das prateleiras
  select count(*) into v_moods
    from jsonb_array_elements(coalesce(v_prof.persona_scores, '[]'::jsonb)) s
   where coalesce((s ->> 'films')::int, 0) > 0;

  select * into v_row from public.guide_progress g where g.user_id = v_uid;

  return jsonb_build_object(
    'rated', coalesce(v_rated, 0),
    'watch', coalesce(v_watch, 0),
    'shelf', coalesce(v_prof.persona_counted, 0),
    'moods', coalesce(v_moods, 0),
    'persona', v_prof.personalidade_completa is not null,
    'created_at', v_prof.created_at,
    'seen', coalesce(to_jsonb(v_row.seen), '[]'::jsonb),
    'off', coalesce(v_row.off, false),
    'done', coalesce(v_row.done, false),
    'first_at', v_row.first_at
  );
end;
$$;

-- Anota o que a pessoa ouviu e o que ela decidiu. Só acrescenta dicas (nunca
-- tira, a não ser no "Rever as dicas" do Perfil, p_reset). p_off e p_done só
-- mudam quando vêm preenchidos. Devolve o estado novo (o mesmo de
-- get_guide_state).
create or replace function public.guide_mark(
  p_keys text[] default '{}',
  p_off boolean default null,
  p_done boolean default null,
  p_reset boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_new text[];
begin
  if v_uid is null then
    return null;
  end if;

  -- só ids curtos e conhecidos no formato; no máximo 40 por vez
  select coalesce(array_agg(distinct k order by k), '{}')
    into v_new
    from unnest((coalesce(p_keys, '{}'::text[]))[1:40]) k
   where k ~ '^[a-z0-9_-]{1,24}$';

  insert into public.guide_progress as g (user_id, seen, off, done, first_at, updated_at)
  values (
    v_uid,
    v_new,
    coalesce(p_off, false),
    coalesce(p_done, false),
    case when cardinality(v_new) > 0 then now() end,
    now()
  )
  on conflict (user_id) do update
     set seen = case
                  when p_reset then excluded.seen
                  else (select coalesce(array_agg(distinct x order by x), '{}')
                          from unnest(g.seen || excluded.seen) x)
                end,
         off = case when p_reset then coalesce(p_off, false) else coalesce(p_off, g.off) end,
         done = case when p_reset then coalesce(p_done, false) else coalesce(p_done, g.done) end,
         first_at = case
                      when p_reset then excluded.first_at
                      else coalesce(g.first_at, excluded.first_at)
                    end,
         updated_at = now();

  return public.get_guide_state();
end;
$$;

-- Sem sessão (anon), as duas devolvem null e não gravam nada (auth.uid() nulo).
grant execute on function public.get_guide_state() to authenticated;
grant execute on function public.guide_mark(text[], boolean, boolean, boolean) to authenticated;
