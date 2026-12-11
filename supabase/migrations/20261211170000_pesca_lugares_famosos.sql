-- A Pipoqueira, pesca (11/12/2026): lugares famosos de pesca no lugar das capitais.
--
-- Pedido do Bruno (11/12/2026, 13h27): "Vamos trocar as cidades do Brasil e
-- do mundo por ao invés de capitais bem centralizadas, verdadeiros locais
-- famosos por pesca. Por exemplo, Dourados no mato-grosso, cidade pesqueira
-- do Japão, etc".
--
-- Como fica:
--   • saem as 27 capitais, Fernando de Noronha e as 16 cidades do mundo;
--     entram 17 lugares de pesca do Brasil e 16 do mundo (lista abaixo), com
--     as coordenadas (no máximo 4 casas, regra da MET Norway) e o fuso de lá;
--   • quem já tinha escolhido uma cidade que saiu volta a escolher, de graça
--     (city = null). Em 11/12 era só uma conta, em Curitiba, sem Passagem paga;
--   • o tempo guardado das cidades que saíram é apagado (o das novas chega no
--     primeiro olhar do lago, como sempre).
--
-- Para desfazer:
--   delete from popcorn_city_weather where city not in (select id from popcorn_cities_capitais_20261211);
--   update popcorn_players p set city = s.old_city, city_at = s.old_city_at
--     from popcorn_city_swap_20261211 s where s.user_id = p.user_id;
--   update popcorn_players set city = null, city_at = null
--     where city is not null and city not in (select id from popcorn_cities_capitais_20261211);
--   delete from popcorn_cities where id not in (select id from popcorn_cities_capitais_20261211);
--   insert into popcorn_cities select * from popcorn_cities_capitais_20261211 on conflict (id) do nothing;

-- 1. guarda o que havia
create table if not exists public.popcorn_cities_capitais_20261211 as
  select * from public.popcorn_cities;
alter table public.popcorn_cities_capitais_20261211 enable row level security;

create table if not exists public.popcorn_city_swap_20261211 as
  select user_id, city as old_city, city_at as old_city_at
    from public.popcorn_players where city is not null;
alter table public.popcorn_city_swap_20261211 enable row level security;

-- 2. a lista nova
create temporary table new_cities (like public.popcorn_cities) on commit drop;
insert into new_cities (id, name_pt, name_en, place_pt, place_en, region, lat, lon, tz, sort) values
  -- Brasil
  ('arraial-do-cabo', 'Arraial do Cabo', 'Arraial do Cabo', 'RJ', 'RJ, Brazil', 'br', -22.9660, -42.0280, 'America/Sao_Paulo', 1),
  ('aruana', 'Aruanã', 'Aruanã', 'Rio Araguaia, GO', 'Araguaia River, GO, Brazil', 'br', -14.9200, -51.0750, 'America/Sao_Paulo', 2),
  ('barcelos', 'Barcelos', 'Barcelos', 'Rio Negro, AM', 'Negro River, AM, Brazil', 'br', -0.9750, -62.9240, 'America/Manaus', 3),
  ('caceres', 'Cáceres', 'Cáceres', 'Rio Paraguai, MT', 'Paraguay River, MT, Brazil', 'br', -16.0700, -57.6810, 'America/Cuiaba', 4),
  ('cananeia', 'Cananéia', 'Cananéia', 'SP', 'SP, Brazil', 'br', -25.0150, -47.9270, 'America/Sao_Paulo', 5),
  ('canavieiras', 'Canavieiras', 'Canavieiras', 'BA', 'BA, Brazil', 'br', -15.6750, -38.9470, 'America/Bahia', 6),
  ('corumba', 'Corumbá', 'Corumbá', 'Pantanal, MS', 'Pantanal, MS, Brazil', 'br', -19.0090, -57.6530, 'America/Campo_Grande', 7),
  ('dourados', 'Dourados', 'Dourados', 'MS', 'MS, Brazil', 'br', -22.2210, -54.8060, 'America/Campo_Grande', 8),
  ('guajara-mirim', 'Guajará-Mirim', 'Guajará-Mirim', 'Rio Mamoré, RO', 'Mamoré River, RO, Brazil', 'br', -10.7830, -65.3390, 'America/Porto_Velho', 9),
  ('lagoa-da-confusao', 'Lagoa da Confusão', 'Lagoa da Confusão', 'TO', 'TO, Brazil', 'br', -10.7920, -49.6240, 'America/Araguaina', 10),
  ('laguna', 'Laguna', 'Laguna', 'SC', 'SC, Brazil', 'br', -28.4830, -48.7810, 'America/Sao_Paulo', 11),
  ('porto-jofre', 'Porto Jofre', 'Porto Jofre', 'Pantanal, MT', 'Pantanal, MT, Brazil', 'br', -17.3330, -56.8000, 'America/Cuiaba', 12),
  ('presidente-epitacio', 'Presidente Epitácio', 'Presidente Epitácio', 'Rio Paraná, SP', 'Paraná River, SP, Brazil', 'br', -21.7630, -52.1160, 'America/Sao_Paulo', 13),
  ('rio-grande', 'Rio Grande', 'Rio Grande', 'RS', 'RS, Brazil', 'br', -32.0350, -52.0990, 'America/Sao_Paulo', 14),
  ('santarem', 'Santarém', 'Santarém', 'Rio Tapajós, PA', 'Tapajós River, PA, Brazil', 'br', -2.4430, -54.7080, 'America/Santarem', 15),
  ('sao-felix-do-araguaia', 'São Félix do Araguaia', 'São Félix do Araguaia', 'Rio Araguaia, MT', 'Araguaia River, MT, Brazil', 'br', -11.6170, -50.6700, 'America/Cuiaba', 16),
  ('tres-marias', 'Três Marias', 'Três Marias', 'Rio São Francisco, MG', 'São Francisco River, MG, Brazil', 'br', -18.2050, -45.2370, 'America/Sao_Paulo', 17),
  -- Mundo
  ('aswan', 'Assuã', 'Aswan', 'Lago Nasser, Egito', 'Lake Nasser, Egypt', 'world', 24.0890, 32.8990, 'Africa/Cairo', 101),
  ('ballina', 'Ballina', 'Ballina', 'Irlanda', 'Ireland', 'world', 54.1150, -9.1550, 'Europe/Dublin', 102),
  ('cabo-san-lucas', 'Cabo San Lucas', 'Cabo San Lucas', 'México', 'Mexico', 'world', 22.8900, -109.9120, 'America/Mazatlan', 103),
  ('cairns', 'Cairns', 'Cairns', 'Austrália', 'Australia', 'world', -16.9190, 145.7780, 'Australia/Brisbane', 104),
  ('campbell-river', 'Campbell River', 'Campbell River', 'Canadá', 'Canada', 'world', 50.0240, -125.2470, 'America/Vancouver', 105),
  ('islamorada', 'Islamorada', 'Islamorada', 'Flórida, EUA', 'Florida, USA', 'world', 24.9240, -80.6280, 'America/New_York', 106),
  ('kenai', 'Kenai', 'Kenai', 'Alasca, EUA', 'Alaska, USA', 'world', 60.5540, -151.2580, 'America/Anchorage', 107),
  ('kochi', 'Kochi', 'Kochi', 'Índia', 'India', 'world', 9.9660, 76.2420, 'Asia/Kolkata', 108),
  ('kona', 'Kona', 'Kona', 'Havaí, EUA', 'Hawaii, USA', 'world', 19.6400, -155.9970, 'Pacific/Honolulu', 109),
  ('lofoten', 'Lofoten', 'Lofoten', 'Noruega', 'Norway', 'world', 68.2340, 14.5680, 'Europe/Oslo', 110),
  ('los-roques', 'Los Roques', 'Los Roques', 'Venezuela', 'Venezuela', 'world', 11.9550, -66.6770, 'America/Caracas', 111),
  ('nazare', 'Nazaré', 'Nazaré', 'Portugal', 'Portugal', 'world', 39.6010, -9.0700, 'Europe/Lisbon', 112),
  ('rio-grande-tdf', 'Río Grande', 'Río Grande', 'Terra do Fogo, Argentina', 'Tierra del Fuego, Argentina', 'world', -53.7880, -67.7100, 'America/Argentina/Ushuaia', 113),
  ('taupo', 'Taupō', 'Taupō', 'Nova Zelândia', 'New Zealand', 'world', -38.6860, 176.0700, 'Pacific/Auckland', 114),
  ('vestmannaeyjar', 'Vestmannaeyjar', 'Westman Islands', 'Islândia', 'Iceland', 'world', 63.4420, -20.2730, 'Atlantic/Reykjavik', 115),
  ('yaizu', 'Yaizu', 'Yaizu', 'Japão', 'Japan', 'world', 34.8670, 138.3250, 'Asia/Tokyo', 116);

-- todo fuso tem que existir no banco (a hora local do lago usa ele)
do $$
declare v_bad text;
begin
  select string_agg(n.tz, ', ') into v_bad from new_cities n
   where not exists (select 1 from pg_timezone_names z where z.name = n.tz);
  if v_bad is not null then
    raise exception 'fuso desconhecido: %', v_bad;
  end if;
end $$;

-- 3. a troca
update public.popcorn_players set city = null, city_at = null, updated_at = now()
 where city is not null and city not in (select id from new_cities);
delete from public.popcorn_city_weather where city not in (select id from new_cities);
delete from public.popcorn_cities where id not in (select id from new_cities);
insert into public.popcorn_cities (id, name_pt, name_en, place_pt, place_en, region, lat, lon, tz, sort)
  select id, name_pt, name_en, place_pt, place_en, region, lat, lon, tz, sort from new_cities
  on conflict (id) do update set name_pt = excluded.name_pt, name_en = excluded.name_en, place_pt = excluded.place_pt,
    place_en = excluded.place_en, region = excluded.region, lat = excluded.lat, lon = excluded.lon, tz = excluded.tz, sort = excluded.sort;
