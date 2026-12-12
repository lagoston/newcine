-- 12/12/2026: as tags de Jogos novas (Close Encounters, Home Game e as 11 da
-- pesca) e a ordem nova em tag_rules, iguais a src/lib/tags.ts (só as linhas de
-- Jogos de `npm run check:tags -- --sql`; o resto já estava igual). Depois:
-- `npm run check:tags -- --update`. Para desfazer: delete from tag_rules where
-- category = 'games' and tag_key in (as 13 novas).

insert into public.tag_rules (category, tag_key, name, emoji, kind, goal, param, ids, sort)
select r ->> 0, r ->> 1, r ->> 2,
       (select string_agg(chr(('x' || lpad(h.cp, 8, '0'))::bit(32)::int), '' order by h.ord)
          from regexp_split_to_table(r ->> 3, '-') with ordinality h(cp, ord)),
       r ->> 4, (r ->> 5)::integer, r ->> 6,
       case when jsonb_typeof(r -> 7) = 'array' then array(select (jsonb_array_elements_text(r -> 7))::integer) end,
       (r ->> 8)::integer
  from jsonb_array_elements($json$[
["games","jackpot-gambler",null,null,"game",null,"jackpot",null,0],
["games","jackpot-croupier",null,null,"game",null,"jackpot",null,1],
["games","jackpot-lucky-charm",null,null,"game",null,"jackpot",null,2],
["games","jackpot-black-market",null,null,"game",null,"jackpot",null,3],
["games","jackpot-shiny-hunter",null,null,"game",null,"jackpot",null,4],
["games","jackpot-curator",null,null,"game",null,"jackpot",null,5],
["games","jackpot-jackpot",null,null,"game",null,"jackpot",null,6],
["games","jackpot-alchemist",null,null,"game",null,"jackpot",null,7],
["games","jackpot-high-roller",null,null,"game",null,"jackpot",null,8],
["games","jackpot-close-encounters",null,null,"game",null,"jackpot",null,9],
["games","poker-seven-nights",null,null,"game",null,"poker",null,10],
["games","poker-home-game",null,null,"game",null,"poker",null,11],
["games","poker-first-win",null,null,"game",null,"poker",null,12],
["games","poker-fox-hunter",null,null,"game",null,"poker",null,13],
["games","poker-clean-sweep",null,null,"game",null,"poker",null,14],
["games","poker-high-stakes",null,null,"game",null,"poker",null,15],
["games","poker-royal-flush",null,null,"game",null,"poker",null,16],
["games","poker-card-shark",null,null,"game",null,"poker",null,17],
["games","poker-full-house",null,null,"game",null,"poker",null,18],
["games","poker-oscar-bluff",null,null,"game",null,"poker",null,19],
["games","fishing-hooked",null,null,"game",null,"fishing",null,20],
["games","fishing-every-corner",null,null,"game",null,"fishing",null,21],
["games","fishing-wanderer",null,null,"game",null,"fishing",null,22],
["games","fishing-full-tank",null,null,"game",null,"fishing",null,23],
["games","fishing-storm-chaser",null,null,"game",null,"fishing",null,24],
["games","fishing-night-shift",null,null,"game",null,"fishing",null,25],
["games","fishing-big-fish",null,null,"game",null,"fishing",null,26],
["games","fishing-angler",null,null,"game",null,"fishing",null,27],
["games","fishing-leviathan",null,null,"game",null,"fishing",null,28],
["games","fishing-whole-ocean",null,null,"game",null,"fishing",null,29],
["games","fishing-peace-treaty",null,null,"game",null,"fishing",null,30]
]$json$::jsonb) r
on conflict (category, tag_key) do update
   set name = excluded.name, emoji = excluded.emoji, kind = excluded.kind, goal = excluded.goal,
       param = excluded.param, ids = excluded.ids, sort = excluded.sort;
