-- A Pipoqueira, pesca (11/12/2026): entra o Alagado do Candói.
--
-- Pedido do Bruno (11/12/2026, 16h09): "Insira Alagado do Candói no PR e
-- finalizamos a tarefa".
--
-- Os alagados de Candói (PR) são as represas de Salto Santiago e Santa Clara,
-- famosas pela pesca de traíra, tilápia, mandi e peixe-rei. A coordenada é a
-- do município (Wikipedia), o bastante para o tempo da MET Norway.
-- Sort 0: fica em primeiro na lista do Brasil, na ordem alfabética.
--
-- Para desfazer:
--   update popcorn_players set city = null, city_at = null where city = 'alagado-do-candoi';
--   delete from popcorn_city_weather where city = 'alagado-do-candoi';
--   delete from popcorn_cities where id = 'alagado-do-candoi';

insert into public.popcorn_cities (id, name_pt, name_en, place_pt, place_en, region, lat, lon, tz, sort) values
  ('alagado-do-candoi', 'Alagado do Candói', 'Alagado do Candói', 'PR', 'PR, Brazil', 'br', -25.7170, -52.1830, 'America/Sao_Paulo', 0)
on conflict (id) do update set name_pt = excluded.name_pt, name_en = excluded.name_en, place_pt = excluded.place_pt,
  place_en = excluded.place_en, region = excluded.region, lat = excluded.lat, lon = excluded.lon, tz = excluded.tz, sort = excluded.sort;
