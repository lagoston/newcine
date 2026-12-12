-- Conquistas de Jogos que dão itens, as da pesca e o baú (12/12/2026).
--
-- Pedido do Bruno (11/12, 23h44): "investigue perks de jogos e conquistas [...]
-- como balatro [...] que as conquistas desbloqueiam itens [...] para reformular
-- as conquistas dos jogos [...] Vamos respeitar as conquistas que ja foram
-- ganhas [...] precisamos adicionar as conquistas da pesca [...] pescou todos os
-- peixes". Depois (12/12, 00h03): "As recompensas estão muito altas [...] de uma
-- leve ajustada, e precisamos avisar os que vao ganhar as recompensas atrasadas
-- que as tags de jogos estão dando itens agora, e dar uma bauzinho habbo pra
-- eles abrirem referentes as tags ja ganhas". Aprovou a proposta revisada (doc
-- "Proposta: conquistas dos jogos do CineOracle") às 00h25: "Aplicar".
--
--   • game_tag_rewards: o que cada conquista de Jogos dá. Degraus: bronze 3
--     fichas comuns (pesca 2 pipocas), prata 1 especial (pesca 4 pipocas ou um
--     enfeite), ouro 2 especiais (pesca 6 pipocas), ouro mais alto o kit do jogo
--     + 1 lendária (pesca Kit Pescador + 8 pipocas), secreta 1 especial (pesca um
--     enfeite). Ficha lendária só no topo: as 54 carteiras somavam 0 lendárias.
--   • Toda conquista de Jogos ganha vira um baú (game_tag_chests); o prêmio só
--     entra quando o baú é aberto (game_tag_chest_open), uma vez só por tag
--     (game_tag_chest_items é único por pessoa e tag).
--   • Quem já tinha tags de Jogos ganha um baú "retro" com tudo de uma vez e o
--     sussurro novo 'game_chest' (game_tag_retro_chests_send, rodado depois do
--     site novo no ar).
--   • Itens (kits e enfeites) ficam em game_tag_item_grants. O que ainda não
--     existe na loja fica pendente e é entregue por game_tag_item_backfill()
--     quando a arte entrar (ninguém está perto das conquistas que dão item).
--   • Pôquer: Seven Nights passa a valer torneio, mesa livre ou sala; Card Shark
--     passa a "3 torneios vencidos na primeira tentativa do dia" (20 vitórias
--     era impossível: o ciclo tem 9 pôsteres); nova Home Game (vencer uma sala
--     com 2 ou mais amigos).
--   • Jackpot: nova secreta Close Encounters. A proposta dizia "ficha voadora 7
--     dias seguidos", mas nem todo dia tem ficha (e elas param acima de 150
--     pôsteres), então seria impossível; vale pegar 30 fichas voadoras (o
--     recorde era 15).
--   • Pesca: 11 conquistas novas (fonte 'fishing'), conferidas a cada peixe que
--     entra no balde e a cada comida.
--
-- Para desfazer: drop trigger game_tag_chest_on_unlock on user_special_tags;
-- drop trigger popcorn_fish_game_tags on popcorn_fish; drop trigger
-- popcorn_board_game_tags on popcorn_boards; drop trigger
-- jackpot_ufo_game_tags on jackpot_ufo_days; drop trigger poker_free_game_tags on
-- poker_free_reports; drop trigger poker_room_game_tags on poker_rooms; delete
-- from special_tags where id in (as 13 novas); volte poker_award_marks e
-- game_tag_metric às definições de antes (guardadas nas notas da tarefa); drop table
-- game_tag_item_grants, game_tag_chest_items, game_tag_chests, game_tag_rewards.

-- ---------------------------------------------------------------------------
-- 1. As conquistas novas e as duas regras que mudam
-- ---------------------------------------------------------------------------
insert into public.special_tags (id, name, emoji, category, requirement_type, requirement_data,
                                 description, description_pt, requirement_description, requirement_description_pt, starts_at)
values
  ('jackpot-close-encounters', 'Close Encounters', '🛸', 'games', 'custom',
   '{"source":"jackpot","metric":"ufo_catches","goal":30,"secret":true}',
   'Thirty chips caught in mid-air. They keep coming back for you.',
   'Trinta fichas pegas no ar. Elas voltam por sua causa.',
   'Catch 30 flying chips', 'Pegue 30 fichas voadoras', now()),
  ('poker-home-game', 'Home Game', '🃏', 'games', 'custom',
   '{"source":"poker","mark":"home_game"}',
   'You beat your friends at your own table. Expect a rematch.',
   'Venceu os amigos na mesa de casa. Prepare-se para a revanche.',
   'Win a room with 2 or more friends', 'Vença uma sala com 2 ou mais amigos', now()),
  ('fishing-hooked', 'Hooked', '🪝', 'games', 'custom',
   '{"source":"fishing","metric":"fish_species","goal":5}',
   'Five kinds of fish. The lake has your attention now.',
   'Cinco tipos de peixe. O lago já tem a sua atenção.',
   'Catch 5 different species', 'Pesque 5 espécies diferentes', now()),
  ('fishing-every-corner', 'Every Corner', '🗺️', 'games', 'custom',
   '{"source":"fishing","metric":"fish_zones","goal":9}',
   'Not a corner of the lake left untried.',
   'Nenhum canto do lago ficou sem anzol.',
   'Catch a fish in all 9 parts of the lake', 'Pesque nas 9 regiões do lago', now()),
  ('fishing-wanderer', 'Wanderer', '🧭', 'games', 'custom',
   '{"source":"fishing","metric":"fish_places","goal":3}',
   'Three waters, one rod.',
   'Três águas, uma vara só.',
   'Catch a fish in 3 different places', 'Pesque em 3 lugares diferentes', now()),
  ('fishing-full-tank', 'Full Tank', '🐠', 'games', 'custom',
   '{"source":"fishing","metric":"fish_alive","goal":8}',
   'Eight fish at once. Not a drop of room left.',
   'Oito peixes de uma vez. Não cabe mais nenhuma gota.',
   'Have 8 fish alive in the aquarium at the same time', 'Tenha 8 peixes vivos no aquário ao mesmo tempo', now()),
  ('fishing-storm-chaser', 'Storm Chaser', '🌧️', 'games', 'custom',
   '{"source":"fishing","metric":"fish_weather","goal":4}',
   'You fished every kind of sky.',
   'Pescou debaixo de todo tipo de céu.',
   'Catch the 4 weather fish: flying fish, betta, piranha and marlin', 'Pesque os 4 peixes de tempo marcado: voador, peixe-de-briga, piranha e marlim', now()),
  ('fishing-night-shift', 'Night Shift', '🦉', 'games', 'custom',
   '{"source":"fishing","metric":"fish_night","goal":3}',
   'The lake after dark has no secrets for you.',
   'O lago de madrugada não tem segredo para você.',
   'Catch the 3 fish with set hours: giant catfish, anglerfish and pocket shark', 'Pesque os 3 peixes de hora marcada: bagre gigante, peixe-pescador e tubarão de bolso', now()),
  ('fishing-big-fish', 'Big Fish', '🐡', 'games', 'custom',
   '{"source":"fishing","metric":"fish_giants","goal":3}',
   'Three giants raised by hand. Tim Burton would approve.',
   'Três gigantes criados à mão. O Tim Burton aprovaria.',
   'Raise 3 fish to giant size', 'Crie 3 peixes até o tamanho gigante', now()),
  ('fishing-angler', 'Angler', '🎣', 'games', 'custom',
   '{"source":"fishing","metric":"fish_total","goal":50}',
   'Fifty fish out of the water. The rod is part of your hand.',
   'Cinquenta peixes fora d''água. A vara já é parte da mão.',
   'Catch 50 fish', 'Pesque 50 peixes', now()),
  ('fishing-leviathan', 'Leviathan', '🐋', 'games', 'custom',
   '{"source":"fishing","metric":"fish_legends","goal":2}',
   'Both giants of the deep came up on your line.',
   'Os dois gigantes do fundo subiram na sua linha.',
   'Catch the dwarf orca and the dwarf sperm whale', 'Pesque a orca nanica e o cachalote nanico', now()),
  ('fishing-whole-ocean', 'The Whole Ocean', '🌊', 'games', 'custom',
   '{"source":"fishing","metric":"fish_species","goal":15}',
   'Every fish in the lake has met you.',
   'Todo peixe do lago já te conhece.',
   'Catch all 15 fish', 'Pesque todos os 15 peixes', now()),
  ('fishing-peace-treaty', 'Peace Treaty', '🫧', 'games', 'custom',
   '{"source":"fishing","mark":"peace_treaty","secret":true}',
   'A giant shark and a whale sharing water. Diplomacy.',
   'Um tubarão gigante e uma baleia dividindo a água. Diplomacia.',
   'Keep a giant pocket shark alive together with a whale', 'Tenha o tubarão de bolso gigante vivo junto de uma baleia', now())
on conflict (id) do nothing;

-- Poker Face é a secreta do pôquer (o texto só aparece depois de ganha).
update public.special_tags set requirement_data = requirement_data || '{"secret":true}'
 where id = 'poker-oscar-bluff';

-- As duas que ninguém tem mudam de regra.
update public.special_tags
   set requirement_description = 'Play poker on 7 days in a row: tournament, free table or room (Brasília time)',
       requirement_description_pt = 'Jogue pôquer 7 dias seguidos: torneio, mesa livre ou sala (dia de Brasília)',
       description = 'Seven straight nights at the table. I don''t watch that many films a week.',
       description_pt = 'Sete noites seguidas na mesa. Nem eu vejo tanto filme numa semana.'
 where id = 'poker-seven-nights';

update public.special_tags
   set requirement_data = '{"source":"poker","metric":"poker_first_attempt_wins","goal":3}',
       requirement_description = 'Win 3 tournaments on your first attempt of the day',
       requirement_description_pt = 'Vença 3 torneios na primeira tentativa do dia',
       description = 'Three tournaments taken on the first try. Nobody saw it coming.',
       description_pt = 'Três torneios levados de primeira. Ninguém viu chegar.'
 where id = 'poker-card-shark';

-- ---------------------------------------------------------------------------
-- 2. O que cada conquista dá
-- ---------------------------------------------------------------------------
create table if not exists public.game_tag_rewards (
  tag_id text primary key references public.special_tags (id) on delete cascade,
  tier text not null check (tier in ('bronze', 'silver', 'gold', 'top', 'secret')),
  tickets integer not null default 0 check (tickets >= 0),
  special integer not null default 0 check (special >= 0),
  legend integer not null default 0 check (legend >= 0),
  popcorn integer not null default 0 check (popcorn >= 0),
  -- 'popcorn:<id de popcorn_shop>' ou 'kit:<id de cobra_kits>'
  items text[] not null default '{}'
);

alter table public.game_tag_rewards enable row level security;
drop policy if exists game_tag_rewards_read on public.game_tag_rewards;
create policy game_tag_rewards_read on public.game_tag_rewards for select to anon, authenticated using (true);
grant select on public.game_tag_rewards to anon, authenticated;

insert into public.game_tag_rewards (tag_id, tier, tickets, special, legend, popcorn, items) values
  ('jackpot-gambler', 'bronze', 3, 0, 0, 0, '{}'),
  ('jackpot-croupier', 'bronze', 3, 0, 0, 0, '{}'),
  ('jackpot-lucky-charm', 'silver', 0, 1, 0, 0, '{}'),
  ('jackpot-black-market', 'silver', 0, 1, 0, 0, '{}'),
  ('jackpot-shiny-hunter', 'silver', 0, 1, 0, 0, '{}'),
  ('jackpot-curator', 'silver', 0, 1, 0, 0, '{}'),
  ('jackpot-jackpot', 'gold', 0, 2, 0, 0, '{}'),
  ('jackpot-alchemist', 'gold', 0, 2, 0, 0, '{}'),
  ('jackpot-high-roller', 'top', 0, 0, 1, 0, '{kit:roulette}'),
  ('jackpot-close-encounters', 'secret', 0, 1, 0, 0, '{}'),
  ('poker-seven-nights', 'bronze', 3, 0, 0, 0, '{}'),
  ('poker-home-game', 'bronze', 3, 0, 0, 0, '{}'),
  ('poker-first-win', 'silver', 0, 1, 0, 0, '{}'),
  ('poker-fox-hunter', 'silver', 0, 1, 0, 0, '{}'),
  ('poker-clean-sweep', 'silver', 0, 1, 0, 0, '{}'),
  ('poker-high-stakes', 'gold', 0, 2, 0, 0, '{}'),
  ('poker-royal-flush', 'gold', 0, 2, 0, 0, '{}'),
  ('poker-card-shark', 'gold', 0, 2, 0, 0, '{}'),
  ('poker-full-house', 'top', 0, 0, 1, 0, '{kit:green-table}'),
  ('poker-oscar-bluff', 'secret', 0, 1, 0, 0, '{}'),
  ('fishing-hooked', 'bronze', 0, 0, 0, 2, '{}'),
  ('fishing-every-corner', 'bronze', 0, 0, 0, 2, '{}'),
  ('fishing-wanderer', 'bronze', 0, 0, 0, 2, '{}'),
  ('fishing-full-tank', 'silver', 0, 0, 0, 4, '{}'),
  ('fishing-storm-chaser', 'silver', 0, 0, 0, 4, '{}'),
  ('fishing-night-shift', 'silver', 0, 0, 0, 4, '{}'),
  ('fishing-big-fish', 'silver', 0, 0, 0, 0, '{popcorn:decor-trophy}'),
  ('fishing-angler', 'gold', 0, 0, 0, 6, '{}'),
  ('fishing-leviathan', 'gold', 0, 0, 0, 6, '{}'),
  ('fishing-whole-ocean', 'top', 0, 0, 0, 8, '{popcorn:kit-fisher}'),
  ('fishing-peace-treaty', 'secret', 0, 0, 0, 0, '{popcorn:decor-bottle}')
on conflict (tag_id) do update
  set tier = excluded.tier, tickets = excluded.tickets, special = excluded.special,
      legend = excluded.legend, popcorn = excluded.popcorn, items = excluded.items;

-- ---------------------------------------------------------------------------
-- 3. Os baús
-- ---------------------------------------------------------------------------
create table if not exists public.game_tag_chests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('retro', 'unlock')),
  created_at timestamptz not null default now(),
  opened_at timestamptz
);
create index if not exists game_tag_chests_closed on public.game_tag_chests (user_id) where opened_at is null;
alter table public.game_tag_chests enable row level security;
revoke all on public.game_tag_chests from anon, authenticated;

-- Uma linha por tag dentro do baú, com o prêmio congelado na hora do baú.
-- Único por pessoa e tag: nenhuma tag paga duas vezes.
create table if not exists public.game_tag_chest_items (
  chest_id bigint not null references public.game_tag_chests (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  tag_id text not null references public.special_tags (id) on delete cascade,
  tickets integer not null default 0,
  special integer not null default 0,
  legend integer not null default 0,
  popcorn integer not null default 0,
  items text[] not null default '{}',
  primary key (chest_id, tag_id),
  unique (user_id, tag_id)
);
alter table public.game_tag_chest_items enable row level security;
revoke all on public.game_tag_chest_items from anon, authenticated;

-- Kits e enfeites ganhos. granted_at nulo = o item ainda não existe na loja;
-- game_tag_item_backfill() entrega quando existir.
create table if not exists public.game_tag_item_grants (
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  tag_id text references public.special_tags (id) on delete set null,
  created_at timestamptz not null default now(),
  granted_at timestamptz,
  primary key (user_id, item)
);
alter table public.game_tag_item_grants enable row level security;
revoke all on public.game_tag_item_grants from anon, authenticated;

-- Entrega um item; false quando ele ainda não existe (fica pendente).
create or replace function public.game_tag_item_apply(p_uid uuid, p_item text)
returns boolean
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_kind text := split_part(p_item, ':', 1);
  v_id text := substr(p_item, length(split_part(p_item, ':', 1)) + 2);
  it popcorn_shop;
  k cobra_kits;
begin
  if v_kind = 'popcorn' then
    select * into it from popcorn_shop where id = v_id;
    if not found then
      return false;
    end if;
    insert into popcorn_owned (user_id, item_id) values (p_uid, it.id) on conflict do nothing;
    if it.kind = 'kit' then
      insert into user_cosmetic_unlocks (user_id, category, cosmetic_id, source)
      values (p_uid, 'frame', it.frame_id, 'tag'), (p_uid, 'banner', it.banner_id, 'tag')
      on conflict do nothing;
    end if;
    return true;
  elsif v_kind = 'kit' then
    select * into k from cobra_kits where id = v_id and is_active;
    if not found then
      return false;
    end if;
    insert into user_cosmetic_unlocks (user_id, category, cosmetic_id, source)
    values (p_uid, 'frame', k.frame_id, 'tag'), (p_uid, 'banner', k.banner_id, 'tag')
    on conflict do nothing;
    return true;
  end if;
  return false;
end;
$fn$;
revoke all on function public.game_tag_item_apply(uuid, text) from public, anon, authenticated;

create or replace function public.game_tag_item_backfill()
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  g record;
  n int := 0;
begin
  for g in select * from game_tag_item_grants where granted_at is null loop
    if game_tag_item_apply(g.user_id, g.item) then
      update game_tag_item_grants set granted_at = now() where user_id = g.user_id and item = g.item;
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$fn$;
revoke all on function public.game_tag_item_backfill() from public, anon, authenticated;

-- Põe as tags num baú novo (as que já têm baú ficam de fora). Devolve o id do
-- baú, ou null quando não sobrou nada para pôr.
create or replace function public.game_tag_chest_make(p_uid uuid, p_kind text, p_tags text[])
returns bigint
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_id bigint;
  v_tags text[];
begin
  select coalesce(array_agg(r.tag_id order by r.tag_id), '{}') into v_tags
    from game_tag_rewards r
   where r.tag_id = any (p_tags)
     and not exists (select 1 from game_tag_chest_items i where i.user_id = p_uid and i.tag_id = r.tag_id);
  if cardinality(v_tags) = 0 then
    return null;
  end if;
  insert into game_tag_chests (user_id, kind) values (p_uid, p_kind) returning id into v_id;
  insert into game_tag_chest_items (chest_id, user_id, tag_id, tickets, special, legend, popcorn, items)
  select v_id, p_uid, r.tag_id, r.tickets, r.special, r.legend, r.popcorn, r.items
    from game_tag_rewards r where r.tag_id = any (v_tags)
  on conflict do nothing;
  return v_id;
end;
$fn$;
revoke all on function public.game_tag_chest_make(uuid, text, text[]) from public, anon, authenticated;

-- Cada conquista de Jogos nova vira um baú (o aviso continua sendo o "Tag
-- desbloqueada" de sempre; o baú espera nele e no Tag Pins).
create or replace function public.trigger_game_tag_chest()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  st special_tags;
begin
  if coalesce(current_setting('cineoracle.game_chest_off', true), '') = 'on' then
    return null;
  end if;
  select * into st from special_tags where id = new.tag_id;
  if not found or st.category is distinct from 'games' then
    return null;
  end if;
  if (st.starts_at is not null and st.starts_at > now()) or (st.ends_at is not null and st.ends_at <= now()) then
    return null;
  end if;
  if exists (select 1 from bot_accounts b where b.user_id = new.user_id) or is_director_user(new.user_id) then
    return null;
  end if;
  perform game_tag_chest_make(new.user_id, 'unlock', array[new.tag_id]);
  return null;
exception when others then
  raise warning 'game tag chest: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists game_tag_chest_on_unlock on public.user_special_tags;
create trigger game_tag_chest_on_unlock
  after insert on public.user_special_tags
  for each row execute function public.trigger_game_tag_chest();

-- Os baús fechados de quem está logado, com o que cada um tem.
create or replace function public.game_tag_chests_mine()
returns jsonb
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'kind', c.kind,
           'created_at', c.created_at,
           'items', (select coalesce(jsonb_agg(jsonb_build_object(
                              'tag_id', i.tag_id, 'name', st.name, 'emoji', st.emoji,
                              'source', st.requirement_data ->> 'source',
                              'tickets', i.tickets, 'special', i.special, 'legend', i.legend,
                              'popcorn', i.popcorn, 'items', to_jsonb(i.items)) order by i.tag_id), '[]'::jsonb)
                       from game_tag_chest_items i join special_tags st on st.id = i.tag_id
                      where i.chest_id = c.id)) order by c.id), '[]'::jsonb)
    from game_tag_chests c
   where c.user_id = auth.uid() and c.opened_at is null;
$fn$;
revoke all on function public.game_tag_chests_mine() from public, anon;
grant execute on function public.game_tag_chests_mine() to authenticated;

-- Abre o baú: paga tudo de uma vez, uma vez só.
create or replace function public.game_tag_chest_open(p_chest bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  c game_tag_chests;
  v_t int;
  v_s int;
  v_l int;
  v_p int;
  v_item text;
  v_items jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select * into c from game_tag_chests where id = p_chest and user_id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if c.opened_at is not null then
    return jsonb_build_object('ok', false, 'error', 'opened');
  end if;
  select coalesce(sum(tickets), 0), coalesce(sum(special), 0), coalesce(sum(legend), 0), coalesce(sum(popcorn), 0)
    into v_t, v_s, v_l, v_p
    from game_tag_chest_items where chest_id = c.id;
  if v_t + v_s + v_l > 0 then
    perform jackpot_wallet_row(v_uid);
    update jackpot_wallets
       set tickets = tickets + v_t, special_tickets = special_tickets + v_s,
           legend_tickets = legend_tickets + v_l, updated_at = now()
     where user_id = v_uid;
  end if;
  if v_p > 0 then
    perform popcorn_player(v_uid);
    update popcorn_players set popcorn = popcorn + v_p, updated_at = now() where user_id = v_uid;
    insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, v_p, 'tag', 'chest:' || c.id);
  end if;
  for v_item in
    select distinct unnest(i.items) from game_tag_chest_items i where i.chest_id = c.id
  loop
    insert into game_tag_item_grants (user_id, item, tag_id)
    values (v_uid, v_item, (select i.tag_id from game_tag_chest_items i where i.chest_id = c.id and v_item = any (i.items) limit 1))
    on conflict do nothing;
    if game_tag_item_apply(v_uid, v_item) then
      update game_tag_item_grants set granted_at = coalesce(granted_at, now()) where user_id = v_uid and item = v_item;
    end if;
  end loop;
  update game_tag_chests set opened_at = now() where id = c.id;
  select coalesce(jsonb_agg(jsonb_build_object(
           'tag_id', i.tag_id, 'name', st.name, 'emoji', st.emoji, 'source', st.requirement_data ->> 'source',
           'tickets', i.tickets, 'special', i.special, 'legend', i.legend, 'popcorn', i.popcorn,
           'items', to_jsonb(i.items)) order by i.tag_id), '[]'::jsonb)
    into v_items
    from game_tag_chest_items i join special_tags st on st.id = i.tag_id
   where i.chest_id = c.id;
  return jsonb_build_object('ok', true, 'chest', c.id, 'items', v_items,
                            'totals', jsonb_build_object('tickets', v_t, 'special', v_s, 'legend', v_l, 'popcorn', v_p));
end;
$fn$;
revoke all on function public.game_tag_chest_open(bigint) from public, anon;
grant execute on function public.game_tag_chest_open(bigint) to authenticated;

-- O sussurro do baú dos que já tinham tags.
alter table public.friend_indications
  drop constraint recommendations_type_check,
  add constraint recommendations_type_check check (type = any (array[
    'movie', 'friend_request', 'new_episode', 'tag_unlocked', 'story_like', 'story_comment', 'story_reply', 'whisper_like',
    'jackpot_invite', 'poster_trade', 'poster_trade_result', 'poker_invite', 'popcorn_launch', 'game_chest']));

-- Um baú por pessoa com as tags de Jogos que ela já tinha, e o sussurro.
-- Roda uma vez, depois do site novo no ar. p_only: ensaio com uma pessoa só.
create or replace function public.game_tag_retro_chests_send(p_only uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  r record;
  v_chest bigint;
  v_people int := 0;
  v_tags int := 0;
begin
  for r in
    select u.user_id, array_agg(u.tag_id order by u.tag_id) as tags
      from user_special_tags u
      join special_tags st on st.id = u.tag_id and st.category = 'games'
     where not exists (select 1 from bot_accounts b where b.user_id = u.user_id)
       and not is_director_user(u.user_id)
       and (p_only is null or u.user_id = p_only)
     group by u.user_id
  loop
    v_chest := game_tag_chest_make(r.user_id, 'retro', r.tags);
    if v_chest is not null then
      v_people := v_people + 1;
      v_tags := v_tags + (select count(*) from game_tag_chest_items i where i.chest_id = v_chest);
      insert into friend_indications (from_user_id, to_user_id, type, tag_category, message, read)
      values (null, r.user_id, 'game_chest', 'games', null, false);
    end if;
  end loop;
  return jsonb_build_object('people', v_people, 'tags', v_tags);
end;
$fn$;
revoke all on function public.game_tag_retro_chests_send(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. As métricas novas
-- ---------------------------------------------------------------------------
create or replace function public.game_tag_metric(p_uid uuid, p_metric text)
returns integer
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  case p_metric
    when 'spins' then
      return (select count(*) from jackpot_pulls p
               where p.user_id = p_uid and not p.voided and p.kind in ('normal', 'special'));
    when 'lucky_spins' then
      return (select count(*) from jackpot_pulls p
               where p.user_id = p_uid and not p.voided and p.lucky);
    -- 15/11/2026 (noite): a maior fila de Giros da Sorte seguidos que deram
    -- lendário (os giros com ficha no meio não quebram a fila).
    when 'lucky_legendary_streak' then
      return coalesce((
        select max(r.n) from (
          select count(*) as n from (
            select p.rarity,
                   row_number() over (order by p.id)
                   - row_number() over (partition by (p.rarity = 'legendary') order by p.id) as grp
              from jackpot_pulls p
             where p.user_id = p_uid and not p.voided and p.lucky) q
           where q.rarity = 'legendary'
           group by q.grp) r), 0);
    when 'legendary_pulls' then
      return (select count(*) from jackpot_pulls p
               where p.user_id = p_uid and not p.voided and p.rarity = 'legendary');
    when 'effect_posters' then
      return (select count(*) from user_posters up join poster_items pi on pi.id = up.item_id
               where up.user_id = p_uid and up.reset_at is null and pi.exclusive is null and up.effect <> 'none');
    when 'posters' then
      return (select count(*) from user_posters up join poster_items pi on pi.id = up.item_id
               where up.user_id = p_uid and up.reset_at is null and pi.exclusive is null);
    -- 15/11/2026 (noite): pôsteres diferentes (o mesmo pôster com e sem efeito conta uma vez).
    when 'poster_items' then
      return (select count(distinct up.item_id) from user_posters up join poster_items pi on pi.id = up.item_id
               where up.user_id = p_uid and up.reset_at is null and pi.exclusive is null);
    when 'trades' then
      return coalesce((select c.value from game_tag_counters c where c.user_id = p_uid and c.metric = 'trades'), 0);
    -- 15/11/2026 (noite): com quantas pessoas diferentes já trocou.
    when 'trade_partners' then
      return (select count(*) from game_tag_trade_partners g where g.user_id = p_uid);
    -- 04/11/2026: contratos da Cobra (o histórico não some; um reset não tira a tag).
    when 'contracts' then
      return (select count(*) from jackpot_contracts c where c.user_id = p_uid);
    when 'contract_legendaries' then
      return (select count(*) from jackpot_contracts c where c.user_id = p_uid and c.rarity_out = 'legendary');
    -- 12/12/2026: Close Encounters, as fichas voadoras pegas.
    when 'ufo_catches' then
      return (select count(*) from jackpot_ufo_days d where d.user_id = p_uid and d.caught_at is not null);
    -- Do Pôster Poker (só para o progresso no modal; quem concede é o fim do
    -- torneio, poker_award_marks — as mesmas contas de lá).
    when 'poker_wins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won');
    when 'poker_posters' then
      return (select count(distinct up.item_id) from user_posters up join poster_items pi on pi.id = up.item_id
               where up.user_id = p_uid and up.reset_at is null and up.effect = 'gold' and pi.exclusive = 'poker');
    -- 15/11/2026: as três que passaram a pedir mais de uma vez.
    when 'poker_fox' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and poker_summary_fox(x.summary));
    when 'poker_sweeps' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and poker_summary_sweep(x.summary));
    when 'poker_stake_wins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won' and x.stake_kind = 'poster');
    -- 15/11/2026 (noite): os feitos.
    when 'poker_perfect_allins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won' and poker_summary_perfect_allin(x.summary));
    when 'poker_fox_finals' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won' and poker_summary_fox_final(x.summary));
    when 'poker_first_try_wins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won'
                 and not exists (select 1 from poker_bounty_matches y
                                  where y.user_id = x.user_id and y.week = x.week and y.id <> x.id and y.created_at < x.created_at));
    -- 12/12/2026: Card Shark, torneios vencidos na primeira tentativa do dia.
    when 'poker_first_attempt_wins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won' and x.attempt = 1);
    when 'poker_legendary_stake_wins' then
      return (select count(*) from poker_bounty_matches x
               where x.user_id = p_uid and x.week is not null and x.status = 'won'
                 and x.rarity = 'legendary' and x.stake_kind = 'poster');
    -- 12/12/2026: a pesca. Todo peixe que sai da água vira uma linha em
    -- popcorn_fish (guardado, vendido ou comido), então tudo se conta dali.
    when 'fish_total' then
      return (select count(*) from popcorn_fish f where f.user_id = p_uid);
    when 'fish_species' then
      return (select count(distinct f.species) from popcorn_fish f where f.user_id = p_uid);
    when 'fish_weather' then
      return (select count(distinct f.species) from popcorn_fish f
               where f.user_id = p_uid and f.species in ('flying', 'betta', 'piranha', 'marlin'));
    when 'fish_night' then
      return (select count(distinct f.species) from popcorn_fish f
               where f.user_id = p_uid and f.species in ('catfish', 'angler', 'shark'));
    when 'fish_legends' then
      return (select count(distinct f.species) from popcorn_fish f
               where f.user_id = p_uid and f.species in ('orca', 'whale'));
    when 'fish_alive' then
      return (select count(*) from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0);
    when 'fish_giants' then
      return (select count(*) from popcorn_fish f where f.user_id = p_uid and f.growth >= 7);
    -- as regiões e os lugares: os lances em que havia peixe na água
    when 'fish_zones' then
      return (select count(distinct b.picked) from popcorn_boards b
               where b.user_id = p_uid and b.picked is not null and b.pending is not null and b.resolved_at is not null);
    when 'fish_places' then
      return (select count(distinct split_part(b.block, ':', 1)) from popcorn_boards b
               where b.user_id = p_uid and b.picked is not null and b.pending is not null and b.resolved_at is not null);
    else
      return null;
  end case;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5. Quem concede
-- ---------------------------------------------------------------------------
-- Concede uma tag de Jogos se ela existe e está na janela. Devolve true quando
-- entrou agora.
create or replace function public.game_tag_grant(p_uid uuid, p_tag text)
returns boolean
language plpgsql
security definer
set search_path = public
as $fn$
declare
  n int;
begin
  if p_uid is null or exists (select 1 from bot_accounts b where b.user_id = p_uid) or is_director_user(p_uid) then
    return false;
  end if;
  insert into user_special_tags (user_id, tag_id, is_permanent)
  select p_uid, st.id, true from special_tags st
   where st.id = p_tag and st.category = 'games'
     and (st.starts_at is null or st.starts_at <= now())
     and (st.ends_at is null or st.ends_at > now())
  on conflict (user_id, tag_id) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end;
$fn$;
revoke all on function public.game_tag_grant(uuid, text) from public, anon, authenticated;

-- A pesca: confere as 11 depois de cada peixe e de cada comida.
create or replace function public.award_fishing_game_tags(p_uid uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $fn$
declare
  r record;
  v_values jsonb := '{}'::jsonb;
  v_new text[] := '{}';
begin
  if p_uid is null or exists (select 1 from bot_accounts b where b.user_id = p_uid) or is_director_user(p_uid) then
    return v_new;
  end if;
  for r in
    select st.id, st.requirement_data ->> 'metric' as metric, (st.requirement_data ->> 'goal')::int as goal,
           st.requirement_data ->> 'mark' as mark
      from special_tags st
     where st.category = 'games'
       and st.requirement_data ->> 'source' = 'fishing'
       and st.starts_at <= now()
       and (st.ends_at is null or st.ends_at > now())
       and not exists (select 1 from user_special_tags u where u.user_id = p_uid and u.tag_id = st.id)
     order by st.id
  loop
    if r.mark = 'peace_treaty' then
      -- um tubarão de bolso gigante vivo e uma baleia (orca ou cachalote) viva juntos
      if exists (select 1 from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and f.species = 'shark' and f.growth >= 7 and popcorn_fish_hp(f.fed_at) > 0)
         and exists (select 1 from popcorn_fish f where f.user_id = p_uid and f.gone_at is null and f.species in ('orca', 'whale') and popcorn_fish_hp(f.fed_at) > 0) then
        if game_tag_grant(p_uid, r.id) then
          v_new := v_new || r.id;
        end if;
      end if;
    elsif r.metric is not null then
      if not v_values ? r.metric then
        v_values := v_values || jsonb_build_object(r.metric, game_tag_metric(p_uid, r.metric));
      end if;
      if coalesce((v_values ->> r.metric)::int, 0) >= r.goal and game_tag_grant(p_uid, r.id) then
        v_new := v_new || r.id;
      end if;
    end if;
  end loop;
  return v_new;
end;
$fn$;
revoke all on function public.award_fishing_game_tags(uuid) from public, anon, authenticated;

create or replace function public.trigger_fishing_game_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  perform award_fishing_game_tags(new.user_id);
  return null;
exception when others then
  -- a conquista é enfeite: nunca desfaz o peixe
  raise warning 'fishing game tags: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists popcorn_fish_game_tags on public.popcorn_fish;
create trigger popcorn_fish_game_tags
  after insert or update of growth on public.popcorn_fish
  for each row execute function public.trigger_fishing_game_tags();

-- As regiões e os lugares contam quando o lance é resolvido.
create or replace function public.trigger_fishing_board_game_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.resolved_at is not null and old.resolved_at is null and new.pending is not null then
    perform award_fishing_game_tags(new.user_id);
  end if;
  return null;
exception when others then
  raise warning 'fishing board game tags: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists popcorn_board_game_tags on public.popcorn_boards;
create trigger popcorn_board_game_tags
  after update of resolved_at on public.popcorn_boards
  for each row execute function public.trigger_fishing_board_game_tags();

-- Close Encounters: na hora da pega.
create or replace function public.trigger_ufo_game_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.caught_at is not null and old.caught_at is null then
    perform award_jackpot_game_tags(new.user_id, array['ufo_catches']);
  end if;
  return null;
exception when others then
  raise warning 'ufo game tags: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists jackpot_ufo_game_tags on public.jackpot_ufo_days;
create trigger jackpot_ufo_game_tags
  after update of caught_at on public.jackpot_ufo_days
  for each row execute function public.trigger_ufo_game_tags();

-- Seven Nights: algum pôquer (torneio terminado, mesa livre ou sala) em cada um
-- dos 7 dias até p_day (dia de Brasília).
create or replace function public.poker_seven_nights_ok(p_uid uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select count(distinct d) = 7 from (
    select x.day as d from poker_bounty_matches x
     where x.user_id = p_uid and x.week is not null and x.status in ('won', 'lost', 'forfeit', 'abandoned')
       and x.day between p_day - 6 and p_day
    union
    select f.day from poker_free_reports f
     where f.user_id = p_uid and f.day between p_day - 6 and p_day
    union
    select (r.finished_at at time zone 'America/Sao_Paulo')::date
      from poker_rooms r join poker_room_members m on m.room_id = r.id
     where m.user_id = p_uid and m.joined_at is not null and r.status = 'finished' and r.finished_at is not null
       and (r.finished_at at time zone 'America/Sao_Paulo')::date between p_day - 6 and p_day
  ) s;
$fn$;
revoke all on function public.poker_seven_nights_ok(uuid, date) from public, anon, authenticated;

create or replace function public.trigger_poker_free_game_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if poker_seven_nights_ok(new.user_id, new.day) then
    perform game_tag_grant(new.user_id, 'poker-seven-nights');
  end if;
  return null;
exception when others then
  raise warning 'poker free game tags: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists poker_free_game_tags on public.poker_free_reports;
create trigger poker_free_game_tags
  after insert on public.poker_free_reports
  for each row execute function public.trigger_poker_free_game_tags();

-- Sala terminada: Home Game para quem venceu com 2 ou mais amigos na mesa, e
-- Seven Nights para todos que jogaram.
create or replace function public.trigger_poker_room_game_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  m record;
  v_day date;
begin
  if new.status <> 'finished' or old.status = 'finished' then
    return null;
  end if;
  v_day := (coalesce(new.finished_at, now()) at time zone 'America/Sao_Paulo')::date;
  if new.winner_user is not null
     and (select count(distinct x.user_id) from poker_room_members x
           where x.room_id = new.id and x.joined_at is not null and x.user_id <> new.winner_user
             and not exists (select 1 from bot_accounts b where b.user_id = x.user_id)) >= 2 then
    perform game_tag_grant(new.winner_user, 'poker-home-game');
  end if;
  for m in select distinct x.user_id from poker_room_members x where x.room_id = new.id and x.joined_at is not null loop
    if poker_seven_nights_ok(m.user_id, v_day) then
      perform game_tag_grant(m.user_id, 'poker-seven-nights');
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'poker room game tags: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger if exists poker_room_game_tags on public.poker_rooms;
create trigger poker_room_game_tags
  after update of status on public.poker_rooms
  for each row execute function public.trigger_poker_room_game_tags();

-- O fim do torneio: Seven Nights e Card Shark com as regras novas.
create or replace function public.poker_award_marks(p_uid uuid, p_match_id uuid, p_summary jsonb)
returns text[]
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  m poker_bounty_matches;
  s jsonb := coalesce(p_summary, '{}'::jsonb);
  v_tags text[] := '{}';
  v_new text[];
  v_won boolean;
  v_wins int;
  v_need int;
begin
  select * into m from poker_bounty_matches where id = p_match_id and user_id = p_uid;
  if not found or m.week is null then
    return '{}';
  end if;
  v_won := m.status = 'won' and m.place = 1;
  -- as vitórias em torneio, com a deste (a linha já está como vencida)
  select count(*) into v_wins from poker_bounty_matches x where x.user_id = p_uid and x.week is not null and x.status = 'won';

  -- All-in: 5 vitórias em torneio (até 15/11/2026, a 1ª; das 18h11 às 18h46
  -- desse dia, vencer sem perder nenhum all-in).
  if v_won and v_wins >= 5 then
    v_tags := array_append(v_tags, 'poker-first-win');
  end if;
  -- Outfoxed: eliminou o Raposo em 5 torneios (até 15/11/2026, em 1). Este torneio
  -- vale pelo resumo que chegou; os outros, pelo resumo guardado.
  if poker_summary_fox(s)
     and (select count(*) from poker_bounty_matches x
           where x.user_id = p_uid and x.week is not null and x.id <> p_match_id and poker_summary_fox(x.summary)) + 1 >= 5 then
    v_tags := array_append(v_tags, 'poker-fox-hunter');
  end if;
  -- Clean Sweep: eliminou os três oráculos no mesmo torneio, em 3 torneios (até 15/11/2026, em 1).
  if poker_summary_sweep(s)
     and (select count(*) from poker_bounty_matches x
           where x.user_id = p_uid and x.week is not null and x.id <> p_match_id and poker_summary_sweep(x.summary)) + 1 >= 3 then
    v_tags := array_append(v_tags, 'poker-clean-sweep');
  end if;
  -- Poker Face: apurado pelo motor no servidor (informação privada).
  if (s -> 'marks' -> 'oscarBluff') = 'true'::jsonb then
    v_tags := array_append(v_tags, 'poker-oscar-bluff');
  end if;
  -- Seven Nights (12/12/2026): pôquer em 7 dias seguidos de Brasília, torneio,
  -- mesa livre ou sala (antes só torneio, e quem vencia não jogava mais na semana).
  if poker_seven_nights_ok(p_uid, m.day) then
    v_tags := array_append(v_tags, 'poker-seven-nights');
  end if;
  if v_won then
    -- High Stakes: 5 vitórias apostando um pôster da coleção (até 15/11/2026, 1).
    if m.stake_kind = 'poster'
       and (select count(*) from poker_bounty_matches x
             where x.user_id = p_uid and x.week is not null and x.status = 'won' and x.stake_kind = 'poster') >= 5 then
      v_tags := array_append(v_tags, 'poker-high-stakes');
    end if;
    -- Royal Flush: venceu um torneio de pôster lendário.
    if m.rarity = 'legendary' then
      v_tags := array_append(v_tags, 'poker-royal-flush');
    end if;
    -- Full House: tem os 9 pôsteres do Pôster Poker (o desta vitória já foi concedido).
    select count(*) into v_need from poster_items where exclusive = 'poker';
    if v_need > 0 and (select count(distinct up.item_id) from user_posters up join poster_items pi on pi.id = up.item_id
                        where up.user_id = p_uid and up.reset_at is null and up.effect = 'gold' and pi.exclusive = 'poker') >= v_need then
      v_tags := array_append(v_tags, 'poker-full-house');
    end if;
    -- Card Shark (12/12/2026): 3 torneios vencidos na primeira tentativa do dia
    -- (antes 20 vitórias, impossível: o ciclo tem 9 pôsteres).
    if m.attempt = 1
       and (select count(*) from poker_bounty_matches x
             where x.user_id = p_uid and x.week is not null and x.status = 'won' and x.attempt = 1) >= 3 then
      v_tags := array_append(v_tags, 'poker-card-shark');
    end if;
  end if;

  -- Só tags que existem e estão na janela (lançadas) — ou, antes do lançamento, para os
  -- testadores do Pôster Poker (pedido do Bruno, 03/11: "hoje só você vê e pode ganhar");
  -- o gatilho de aviso continua calado até o lançamento. Quem já tem não ganha de novo.
  with ins as (
    insert into user_special_tags (user_id, tag_id, is_permanent)
    select p_uid, t, true from unnest(v_tags) t
     where exists (select 1 from special_tags st
                    where st.id = t
                      and (st.starts_at is null or st.starts_at <= now()
                           or p_uid = any (coalesce((select testers from poker_settings limit 1), '{}')))
                      and (st.ends_at is null or st.ends_at > now()))
    on conflict do nothing
    returning tag_id
  )
  select coalesce(array_agg(tag_id), '{}') into v_new from ins;
  return v_new;
end;
$function$;
