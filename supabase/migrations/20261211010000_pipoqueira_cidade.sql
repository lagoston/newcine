-- A Pipoqueira, parte 11 (11/12/2026): o tempo de verdade do lago.
--
-- Pedido do Bruno (11/12/2026, 00h23): "Vamos utilizar a escolha de uma
-- cidade, API grátis Norway, dando pra trocar comprando uma passagem com
-- pipocas na banca da cobra".
--
-- Como fica:
--   • cada pessoa pesca numa cidade (popcorn_players.city). A primeira escolha
--     é de graça; trocar custa uma Passagem na Banca da Cobra (10 pipocas).
--     Assim ninguém pula de cidade em cidade atrás da tempestade da noite;
--   • o tempo do lago é o tempo de verdade dessa cidade, hora a hora, da
--     previsão da MET Norway (api.met.no, Locationforecast 2.0). A hora do dia
--     (noite, amanhecer...) é a hora local da cidade. A lua é a de sempre;
--   • quem pede o tempo é o banco (pg_net), nunca o aparelho de quem joga: o
--     servidor da MET não vê ninguém, e uma resposta serve a todos os que
--     pescam na mesma cidade. Os termos da MET são cumpridos aqui: o
--     User-Agent identifica o CineOracle e a página de contato; nada é pedido
--     antes do horário do cabeçalho Expires; o pedido seguinte manda
--     If-Modified-Since; as coordenadas têm no máximo 4 casas; só se pede
--     quando alguém olha o lago (nada de pedir com o jogo parado). Os dados
--     são CC BY 4.0: a tela dá o crédito e avisa que foram adaptados;
--   • enquanto o tempo de verdade não chega (a cidade acabou de ser
--     escolhida, ou a MET não respondeu), vale o tempo simulado de antes, com
--     a hora local da cidade.

-- ---------------------------------------------------------------------------
-- 1. As cidades
-- ---------------------------------------------------------------------------
create table if not exists public.popcorn_cities (
  id text primary key,
  name_pt text not null,
  name_en text not null,
  place_pt text not null,
  place_en text not null,
  region text not null check (region in ('br', 'world')),
  lat numeric(7, 4) not null,
  lon numeric(7, 4) not null,
  tz text not null,
  sort integer not null
);
alter table public.popcorn_cities enable row level security;

insert into public.popcorn_cities (id, name_pt, name_en, place_pt, place_en, region, lat, lon, tz, sort) values
  ('rio-branco', 'Rio Branco', 'Rio Branco', 'AC', 'AC, Brazil', 'br', -9.9747, -67.8100, 'America/Rio_Branco', 1),
  ('maceio', 'Maceió', 'Maceió', 'AL', 'AL, Brazil', 'br', -9.6658, -35.7353, 'America/Maceio', 2),
  ('macapa', 'Macapá', 'Macapá', 'AP', 'AP, Brazil', 'br', 0.0349, -51.0694, 'America/Belem', 3),
  ('manaus', 'Manaus', 'Manaus', 'AM', 'AM, Brazil', 'br', -3.1190, -60.0217, 'America/Manaus', 4),
  ('salvador', 'Salvador', 'Salvador', 'BA', 'BA, Brazil', 'br', -12.9714, -38.5014, 'America/Bahia', 5),
  ('fortaleza', 'Fortaleza', 'Fortaleza', 'CE', 'CE, Brazil', 'br', -3.7319, -38.5267, 'America/Fortaleza', 6),
  ('brasilia', 'Brasília', 'Brasília', 'DF', 'DF, Brazil', 'br', -15.7939, -47.8828, 'America/Sao_Paulo', 7),
  ('vitoria', 'Vitória', 'Vitória', 'ES', 'ES, Brazil', 'br', -20.3155, -40.3128, 'America/Sao_Paulo', 8),
  ('goiania', 'Goiânia', 'Goiânia', 'GO', 'GO, Brazil', 'br', -16.6869, -49.2648, 'America/Sao_Paulo', 9),
  ('sao-luis', 'São Luís', 'São Luís', 'MA', 'MA, Brazil', 'br', -2.5297, -44.3028, 'America/Fortaleza', 10),
  ('cuiaba', 'Cuiabá', 'Cuiabá', 'MT', 'MT, Brazil', 'br', -15.6014, -56.0979, 'America/Cuiaba', 11),
  ('campo-grande', 'Campo Grande', 'Campo Grande', 'MS', 'MS, Brazil', 'br', -20.4697, -54.6201, 'America/Campo_Grande', 12),
  ('belo-horizonte', 'Belo Horizonte', 'Belo Horizonte', 'MG', 'MG, Brazil', 'br', -19.9167, -43.9345, 'America/Sao_Paulo', 13),
  ('belem', 'Belém', 'Belém', 'PA', 'PA, Brazil', 'br', -1.4558, -48.4902, 'America/Belem', 14),
  ('joao-pessoa', 'João Pessoa', 'João Pessoa', 'PB', 'PB, Brazil', 'br', -7.1195, -34.8450, 'America/Fortaleza', 15),
  ('curitiba', 'Curitiba', 'Curitiba', 'PR', 'PR, Brazil', 'br', -25.4284, -49.2733, 'America/Sao_Paulo', 16),
  ('recife', 'Recife', 'Recife', 'PE', 'PE, Brazil', 'br', -8.0476, -34.8770, 'America/Recife', 17),
  ('teresina', 'Teresina', 'Teresina', 'PI', 'PI, Brazil', 'br', -5.0892, -42.8019, 'America/Fortaleza', 18),
  ('rio', 'Rio de Janeiro', 'Rio de Janeiro', 'RJ', 'RJ, Brazil', 'br', -22.9068, -43.1729, 'America/Sao_Paulo', 19),
  ('natal', 'Natal', 'Natal', 'RN', 'RN, Brazil', 'br', -5.7945, -35.2110, 'America/Fortaleza', 20),
  ('porto-alegre', 'Porto Alegre', 'Porto Alegre', 'RS', 'RS, Brazil', 'br', -30.0346, -51.2177, 'America/Sao_Paulo', 21),
  ('porto-velho', 'Porto Velho', 'Porto Velho', 'RO', 'RO, Brazil', 'br', -8.7612, -63.9004, 'America/Porto_Velho', 22),
  ('boa-vista', 'Boa Vista', 'Boa Vista', 'RR', 'RR, Brazil', 'br', 2.8235, -60.6758, 'America/Boa_Vista', 23),
  ('florianopolis', 'Florianópolis', 'Florianópolis', 'SC', 'SC, Brazil', 'br', -27.5954, -48.5480, 'America/Sao_Paulo', 24),
  ('sao-paulo', 'São Paulo', 'São Paulo', 'SP', 'SP, Brazil', 'br', -23.5505, -46.6333, 'America/Sao_Paulo', 25),
  ('aracaju', 'Aracaju', 'Aracaju', 'SE', 'SE, Brazil', 'br', -10.9472, -37.0731, 'America/Maceio', 26),
  ('palmas', 'Palmas', 'Palmas', 'TO', 'TO, Brazil', 'br', -10.1840, -48.3336, 'America/Araguaina', 27),
  ('noronha', 'Fernando de Noronha', 'Fernando de Noronha', 'PE', 'PE, Brazil', 'br', -3.8547, -32.4247, 'America/Noronha', 28),
  ('lisboa', 'Lisboa', 'Lisbon', 'Portugal', 'Portugal', 'world', 38.7223, -9.1393, 'Europe/Lisbon', 101),
  ('londres', 'Londres', 'London', 'Reino Unido', 'United Kingdom', 'world', 51.5072, -0.1276, 'Europe/London', 102),
  ('bergen', 'Bergen', 'Bergen', 'Noruega', 'Norway', 'world', 60.3913, 5.3221, 'Europe/Oslo', 103),
  ('reykjavik', 'Reykjavík', 'Reykjavík', 'Islândia', 'Iceland', 'world', 64.1466, -21.9426, 'Atlantic/Reykjavik', 104),
  ('cairo', 'Cairo', 'Cairo', 'Egito', 'Egypt', 'world', 30.0444, 31.2357, 'Africa/Cairo', 105),
  ('cidade-do-cabo', 'Cidade do Cabo', 'Cape Town', 'África do Sul', 'South Africa', 'world', -33.9249, 18.4241, 'Africa/Johannesburg', 106),
  ('mumbai', 'Mumbai', 'Mumbai', 'Índia', 'India', 'world', 19.0760, 72.8777, 'Asia/Kolkata', 107),
  ('singapura', 'Singapura', 'Singapore', 'Singapura', 'Singapore', 'world', 1.3521, 103.8198, 'Asia/Singapore', 108),
  ('toquio', 'Tóquio', 'Tokyo', 'Japão', 'Japan', 'world', 35.6762, 139.6503, 'Asia/Tokyo', 109),
  ('sydney', 'Sydney', 'Sydney', 'Austrália', 'Australia', 'world', -33.8688, 151.2093, 'Australia/Sydney', 110),
  ('honolulu', 'Honolulu', 'Honolulu', 'Havaí, EUA', 'Hawaii, USA', 'world', 21.3069, -157.8583, 'Pacific/Honolulu', 111),
  ('vancouver', 'Vancouver', 'Vancouver', 'Canadá', 'Canada', 'world', 49.2827, -123.1207, 'America/Vancouver', 112),
  ('nova-york', 'Nova York', 'New York', 'EUA', 'USA', 'world', 40.7128, -74.0060, 'America/New_York', 113),
  ('cidade-do-mexico', 'Cidade do México', 'Mexico City', 'México', 'Mexico', 'world', 19.4326, -99.1332, 'America/Mexico_City', 114),
  ('buenos-aires', 'Buenos Aires', 'Buenos Aires', 'Argentina', 'Argentina', 'world', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires', 115),
  ('ushuaia', 'Ushuaia', 'Ushuaia', 'Argentina', 'Argentina', 'world', -54.8019, -68.3030, 'America/Argentina/Ushuaia', 116)
on conflict (id) do nothing;

-- o tempo de cada cidade, como a MET mandou (já traduzido para o jogo): as
-- próximas 36 horas, hora a hora: [{t, sky, temp, wind (km/h), p (hPa)}]
create table if not exists public.popcorn_city_weather (
  city text primary key references public.popcorn_cities (id),
  hours jsonb,
  fetched_at timestamptz,
  expires_at timestamptz,
  last_modified text,
  status integer,
  req_id bigint,
  req_at timestamptz
);
alter table public.popcorn_city_weather enable row level security;

alter table public.popcorn_players add column if not exists city text references public.popcorn_cities (id);
alter table public.popcorn_players add column if not exists city_at timestamptz;

-- a Passagem, na Banca da Cobra (não fica na estante: é gasta na viagem)
alter table public.popcorn_shop drop constraint if exists popcorn_shop_kind_check;
alter table public.popcorn_shop add constraint popcorn_shop_kind_check check (kind in ('studio', 'kit', 'decor', 'guide', 'chip', 'ticket'));
update public.popcorn_shop set sort = 5 where id = 'chip-common';
update public.popcorn_shop set sort = 6 where id = 'outhouse';
update public.popcorn_shop set sort = 7 where id = 'kit-swamp';
insert into public.popcorn_shop (id, kind, price, requires, is_open, sort) values ('ticket', 'ticket', 10, 'tank', true, 4)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. O tempo da MET
-- ---------------------------------------------------------------------------
-- o símbolo da previsão (next_1_hours.summary.symbol_code) vira um dos seis céus do jogo
create or replace function public.popcorn_met_sky(p_symbol text, p_wind numeric)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
           when p_symbol is null then 'cloudy'
           when p_symbol like '%thunder%' or p_symbol like 'heavy%' then 'storm'
           when p_symbol like 'fog%' then 'fog'
           when p_symbol like '%rain%' or p_symbol like '%sleet%' or p_symbol like '%snow%' then 'drizzle'
           when coalesce(p_wind, 0) >= 9 then 'wind'
           when p_symbol like 'clearsky%' or p_symbol like 'fair%' then 'clear'
           else 'cloudy'
         end;
$function$;

-- a hora do dia do jogo para uma hora local (os mesmos blocos de 4 horas de sempre)
create or replace function public.popcorn_period_of(p_hour integer)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select (array['night', 'dawn', 'morning', 'midday', 'dusk', 'night'])[least(5, greatest(0, p_hour / 4)) + 1];
$function$;

-- Pede o tempo da cidade, se for a hora (pg_net: a resposta chega sozinha,
-- logo depois do fim da transação, e é lida em popcorn_weather_collect).
create or replace function public.popcorn_weather_request(p_city text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c popcorn_cities;
  w popcorn_city_weather;
  v_headers jsonb;
  v_req bigint;
begin
  select * into c from popcorn_cities where id = p_city;
  if not found then
    return;
  end if;
  insert into popcorn_city_weather (city) values (p_city) on conflict do nothing;
  select * into w from popcorn_city_weather where city = p_city for update;
  -- já há um pedido no ar, ou o que temos ainda vale (o cabeçalho Expires da MET)
  if (w.req_id is not null and w.req_at > now() - interval '2 minutes') or (w.expires_at is not null and w.expires_at > now()) then
    return;
  end if;
  v_headers := jsonb_build_object('User-Agent', 'CineOracle/1.0 https://cineoracle.com/privacidade');
  if w.last_modified is not null and w.hours is not null then
    v_headers := v_headers || jsonb_build_object('If-Modified-Since', w.last_modified);
  end if;
  v_req := net.http_get(
    url := 'https://api.met.no/weatherapi/locationforecast/2.0/compact',
    params := jsonb_build_object('lat', c.lat::text, 'lon', c.lon::text),
    headers := v_headers,
    timeout_milliseconds := 8000
  );
  update popcorn_city_weather set req_id = v_req, req_at = now() where city = p_city;
end;
$function$;
revoke all on function public.popcorn_weather_request(text) from public, anon, authenticated;

-- Lê a resposta do pedido, se ela chegou.
create or replace function public.popcorn_weather_collect(p_city text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  w popcorn_city_weather;
  r record;
  v_hours jsonb;
  v_exp timestamptz;
begin
  select * into w from popcorn_city_weather where city = p_city for update;
  if not found or w.req_id is null then
    return;
  end if;
  select id, status_code, headers, content into r from net._http_response where id = w.req_id;
  if not found then
    -- sem resposta em 2 minutos: o pedido se perdeu; libera para pedir de novo
    if w.req_at < now() - interval '2 minutes' then
      update popcorn_city_weather set req_id = null where city = p_city;
    end if;
    return;
  end if;
  begin
    v_exp := coalesce(r.headers ->> 'Expires', r.headers ->> 'expires')::timestamptz;
  exception when others then
    v_exp := null;
  end;
  if r.status_code = 200 then
    select jsonb_agg(jsonb_build_object(
             't', ts ->> 'time',
             'sky', popcorn_met_sky(ts #>> '{data,next_1_hours,summary,symbol_code}', (ts #>> '{data,instant,details,wind_speed}')::numeric),
             'temp', round((ts #>> '{data,instant,details,air_temperature}')::numeric)::int,
             'wind', round((ts #>> '{data,instant,details,wind_speed}')::numeric * 3.6)::int,
             'p', (ts #>> '{data,instant,details,air_pressure_at_sea_level}')::numeric
           ) order by (ts ->> 'time')::timestamptz)
      into v_hours
      from jsonb_array_elements(r.content::jsonb #> '{properties,timeseries}') ts
     where (ts ->> 'time')::timestamptz >= date_trunc('hour', now()) - interval '1 hour'
       and (ts ->> 'time')::timestamptz <= now() + interval '36 hours'
       and ts #> '{data,next_1_hours}' is not null;
    update popcorn_city_weather
       set hours = coalesce(v_hours, hours), fetched_at = now(), status = 200, req_id = null,
           expires_at = greatest(coalesce(v_exp, now() + interval '30 minutes'), now() + interval '10 minutes'),
           last_modified = coalesce(r.headers ->> 'Last-Modified', r.headers ->> 'last-modified', last_modified)
     where city = p_city;
  elsif r.status_code = 304 then
    update popcorn_city_weather
       set status = 304, req_id = null,
           expires_at = greatest(coalesce(v_exp, now() + interval '30 minutes'), now() + interval '10 minutes')
     where city = p_city;
  else
    -- erro (429 = devagar; 403; 5xx) ou sem resposta: espera antes de pedir de novo
    update popcorn_city_weather
       set status = coalesce(r.status_code, -1), req_id = null,
           expires_at = now() + case when r.status_code = 429 then interval '1 hour' else interval '30 minutes' end
     where city = p_city;
  end if;
exception when others then
  update popcorn_city_weather set req_id = null, status = -1, expires_at = now() + interval '30 minutes' where city = p_city;
end;
$function$;
revoke all on function public.popcorn_weather_collect(text) from public, anon, authenticated;

-- A cidade como a tela mostra.
create or replace function public.popcorn_city_json(p_city text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object('id', c.id, 'name_pt', c.name_pt, 'name_en', c.name_en, 'place_pt', c.place_pt, 'place_en', c.place_en, 'region', c.region, 'tz', c.tz)
    from popcorn_cities c where c.id = p_city;
$function$;
revoke all on function public.popcorn_city_json(text) from public, anon, authenticated;

-- O boletim do lago com o tempo de verdade da cidade (nulo = ainda não há).
-- O mesmo formato de popcorn_lake_weather: a chave muda a cada hora.
create or replace function public.popcorn_city_weather_json(p_city text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  c popcorn_cities;
  v_hours jsonb;
  v_now timestamptz := date_trunc('hour', now());
  h0 jsonb;
  h3 jsonb;
  hn jsonb;
  v_pressure text;
  v_period text;
  v_moon text := popcorn_lake_block(now()) ->> 'moon';
  v_bite int;
  v_next jsonb := '[]'::jsonb;
  i int;
begin
  select * into c from popcorn_cities where id = p_city;
  select w.hours into v_hours from popcorn_city_weather w where w.city = p_city;
  if c.id is null or v_hours is null then
    return null;
  end if;
  select x into h0 from jsonb_array_elements(v_hours) x where (x ->> 't')::timestamptz = v_now;
  if h0 is null then
    return null;
  end if;
  select x into h3 from jsonb_array_elements(v_hours) x where (x ->> 't')::timestamptz = v_now + interval '3 hours';
  v_pressure := case
                  when h3 is null then 'steady'
                  when (h3 ->> 'p')::numeric - (h0 ->> 'p')::numeric <= -1 then 'falling'
                  when (h3 ->> 'p')::numeric - (h0 ->> 'p')::numeric >= 1 then 'rising'
                  else 'steady'
                end;
  v_period := popcorn_period_of(extract(hour from (now() at time zone c.tz))::int);
  v_bite := 50
    + (case v_period when 'dawn' then 20 when 'dusk' then 20 when 'midday' then -15 when 'night' then 5 else 0 end)
    + (case v_pressure when 'falling' then 15 when 'rising' then -10 else 0 end)
    + (case h0 ->> 'sky' when 'cloudy' then 10 when 'drizzle' then 15 when 'storm' then -5 when 'fog' then 5 when 'wind' then -5 else 0 end)
    + (case v_moon when 'full' then 10 when 'new' then 5 else 0 end);
  for i in 1..3 loop
    select x into hn from jsonb_array_elements(v_hours) x where (x ->> 't')::timestamptz = v_now + make_interval(hours => 4 * i);
    if hn is not null then
      v_next := v_next || jsonb_build_array(jsonb_build_object(
        'from', v_now + make_interval(hours => 4 * i),
        'until', v_now + make_interval(hours => 4 * i + 1),
        'sky', hn ->> 'sky',
        'period', popcorn_period_of(extract(hour from ((v_now + make_interval(hours => 4 * i)) at time zone c.tz))::int),
        'wind', (hn ->> 'wind')::int,
        'temp', (hn ->> 'temp')::int,
        'moon', v_moon));
    end if;
  end loop;
  return jsonb_build_object(
    'key', c.id || ':' || to_char(v_now at time zone 'UTC', 'YYYYMMDDHH24'),
    'from', v_now,
    'until', v_now + interval '1 hour',
    'sky', h0 ->> 'sky',
    'period', v_period,
    'wind', (h0 ->> 'wind')::int,
    'temp', (h0 ->> 'temp')::int,
    'moon', v_moon,
    'pressure', v_pressure,
    'bite', least(99, greatest(5, v_bite)),
    'next', v_next,
    'source', 'met',
    'tz', c.tz,
    'city', c.id);
end;
$function$;
revoke all on function public.popcorn_city_weather_json(text) from public, anon, authenticated;

-- O tempo do lago de uma pessoa: o da cidade dela; sem cidade (o aplicativo
-- de antes da escolha), o simulado de sempre.
create or replace function public.popcorn_weather_for(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_city text;
  v_tz text;
  v_w jsonb;
begin
  select pl.city into v_city from popcorn_players pl where pl.user_id = p_uid;
  if v_city is null then
    return popcorn_lake_weather(now()) || jsonb_build_object('source', 'sim');
  end if;
  perform popcorn_weather_collect(v_city);
  perform popcorn_weather_request(v_city);
  v_w := popcorn_city_weather_json(v_city);
  if v_w is not null then
    return v_w;
  end if;
  -- o tempo de verdade ainda não chegou: o simulado, com a hora local da cidade
  select c.tz into v_tz from popcorn_cities c where c.id = v_city;
  v_w := popcorn_lake_weather(now());
  return v_w || jsonb_build_object(
    'key', 'sim:' || v_city || ':' || (v_w ->> 'key'),
    'period', popcorn_period_of(extract(hour from (now() at time zone v_tz))::int),
    'source', 'sim',
    'tz', v_tz,
    'city', v_city,
    'pending', exists (select 1 from popcorn_city_weather w where w.city = v_city and w.req_id is not null));
end;
$function$;
revoke all on function public.popcorn_weather_for(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. O lago passa a usar o tempo da cidade (remendos na versão do banco)
-- ---------------------------------------------------------------------------
do $patch$
declare
  v_def text;
begin
  -- popcorn_lake: o tempo e a cidade
  v_def := pg_get_functiondef('public.popcorn_lake()'::regprocedure);
  if position('popcorn_weather_for' in v_def) = 0 then
    if position('v_weather := popcorn_lake_weather(now());' in v_def) = 0 or position('''weather'', v_weather,' in v_def) = 0 then
      raise exception 'popcorn_lake mudou: os pontos do remendo não estão lá';
    end if;
    v_def := replace(v_def, 'v_weather := popcorn_lake_weather(now());', 'v_weather := popcorn_weather_for(v_uid);');
    v_def := replace(v_def, '''weather'', v_weather,', '''weather'', v_weather,' || chr(10) || '    ''city'', popcorn_city_json((select x.city from popcorn_players x where x.user_id = v_uid)),');
    execute v_def;
  end if;
  -- popcorn_cast: o lago "virou" quando a chave do tempo da pessoa mudou
  v_def := pg_get_functiondef('public.popcorn_cast(bigint,integer)'::regprocedure);
  if position('popcorn_weather_for' in v_def) = 0 then
    if position('b.block <> (popcorn_lake_block(now()) ->> ''key'')' in v_def) = 0 then
      raise exception 'popcorn_cast mudou: a pergunta do tempo não está lá';
    end if;
    execute replace(v_def, 'b.block <> (popcorn_lake_block(now()) ->> ''key'')', 'b.block <> (popcorn_weather_for(v_uid) ->> ''key'')');
  end if;
  -- popcorn_state: a cidade da pessoa
  v_def := pg_get_functiondef('public.popcorn_state(uuid)'::regprocedure);
  if position('''city''' in v_def) = 0 then
    if position('''tester'', public.is_director_user(p_uid),' in v_def) = 0 then
      raise exception 'popcorn_state mudou: o ponto do remendo não está lá';
    end if;
    execute replace(v_def, '''tester'', public.is_director_user(p_uid),', '''tester'', public.is_director_user(p_uid),' || chr(10) || '    ''city'', pl.city,');
  end if;
  -- popcorn_buy: a Passagem não se compra sozinha (é gasta em popcorn_travel)
  v_def := pg_get_functiondef('public.popcorn_buy(text)'::regprocedure);
  if position('use_travel' in v_def) = 0 then
    if position('if not it.is_open then' in v_def) = 0 then
      raise exception 'popcorn_buy mudou: o ponto do remendo não está lá';
    end if;
    execute replace(v_def, 'if not it.is_open then',
      'if it.kind = ''ticket'' then' || chr(10) || '    return jsonb_build_object(''ok'', false, ''error'', ''use_travel'');' || chr(10) || '  end if;' || chr(10) || '  if not it.is_open then');
  end if;
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 4. Escolher a cidade e viajar
-- ---------------------------------------------------------------------------
create or replace function public.get_popcorn_cities()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  it popcorn_shop;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  pl := popcorn_player(v_uid);
  select * into it from popcorn_shop where id = 'ticket';
  return jsonb_build_object(
    'ok', true,
    'current', pl.city,
    'free', pl.city is null,
    'price', it.price,
    'open', it.is_open,
    'popcorn', pl.popcorn,
    'cities', (select jsonb_agg(popcorn_city_json(c.id) order by c.sort) from popcorn_cities c));
end;
$function$;
revoke all on function public.get_popcorn_cities() from public, anon;
grant execute on function public.get_popcorn_cities() to authenticated;

-- A primeira cidade é de graça; trocar gasta uma Passagem (o preço da banca).
create or replace function public.popcorn_travel(p_city text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pl popcorn_players;
  it popcorn_shop;
  v_paid int := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if popcorn_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  perform pg_advisory_xact_lock(hashtext('popcorn:' || v_uid::text));
  pl := popcorn_player(v_uid);
  if not exists (select 1 from popcorn_owned o where o.user_id = v_uid and o.item_id = 'tank') then
    return jsonb_build_object('ok', false, 'error', 'no_tank');
  end if;
  if not exists (select 1 from popcorn_cities c where c.id = p_city) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if pl.city = p_city then
    return jsonb_build_object('ok', false, 'error', 'same');
  end if;
  if pl.city is not null then
    select * into it from popcorn_shop where id = 'ticket';
    if not it.is_open then
      return jsonb_build_object('ok', false, 'error', 'out_of_order');
    end if;
    if pl.popcorn < it.price then
      return jsonb_build_object('ok', false, 'error', 'poor', 'missing', it.price - pl.popcorn);
    end if;
    v_paid := it.price;
    update popcorn_players set popcorn = popcorn - it.price where user_id = v_uid;
    insert into popcorn_ledger (user_id, delta, reason, ref) values (v_uid, -it.price, 'buy', 'ticket:' || p_city);
  end if;
  update popcorn_players set city = p_city, city_at = now(), updated_at = now() where user_id = v_uid;
  -- já pede o tempo da cidade nova (a resposta chega antes de a pessoa abrir o lago)
  perform popcorn_weather_request(p_city);
  return jsonb_build_object('ok', true, 'city', popcorn_city_json(p_city), 'paid', v_paid, 'state', popcorn_state(v_uid));
end;
$function$;
revoke all on function public.popcorn_travel(text) from public, anon;
grant execute on function public.popcorn_travel(text) to authenticated;
