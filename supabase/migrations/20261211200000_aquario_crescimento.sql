-- O aquário ganha um ciclo (11/12/2026).
--
-- Pedido do Bruno (11/12/2026, 17h38): "porque o usuário deveria ficar
-- alimentando os peixes se não houver um benefício real além do estético?
-- [...] talvez engorda-los para vender mais caro", "o usuário precisa de um
-- motivo para continuar pescando depois que tiver o aquario cheio" e "não
-- quero dar fichas descontroladamente também". Das opções, ele escolheu:
--
--   • "Cresce e vale mais": o peixe chega filhote, vira adulto com 3 comidas e
--     gigante com 7 (uma comida por dia, a regra de sempre). Sem comida, não
--     cresce.
--   • "Vale menos que criado": filhote vale menos na banca (épico deixa ficha
--     comum, lendário deixa especial); adulto vale o de antes; gigante, mais
--     1 ficha comum. Vender direto do balde é vender filhote.
--   • "o peixe que o tubarão come não da fichas por ter morrido mas aceleram o
--     crescimento do tubarão caso comidos, e os peixes mortos também não dão
--     fichas. Baleias afastam o tubarão": comido não deixa ficha e conta como
--     uma comida para o tubarão; morto recolhido não deixa ficha; com uma das
--     duas baleias viva (a orca e o cachalote) o tubarão não come ninguém.
--   • "Trocar por um do aquário": com o aquário cheio, o balde troca o peixe
--     novo por um da casa (o da casa é vendido pelo tamanho dele).
--
-- Os peixes que já estavam no aquário viram adultos: foram pescados quando
-- valiam o preço cheio, e ninguém perde o que tinha.

alter table public.popcorn_fish add column if not exists growth smallint not null default 0;
update public.popcorn_fish set growth = 3 where gone_at is null and growth < 3;

alter table public.popcorn_species add column if not exists guard boolean not null default false;
update public.popcorn_species set guard = true where id in ('orca', 'whale');

-- 0 = filhote, 1 = adulto, 2 = gigante
create or replace function public.popcorn_fish_size(p_growth integer)
returns integer
language sql
immutable
as $$
  select case when coalesce(p_growth, 0) >= 7 then 2 when coalesce(p_growth, 0) >= 3 then 1 else 0 end;
$$;

-- a ficha de um peixe vivo na banca, pelo tamanho (o gigante leva ainda +1 comum, à parte)
create or replace function public.popcorn_size_chip(p_rarity text, p_size integer)
returns text
language sql
immutable
as $$
  select case when coalesce(p_size, 0) = 0 then case when p_rarity = 'legendary' then 'special' else 'common' end
              else popcorn_sell_chip(p_rarity) end;
$$;

-- o tubarão caça: há um vivo e nenhuma baleia viva de guarda
create or replace function public.popcorn_shark_hunts(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (select 1 from popcorn_fish f join popcorn_species s on s.id = f.species
                  where f.user_id = p_uid and f.gone_at is null and s.predator and popcorn_fish_hp(f.fed_at) > 0)
     and not exists (select 1 from popcorn_fish f join popcorn_species s on s.id = f.species
                      where f.user_id = p_uid and f.gone_at is null and s.guard and popcorn_fish_hp(f.fed_at) > 0);
$$;

-- contas usadas só por dentro das funções do jogo (security definer)
revoke all on function public.popcorn_fish_size(integer) from public, anon, authenticated;
revoke all on function public.popcorn_size_chip(text, integer) from public, anon, authenticated;
revoke all on function public.popcorn_shark_hunts(uuid) from public, anon, authenticated;

-- O balde: guardar ou vender (a versão do banco, com as regras novas).
create or replace function public.popcorn_catch(p_keep boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  b popcorn_boards;
  sp popcorn_species;
  v_shark boolean;
  v_outcome text;
  v_prize text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  select * into b from popcorn_boards
   where user_id = v_uid and pending is not null and resolved_at is null
   order by id desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'nothing');
  end if;
  select * into sp from popcorn_species where id = b.pending;
  if coalesce(p_keep, false) then
    if (select count(*) from popcorn_fish f where f.user_id = v_uid and f.gone_at is null) >= 8 then
      return jsonb_build_object('ok', false, 'error', 'full');
    end if;
    -- 11/12/2026: com uma baleia viva o tubarão não caça
    v_shark := popcorn_shark_hunts(v_uid);
    if v_shark and sp.rarity = 'common' and random() < 0.5 then
      -- 11/12/2026: comido não deixa ficha; vale uma comida para o tubarão (o mais antigo)
      insert into popcorn_fish (user_id, species, gone_at, gone_how) values (v_uid, sp.id, now(), 'eaten');
      update popcorn_fish set growth = least(growth + 1, 99)
       where id = (select f.id from popcorn_fish f join popcorn_species s on s.id = f.species
                    where f.user_id = v_uid and f.gone_at is null and s.predator and popcorn_fish_hp(f.fed_at) > 0
                    order by f.caught_at, f.id limit 1);
      v_outcome := 'eaten';
      v_prize := null;
    else
      insert into popcorn_fish (user_id, species, friend) values (v_uid, sp.id, v_shark and not sp.predator);
      v_outcome := 'kept';
    end if;
  else
    -- 11/12/2026: do balde, o peixe é vendido filhote
    v_prize := popcorn_size_chip(sp.rarity, 0);
    insert into popcorn_fish (user_id, species, gone_at, gone_how) values (v_uid, sp.id, now(), 'sold');
    perform popcorn_credit_chip(v_uid, v_prize);
    v_outcome := 'sold';
  end if;
  update popcorn_boards set resolved_at = now() where id = b.id;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'species', sp.id, 'prize', v_prize, 'state', popcorn_state(v_uid));
end;
$function$;

-- Vender um peixe do aquário, pelo tamanho dele.
create or replace function public.popcorn_fish_sell(p_fish bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  f popcorn_fish;
  v_rarity text;
  v_size int;
  v_prize text;
  v_bonus text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  select * into f from popcorn_fish where id = p_fish and user_id = v_uid and gone_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'state', popcorn_state(v_uid));
  end if;
  if popcorn_fish_hp(f.fed_at) = 0 then
    return jsonb_build_object('ok', false, 'error', 'dead', 'state', popcorn_state(v_uid));
  end if;
  select s.rarity into v_rarity from popcorn_species s where s.id = f.species;
  v_size := popcorn_fish_size(f.growth);
  v_prize := popcorn_size_chip(v_rarity, v_size);
  v_bonus := case when v_size = 2 then 'common' end;
  update popcorn_fish set gone_at = now(), gone_how = 'sold', gone_by = v_uid where id = f.id;
  perform popcorn_credit_chip(v_uid, v_prize);
  if v_bonus is not null then
    perform popcorn_credit_chip(v_uid, v_bonus);
  end if;
  return jsonb_build_object('ok', true, 'prize', v_prize, 'bonus', v_bonus, 'size', v_size, 'species', f.species, 'state', popcorn_state(v_uid));
end;
$function$;

-- Recolher um peixe morto: só tira do aquário (11/12/2026: morto não deixa ficha).
create or replace function public.aquarium_collect(p_owner uuid, p_fish bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  f popcorn_fish;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  select * into f from popcorn_fish where id = p_fish and user_id = p_owner and gone_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  if popcorn_fish_hp(f.fed_at) > 0 then
    return jsonb_build_object('ok', false, 'error', 'alive');
  end if;
  update popcorn_fish set gone_at = now(), gone_how = 'collected', gone_by = v_uid where id = f.id;
  return jsonb_build_object('ok', true, 'prize', null, 'species', f.species);
end;
$function$;

-- A comida: além da barriga cheia, cada comida faz os peixes vivos crescerem.
create or replace function public.popcorn_feed_tank(p_owner uuid, p_by uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_n int;
  v_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('popcorn:' || p_owner::text));
  if not exists (select 1 from popcorn_fish f where f.user_id = p_owner and f.gone_at is null and popcorn_fish_hp(f.fed_at) > 0) then
    return jsonb_build_object('ok', false, 'error', 'no_fish');
  end if;
  v_at := popcorn_feed_at(p_owner);
  if v_at is not null then
    return jsonb_build_object('ok', false, 'error', 'full', 'feed_at', v_at);
  end if;
  update popcorn_fish set fed_at = now(), growth = least(growth + 1, 99)
   where user_id = p_owner and gone_at is null and popcorn_fish_hp(fed_at) > 0;
  get diagnostics v_n = row_count;
  -- quem deu a comida: o dono apaga o recado; a Conta Diretor não deixa nome
  if p_by = p_owner then
    update popcorn_players set fed_by = null, fed_by_at = null where user_id = p_owner;
  elsif not public.is_director_user(p_by) then
    update popcorn_players set fed_by = p_by, fed_by_at = now() where user_id = p_owner;
  end if;
  return jsonb_build_object('ok', true, 'fed', v_n, 'feed_at', now() + interval '24 hours');
end;
$function$;

-- Trocar: com um peixe no balde, um da casa sai (vendido pelo tamanho, ou
-- recolhido se estiver morto) e o novo entra pelo caminho de sempre.
create or replace function public.popcorn_swap(p_fish bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  f popcorn_fish;
  v_rarity text;
  v_size int;
  v_prize text;
  v_bonus text;
  r jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  if not exists (select 1 from popcorn_boards b where b.user_id = v_uid and b.pending is not null and b.resolved_at is null) then
    return jsonb_build_object('ok', false, 'error', 'nothing');
  end if;
  select * into f from popcorn_fish where id = p_fish and user_id = v_uid and gone_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'state', popcorn_state(v_uid));
  end if;
  if popcorn_fish_hp(f.fed_at) = 0 then
    update popcorn_fish set gone_at = now(), gone_how = 'collected', gone_by = v_uid where id = f.id;
  else
    select s.rarity into v_rarity from popcorn_species s where s.id = f.species;
    v_size := popcorn_fish_size(f.growth);
    v_prize := popcorn_size_chip(v_rarity, v_size);
    v_bonus := case when v_size = 2 then 'common' end;
    update popcorn_fish set gone_at = now(), gone_how = 'sold', gone_by = v_uid where id = f.id;
    perform popcorn_credit_chip(v_uid, v_prize);
    if v_bonus is not null then
      perform popcorn_credit_chip(v_uid, v_bonus);
    end if;
  end if;
  r := popcorn_catch(true);
  if not coalesce((r->>'ok')::boolean, false) then
    raise exception 'popcorn_swap: %', r->>'error';
  end if;
  return r || jsonb_build_object('swapped', f.species, 'swap_prize', v_prize, 'swap_bonus', v_bonus);
end;
$function$;

revoke all on function public.popcorn_swap(bigint) from public, anon;
grant execute on function public.popcorn_swap(bigint) to authenticated;

-- O painel da Conta Diretor: o peixe a mais pode ser escolhido (p_n = a ordem
-- da espécie no guia; sem ele, sorteado) e 'grow' dá p_n comidas de
-- crescimento aos peixes vivos, sem mexer na fome.
create or replace function public.popcorn_test(p_what text, p_n integer default null::integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_n int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not public.is_director_user(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  perform popcorn_player(v_uid);
  if p_what = 'friends' then
    update popcorn_players set test_friends = case when coalesce(p_n, 1) >= 1 then 1 else 0 end, updated_at = now() where user_id = v_uid;
  elsif p_what = 'popcorn' then
    v_n := greatest(1, least(100, coalesce(p_n, 10)));
    update popcorn_players set popcorn = popcorn + v_n, updated_at = now() where user_id = v_uid;
    insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, v_n, 'teste', 'painel de teste');
  elsif p_what = 'bait' then
    update popcorn_players set bait = least(5, bait + 1), updated_at = now() where user_id = v_uid;
  elsif p_what = 'dirty' then
    -- o vidro como se a última limpeza tivesse sido há 25 horas
    update popcorn_players set cleaned_at = now() - interval '25 hours', updated_at = now() where user_id = v_uid;
  elsif p_what = 'fish' then
    -- 11/12/2026: um peixe no aquário (barriga cheia, filhote, como recém-pescado)
    if not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = 'tank') then
      return jsonb_build_object('ok', false, 'error', 'no_tank');
    end if;
    if (select count(*) from popcorn_fish f where f.user_id = v_uid and f.gone_at is null) >= 8 then
      return jsonb_build_object('ok', false, 'error', 'tank_full');
    end if;
    insert into popcorn_fish (user_id, species)
    select v_uid, s.id from popcorn_species s
     order by case when p_n is not null and s.sort = p_n then 0 else 1 end, random() limit 1;
  elsif p_what = 'hunger' then
    -- 11/12/2026: a última comida dos peixes vivos como se tivesse sido há p_n horas
    v_n := greatest(0, least(300, coalesce(p_n, 25)));
    update popcorn_fish set fed_at = now() - make_interval(hours => v_n)
     where user_id = v_uid and gone_at is null and popcorn_fish_hp(fed_at) > 0;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_fish');
    end if;
  elsif p_what = 'grow' then
    -- 11/12/2026: p_n comidas de crescimento (filhote → adulto em 3, gigante em 7)
    v_n := greatest(1, least(7, coalesce(p_n, 1)));
    update popcorn_fish set growth = least(growth + v_n, 99)
     where user_id = v_uid and gone_at is null and popcorn_fish_hp(fed_at) > 0;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_fish');
    end if;
  else
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return popcorn_state(v_uid);
end;
$function$;

-- Onde o resto do jogo lê o tubarão, o tamanho e a guarda (só acrescenta campos).
do $do$
declare
  v_def text;
  v_new text;
  v_fn regprocedure;
begin
  foreach v_fn in array array['public.popcorn_lake()'::regprocedure, 'public.popcorn_cast(bigint,integer)'::regprocedure] loop
    v_def := pg_get_functiondef(v_fn);
    v_new := regexp_replace(v_def,
      '''shark'', exists \(select 1 from popcorn_fish f join popcorn_species s on s\.id = f\.species\s+where f\.user_id = v_uid and f\.gone_at is null and s\.predator and popcorn_fish_hp\(f\.fed_at\) > 0\)',
      '''shark'', popcorn_shark_hunts(v_uid)');
    if v_new = v_def then
      raise exception 'tubarão não encontrado em %', v_fn;
    end if;
    execute v_new;
  end loop;

  v_def := pg_get_functiondef('public.popcorn_tank_json(uuid,integer,timestamptz)'::regprocedure);
  v_new := replace(v_def, '''friend'', f.friend, ''caught_at'', f.caught_at, ''fed_at'', f.fed_at)',
                          '''friend'', f.friend, ''caught_at'', f.caught_at, ''fed_at'', f.fed_at, ''growth'', f.growth, ''size'', popcorn_fish_size(f.growth))');
  v_new := replace(v_new, '''hungry'', popcorn_hungry(p_uid),', '''hungry'', popcorn_hungry(p_uid), ''hunts'', popcorn_shark_hunts(p_uid),');
  if v_new = v_def or position('''hunts''' in v_new) = 0 or position('''size''' in v_new) = 0 then
    raise exception 'popcorn_tank_json mudou';
  end if;
  execute v_new;

  v_def := pg_get_functiondef('public.get_aquarium(uuid)'::regprocedure);
  v_new := replace(v_def, '''dead'', popcorn_fish_hp(f.fed_at) = 0)', '''dead'', popcorn_fish_hp(f.fed_at) = 0, ''size'', popcorn_fish_size(f.growth))');
  if v_new = v_def then
    raise exception 'get_aquarium mudou';
  end if;
  execute v_new;

  v_def := pg_get_functiondef('public.get_fishing_guide()'::regprocedure);
  v_new := replace(v_def, '''predator'', s.predator,', '''predator'', s.predator, ''guard'', s.guard,');
  if v_new = v_def then
    raise exception 'get_fishing_guide mudou';
  end if;
  execute v_new;
end;
$do$;
