-- 11/12/2026 — Os pôsteres favoritos: o pôster grande da parede do estúdio.
--
-- Pedido do Bruno: "Vamos ajustar os 4 pôsteres dentro do estúdio, para ao
-- invés de serem 4 pequenos, ser um do tamanho dos 4, que inicialmente fica um
-- espaço vazio com um símbolo de coração dentro, e dentro desse coração um
-- símbolo de '+'. Ao abrir um pôster dentro do modal coleção, terá um botão
-- para favoritar pôster, todos os favoritos rotacionam e aparecem no estúdio
-- do indivíduo."
--
-- - user_poster_favorites: os pôsteres da Coleção que a pessoa favoritou (o
--   mesmo par pôster + efeito de user_posters). Só as funções leem e escrevem.
--   Um favorito que saiu da coleção (troca, recomeço) some sozinho da parede
--   (as leituras cruzam com user_posters) e da tabela no próximo favoritar.
-- - set_poster_favorite(item, efeito, ligar): favorita ou desfavorita um
--   pôster que a pessoa tem. Até 24 favoritos ('full' depois disso).
-- - get_my_posters ganha 'favorite' em cada pôster.
-- - get_persona_world ganha 'fav_posters' (caminho, raridade e efeito, na ordem
--   em que foram favoritados). A chave 'posters' (os 4 últimos ganhos) fica
--   como estava, para o aplicativo instalado antes.

create table if not exists public.user_poster_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id integer not null references public.poster_items(id),
  effect text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id, effect)
);

alter table public.user_poster_favorites enable row level security;
revoke all on table public.user_poster_favorites from anon, authenticated;

create or replace function public.set_poster_favorite(p_item_id integer, p_effect text, p_on boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from user_posters up
                  where up.user_id = v_uid and up.item_id = p_item_id and up.effect = p_effect and up.reset_at is null) then
    return jsonb_build_object('ok', false, 'error', 'not_owned');
  end if;
  -- os favoritos que já não estão na coleção saem da lista
  delete from user_poster_favorites f
   where f.user_id = v_uid
     and not exists (select 1 from user_posters up
                      where up.user_id = f.user_id and up.item_id = f.item_id and up.effect = f.effect and up.reset_at is null);
  if coalesce(p_on, false) then
    select count(*) into v_count from user_poster_favorites where user_id = v_uid;
    if v_count >= 24 and not exists (select 1 from user_poster_favorites
                                      where user_id = v_uid and item_id = p_item_id and effect = p_effect) then
      return jsonb_build_object('ok', false, 'error', 'full', 'max', 24);
    end if;
    insert into user_poster_favorites (user_id, item_id, effect) values (v_uid, p_item_id, p_effect)
    on conflict do nothing;
  else
    delete from user_poster_favorites where user_id = v_uid and item_id = p_item_id and effect = p_effect;
  end if;
  return jsonb_build_object('ok', true, 'favorite', coalesce(p_on, false),
                            'count', (select count(*) from user_poster_favorites where user_id = v_uid));
end;
$function$;

revoke all on function public.set_poster_favorite(integer, text, boolean) from public, anon;
grant execute on function public.set_poster_favorite(integer, text, boolean) to authenticated;

-- get_my_posters: cada pôster diz se é favorito
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_my_posters()'::regprocedure);
  v_old constant text := '''staked'', poker_poster_staked(up.user_id, up.item_id, up.effect))';
  v_new constant text := '''staked'', poker_poster_staked(up.user_id, up.item_id, up.effect),
           ''favorite'', exists (select 1 from user_poster_favorites f where f.user_id = up.user_id and f.item_id = up.item_id and f.effect = up.effect))';
begin
  if position('user_poster_favorites' in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'get_my_posters mudou: o fim do pôster não está lá';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;

-- get_persona_world: os favoritos para o pôster grande da parede
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_persona_world(uuid)'::regprocedure);
  v_old constant text := '    -- o arranjo (15/11/2026)';
  v_new constant text := '    -- o pôster grande da parede (11/12/2026): os favoritos da Coleção que a pessoa ainda tem,
    -- na ordem em que foram favoritados (eles se revezam no quadro)
    ''fav_posters'', (select coalesce(jsonb_agg(jsonb_build_object(''path'', pi.file_path, ''rarity'', pi.rarity, ''effect'', f.effect)
                                              order by f.created_at, f.item_id), ''[]''::jsonb)
                      from user_poster_favorites f
                      join user_posters up on up.user_id = f.user_id and up.item_id = f.item_id and up.effect = f.effect and up.reset_at is null
                      join poster_items pi on pi.id = f.item_id
                     where f.user_id = p_user_id),
    -- o arranjo (15/11/2026)';
begin
  if position('fav_posters' in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'get_persona_world mudou: o arranjo não está lá';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;
