-- 11/12/2026 (pedido do Bruno: "vamos autorizar os repetidos a partir de agora,
-- da até um novo propósito pros contratos").
-- O giro com ficha comum pode trazer um pôster repetido (mais uma cópia de uma
-- versão que a pessoa já tem). A chance é a parte da raridade+efeito sorteados
-- que a pessoa já tem, com teto em poster_jackpot_settings.dup_cap (0,5).
-- Ficha especial, ficha lendária, Giro da Sorte, contrato e giro agendado
-- seguem sempre trazendo pôster novo.
-- Cópias: user_posters.copies. Contratos aceitam a mesma versão até o número
-- de cópias; trocas e o pôquer levam uma cópia por vez. A versão só sai da
-- coleção (e é desequipada) quando a última cópia sai.

alter table poster_jackpot_settings add column if not exists dup_cap numeric not null default 0.5;

create or replace function pg_temp.swap(fn regprocedure, old text, new text) returns void
language plpgsql as $$
declare d text;
begin
  d := pg_get_functiondef(fn);
  if position(old in d) = 0 then
    raise exception 'snippet not found in %: %', fn, left(old, 80);
  end if;
  execute replace(d, old, new);
end $$;

-- ---------------------------------------------------------------- jackpot_pull
select pg_temp.swap('public.jackpot_pull(text)', $o$  v_pull_id bigint;
begin$o$, $n$  v_pull_id bigint;
  -- 11/12/2026: repetidos
  v_dup boolean := false;
  v_copies int := 1;
  v_owned int;
  v_pool int;
  v_dup_cap numeric;
begin$n$);

select pg_temp.swap('public.jackpot_pull(text)', $o$  if not v_found then
    v_sched := null;
    if v_lucky then$o$, $n$  if not v_found then
    v_sched := null;
    -- 11/12/2026 (repetidos): só no giro com ficha comum, sem o bônus da sorte.
    -- A chance é a parte da raridade+efeito sorteados que a pessoa já tem (um
    -- sorteio de verdade no catálogo todo), com teto em dup_cap.
    if p_kind = 'normal' and not v_lucky then
      select dup_cap into v_dup_cap from poster_jackpot_settings where id;
      select count(*) filter (where jackpot_owns(v_uid, pi.id, v_effect)), count(*)
        into v_owned, v_pool
        from poster_items pi
       where pi.is_active and pi.exclusive is null and pi.rarity = v_rarity;
      if v_pool > 0 and random() < least(coalesce(v_dup_cap, 0), v_owned::numeric / v_pool) then
        select pi.* into v_item
          from poster_items pi
          join user_posters up on up.item_id = pi.id
         where up.user_id = v_uid and up.effect = v_effect and up.reset_at is null and up.tradeable
           and pi.is_active and pi.exclusive is null and pi.rarity = v_rarity
         order by random()
         limit 1;
        if found then
          v_found := true;
          v_dup := true;
        end if;
      end if;
    end if;
    if v_found then
      null;
    elsif v_lucky then$n$);

select pg_temp.swap('public.jackpot_pull(text)', $o$  insert into user_posters as up (user_id, item_id, effect) values (v_uid, v_item.id, v_effect)
  on conflict (user_id, item_id, effect) do update
     set reset_at = null, left_via = null, copies = 1, first_pulled_at = now(), last_pulled_at = now();$o$, $n$  if v_dup then
    update user_posters set copies = copies + 1, last_pulled_at = now()
     where user_id = v_uid and item_id = v_item.id and effect = v_effect and reset_at is null
    returning copies into v_copies;
  else
    insert into user_posters as up (user_id, item_id, effect) values (v_uid, v_item.id, v_effect)
    on conflict (user_id, item_id, effect) do update
       set reset_at = null, left_via = null, copies = 1, first_pulled_at = now(), last_pulled_at = now();
  end if;$n$);

select pg_temp.swap('public.jackpot_pull(text)', $o$values (v_uid, p_kind, v_item.id, v_item.rarity, v_effect, false, 0,$o$,
                                                $n$values (v_uid, p_kind, v_item.id, v_item.rarity, v_effect, v_dup, 0,$n$);

select pg_temp.swap('public.jackpot_pull(text)', $o$    'lucky_earned', coalesce(v_lucky_earned, false)
  );$o$, $n$    'lucky_earned', coalesce(v_lucky_earned, false),
    'duplicate', v_dup,
    'copies', v_copies
  );$n$);

-- ---------------------------------------------------------- os dois contratos
select pg_temp.swap('public.jackpot_contract(text,jsonb)', $o$  select count(distinct (e ->> 'item_id') || ':' || (e ->> 'effect')) into v_n from jsonb_array_elements(v_inputs) e;
  if v_n <> s.contract_size then
    raise exception 'duplicate';
  end if;$o$, $n$  -- 11/12/2026: a mesma versão pode entrar mais de uma vez (os repetidos),
  -- até o número de cópias; isso é conferido depois de travar as linhas.$n$);
select pg_temp.swap('public.jackpot_contract_legend(jsonb)', $o$  select count(distinct (e ->> 'item_id') || ':' || (e ->> 'effect')) into v_n from jsonb_array_elements(v_inputs) e;
  if v_n <> s.legend_contract_size then
    raise exception 'duplicate';
  end if;$o$, $n$  -- 11/12/2026: a mesma versão pode entrar mais de uma vez (os repetidos),
  -- até o número de cópias; isso é conferido depois de travar as linhas.$n$);

select pg_temp.swap('public.jackpot_contract(text,jsonb)', $o$  -- A chance de efeito e qual efeito.$o$, $n$  -- 11/12/2026: cada versão entra no máximo tantas vezes quantas cópias a pessoa tem.
  if exists (select 1
               from (select (e ->> 'item_id')::int as item_id, e ->> 'effect' as effect, count(*) as n
                       from jsonb_array_elements(v_inputs) e group by 1, 2) g
               join user_posters up on up.user_id = v_uid and up.item_id = g.item_id and up.effect = g.effect
              where g.n > up.copies) then
    raise exception 'duplicate';
  end if;

  -- A chance de efeito e qual efeito.$n$);
select pg_temp.swap('public.jackpot_contract_legend(jsonb)', $o$  -- O prêmio: um kit que a pessoa ainda não tem$o$, $n$  -- 11/12/2026: cada versão entra no máximo tantas vezes quantas cópias a pessoa tem.
  if exists (select 1
               from (select (e ->> 'item_id')::int as item_id, e ->> 'effect' as effect, count(*) as n
                       from jsonb_array_elements(v_inputs) e group by 1, 2) g
               join user_posters up on up.user_id = v_uid and up.item_id = g.item_id and up.effect = g.effect
              where g.n > up.copies) then
    raise exception 'duplicate';
  end if;

  -- O prêmio: um kit que a pessoa ainda não tem$n$);

do $$
declare fn regprocedure;
begin
  foreach fn in array array['public.jackpot_contract(text,jsonb)'::regprocedure, 'public.jackpot_contract_legend(jsonb)'::regprocedure] loop
    perform pg_temp.swap(fn, $o$  update user_posters up
     set reset_at = now(), left_via = 'contract'
    from jsonb_array_elements(v_inputs) e
   where up.user_id = v_uid and up.item_id = (e ->> 'item_id')::int and up.effect = e ->> 'effect' and up.reset_at is null;$o$, $n$  -- 11/12/2026: sai uma cópia por vez; a versão só deixa a coleção com a última.
  update user_posters up
     set copies = greatest(up.copies - g.n, 1),
         reset_at = case when up.copies <= g.n then now() end,
         left_via = case when up.copies <= g.n then 'contract' end
    from (select (e ->> 'item_id')::int as item_id, e ->> 'effect' as effect, count(*)::int as n
            from jsonb_array_elements(v_inputs) e group by 1, 2) g
   where up.user_id = v_uid and up.item_id = g.item_id and up.effect = g.effect and up.reset_at is null;$n$);
    perform pg_temp.swap(fn, $o$q.effect = e ->> 'effect' and q.active;$o$,
                             $n$q.effect = e ->> 'effect' and q.active
     and not jackpot_owns(v_uid, q.item_id, q.effect);$n$);
  end loop;
end $$;

-- -------------------------------------------------------------------- trocas
select pg_temp.swap('public.respond_poster_trade_v2(bigint,boolean)', $o$  update user_posters up set reset_at = now(), left_via = 'trade'
    from jackpot_trade_lines(t.id) l
   where up.user_id = l.giver and up.item_id = l.item_id and up.effect = l.effect;$o$, $n$  -- 11/12/2026: quem entrega um repetido fica com as outras cópias.
  update user_posters up
     set copies = greatest(up.copies - 1, 1),
         reset_at = case when up.copies <= 1 then now() end,
         left_via = case when up.copies <= 1 then 'trade' end
    from jackpot_trade_lines(t.id) l
   where up.user_id = l.giver and up.item_id = l.item_id and up.effect = l.effect;$n$);
select pg_temp.swap('public.respond_poster_trade_v2(bigint,boolean)', $o$   where e.active and e.user_id = l.giver and e.item_id = l.item_id and e.effect = l.effect;$o$,
                                                                     $n$   where e.active and e.user_id = l.giver and e.item_id = l.item_id and e.effect = l.effect
     and not jackpot_owns(l.giver, l.item_id, l.effect);$n$);

-- a troca antiga (app velho)
select pg_temp.swap('public.respond_poster_trade(bigint,boolean)', $o$update user_posters set reset_at = now(), left_via = 'trade'
   where$o$, $n$update user_posters set copies = greatest(copies - 1, 1), reset_at = case when copies <= 1 then now() end,
                      left_via = case when copies <= 1 then 'trade' end
   where$n$);
select pg_temp.swap('public.respond_poster_trade(bigint,boolean)', $o$  update user_poster_equips set active = false
   where active
$o$, $n$  update user_poster_equips set active = false
   where active and not jackpot_owns(user_id, item_id, effect)
$n$);

-- -------------------------------------------------------------------- pôquer
select pg_temp.swap('public.poker_poster_take(uuid,integer,text)', $o$  update user_posters set reset_at = now(), left_via = 'poker'
   where user_id = p_uid and item_id = p_item and effect = p_effect and reset_at is null;
  if not found then
    return false;
  end if;$o$, $n$  -- 11/12/2026: com repetido, sai uma cópia e a versão fica.
  update user_posters
     set copies = greatest(copies - 1, 1),
         reset_at = case when copies <= 1 then now() end,
         left_via = case when copies <= 1 then 'poker' end
   where user_id = p_uid and item_id = p_item and effect = p_effect and reset_at is null;
  if not found then
    return false;
  end if;
  if jackpot_owns(p_uid, p_item, p_effect) then
    return true;
  end if;$n$);
select pg_temp.swap((select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.proname = 'poker_tournament_settle'),
  $o$update user_posters set reset_at = now(), left_via = 'poker'
       where user_id = m.user_id$o$,
  $n$update user_posters set copies = greatest(copies - 1, 1), reset_at = case when copies <= 1 then now() end,
                              left_via = case when copies <= 1 then 'poker' end
       where user_id = m.user_id$n$);

-- -------------------------------------------------------- leituras do app
select pg_temp.swap('public.get_my_posters()', $o$'copies', 1,$o$, $n$'copies', up.copies,$n$);
select pg_temp.swap('public.get_jackpot_contract_board()', $o$               'first_pulled_at', up.first_pulled_at,$o$,
                                                          $n$               'first_pulled_at', up.first_pulled_at,
               'copies', up.copies,$n$);
