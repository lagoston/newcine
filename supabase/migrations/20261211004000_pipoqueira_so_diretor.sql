-- A Pipoqueira, parte 5 (11/12/2026): por enquanto, só a Conta Diretor.
--
-- Pedido do Bruno (10/12/2026, 22h07), com o jogo havia 40 minutos no ar:
-- "remova para todos os usuários, deixe só para o diretor enquanto fazemos
-- ajustes".
--
-- Uma chave só (popcorn_settings.is_open, que nasce desligada) decide se o
-- jogo existe para todo mundo. Desligada, ele existe só para a Conta Diretor:
--   • toda função do jogo já pergunta popcorn_is_bot antes de qualquer coisa e
--     responde "closed": a tranca entra ali, sem mexer em nenhuma delas;
--   • get_persona_world.pop vem nulo para quem não joga, e é por ele que a tela
--     sabe se mostra a pipoqueira tocável, o aquário e o robô;
--   • o banner de quem não joga mostra o casal de mostruário, como antes.
-- Nada é apagado: quem abriu a pipoqueira nesses 40 minutos continua com o que
-- colheu, guardado para quando o jogo abrir.
--
-- Para abrir para todos: update public.popcorn_settings set is_open = true.

create table if not exists public.popcorn_settings (
  id boolean primary key default true check (id),
  is_open boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.popcorn_settings enable row level security;
insert into public.popcorn_settings (id, is_open) values (true, false) on conflict (id) do nothing;

-- o jogo existe para esta pessoa?
create or replace function public.popcorn_allowed(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce((select s.is_open from popcorn_settings s where s.id), false) or public.is_director_user(p_uid);
$function$;
revoke all on function public.popcorn_allowed(uuid) from public, anon, authenticated;

-- A porta de todas as funções do jogo: bot não joga e, com a chave desligada,
-- só a Conta Diretor passa. (O nome ficou o de antes: todas já a chamam.)
create or replace function public.popcorn_is_bot(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from bot_accounts b where b.user_id = p_uid) or not popcorn_allowed(p_uid);
$function$;

-- O que o estúdio precisa saber: nulo para quem não joga (a tela fica como era).
create or replace function public.popcorn_world_json(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when popcorn_allowed(p_uid) then jsonb_build_object(
    'tank', exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank'),
    'robot', popcorn_has_robot(p_uid),
    'fish', coalesce((select jsonb_agg(f.species order by f.caught_at, f.id)
                        from popcorn_fish f
                       where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0), '[]'::jsonb),
    'dead', (select count(*)::int from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) = 0),
    'decor', coalesce((select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
                         from popcorn_owned o join popcorn_shop i on i.id = o.item_id
                        where o.user_id = p_uid and i.kind = 'decor'), '[]'::jsonb),
    'dirty', coalesce((select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                                   when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
                         from popcorn_players pl where pl.user_id = p_uid), 2),
    -- quem nunca abriu a pipoqueira tem o primeiro saquinho esperando
    'ready', coalesce((select popcorn_ready(pl.cook_from, popcorn_period(p_uid)) from popcorn_players pl where pl.user_id = p_uid), 1)
  ) end;
$function$;

-- O banner: o aquário de verdade só de quem joga; os outros, o mostruário.
create or replace function public.get_aquarium(p_owner uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_tank boolean;
begin
  if p_owner is null or not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  v_tank := popcorn_allowed(p_owner) and exists (select 1 from popcorn_owned o where o.user_id = p_owner and o.item_id = 'tank');
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'tank', v_tank,
    'can_collect', v_tank and v_uid is not null and not popcorn_is_bot(v_uid),
    'fish', case when not v_tank then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'sp', f.species, 'hp', popcorn_fish_hp(f.fed_at), 'dead', popcorn_fish_hp(f.fed_at) = 0)
                       order by f.caught_at, f.id)
        from popcorn_fish f
       where f.user_id = p_owner and f.gone_at is null), '[]'::jsonb) end,
    'decor', case when not v_tank then '[]'::jsonb else coalesce((
      select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
        from popcorn_owned o join popcorn_shop i on i.id = o.item_id
       where o.user_id = p_owner and i.kind = 'decor'), '[]'::jsonb) end,
    'dirty', case when not v_tank then 0 else coalesce((
      select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                  when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
        from popcorn_players pl where pl.user_id = p_owner), 2) end
  );
end;
$function$;
