-- Jornal, Previsão da Semana (11/12/2026): filmes da semana com bônus de clima.
--
-- Pedido do Bruno (11/12/2026, 13h33): "vamos fazer um módulo próprio para o
-- jornal, desconectado da pesca, onde o usuário digita a cidade dele, e temos
-- a previsão dos filmes para a semana, que aleatoriamente escolhidos entre
-- qualquer título da prateleira de acordo com sua prévia seleção, adicionamos
-- um 'bônus de clima' para assistir. Seria interessante ter mapeado época do
-- ano também, estação, festividades, como atributos selecionáveis para a
-- primeira seleção, tudo de acordo com a região global da cidade selecionada".
-- Resposta do Bruno ao desenho (13h38): o bônus é um "Título extra".
--
-- Como fica:
--   • a pessoa digita a cidade e toca Buscar. O banco pergunta ao Nominatim
--     (OpenStreetMap), nunca o aparelho: sem autocompletar, no máximo um
--     pedido por segundo para o site todo, resultado guardado por 30 dias,
--     User-Agent do CineOracle. A cidade fica só com 2 casas de lat/lon;
--   • a semana é a do jornal, de terça a segunda, no horário local da cidade
--     (aproximado pela longitude: round(lon/15) horas de UTC);
--   • sete títulos, um por dia, sorteados das prateleiras (pool_titles) que a
--     pessoa escolheu (humores, oráculos, filme/série), sem repetir e sem os
--     títulos que ela já avaliou. Estação, época do ano e festividades da
--     região da cidade, quando ligadas, triplicam a chance de quem combina.
--     O sorteio é fixo na semana (semente = conta + terça);
--   • o oitavo título é o bônus de clima: o tempo da semana (MET Norway,
--     Locationforecast 2.0, pedido pelo banco como na pesca) puxa os humores
--     e as palavras-chave que combinam. Sem tempo, o bônus usa só estação,
--     época e festas;
--   • nada aqui tem som.
--
-- Desfazer (só os objetos desta migração; nada da pesca é tocado):
--   drop function if exists public.get_jornal_forecast();
--   drop function if exists public.jornal_wx_set_prefs(text[], text[], text[], boolean, boolean, text[]);
--   drop function if exists public.jornal_wx_set_city(text, text, integer);
--   drop function if exists public.jornal_wx_city_search(text, text);
--   drop function if exists public.jornal_wx_draw(uuid, text, text[], text[], text[], text[], text, text[], integer);
--   drop function if exists public.jornal_wx_week_climate(text, date);
--   drop function if exists public.jornal_wx_week_tags(date, text, text, boolean, boolean, text[]);
--   drop function if exists public.jornal_wx_weather_collect(text);
--   drop function if exists public.jornal_wx_weather_request(text);
--   drop function if exists public.jornal_wx_places_collect(text);
--   drop function if exists public.jornal_wx_day_climate(numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric);
--   drop function if exists public.jornal_wx_symbol_base(text);
--   drop function if exists public.jornal_wx_tag_on(text, date, text, text);
--   drop function if exists public.jornal_wx_season(date, text);
--   drop function if exists public.jornal_wx_easter(integer);
--   drop table if exists public.jornal_wx_picks, public.jornal_wx_prefs, public.jornal_wx_forecast,
--     public.jornal_wx_places, public.jornal_wx_tags;
--   (e reverter o commit do front: src/components/jornal/WeatherForecast.tsx,
--    src/lib/jornalForecast.ts e as linhas em Jornal.tsx e legalCopy.ts)

-- ---------------------------------------------------------------------------
-- 1. A tabela de climas, estações, épocas e festas
-- ---------------------------------------------------------------------------
create table if not exists public.jornal_wx_tags (
  key text primary key,
  kind text not null check (kind in ('climate', 'season', 'epoch', 'fest')),
  ord int not null,
  name_pt text not null,
  name_en text not null,
  moods text[] not null default '{}',
  keywords int[] not null default '{}',
  event_id text  -- lista do seasonal_events que também conta (só filmes)
);
alter table public.jornal_wx_tags enable row level security;
revoke all on public.jornal_wx_tags from anon, authenticated;

insert into public.jornal_wx_tags (key, kind, ord, name_pt, name_en, moods, keywords, event_id) values
  -- climas: ord é a precedência quando dois empatam
  ('tempestade', 'climate', 1, 'Tempestade', 'Storm', '{adrenaline}', '{14527,2215,2213,6941}', null),
  ('neve',       'climate', 2, 'Neve', 'Snow', '{family-time,romantic}', '{10794,3373,156783,3623}', null),
  ('neblina',    'climate', 3, 'Neblina', 'Fog', '{mind-blowing,drug-trip}', '{3002,162846,3030}', null),
  ('chuva',      'climate', 4, 'Chuva', 'Rain', '{dark-and-scary,catharsis}', '{2217,156507,3358}', null),
  ('calor',      'climate', 5, 'Calor', 'Heat', '{adventures,laugh-out-loud,romantic}', '{966,13088,18034,5349}', null),
  ('frio',       'climate', 6, 'Frio', 'Cold', '{family-time,romantic,dark-and-scary}', '{1442,3623,5198,11183}', null),
  ('vento',      'climate', 7, 'Vento', 'Wind', '{adventures,mind-blowing}', '{1965,658,1935}', null),
  ('sol',        'climate', 8, 'Sol', 'Sun', '{adventures,laugh-out-loud}', '{7312,6876}', null),
  ('nublado',    'climate', 9, 'Nublado', 'Cloudy', '{catharsis,romantic}', '{9914,13072}', null),
  -- estações (hemisfério pela latitude)
  ('verao',     'season', 1, 'Verão', 'Summer', '{adventures,laugh-out-loud}', '{13088,966,5767,14714}', null),
  ('outono',    'season', 2, 'Outono', 'Autumn', '{catharsis,dark-and-scary}', '{}', null),
  ('inverno',   'season', 3, 'Inverno', 'Winter', '{family-time,romantic,dark-and-scary}', '{1442,10794,3623}', null),
  ('primavera', 'season', 4, 'Primavera', 'Spring', '{romantic,family-time}', '{13072,13027}', null),
  -- épocas do ano
  ('fim-de-ano',   'epoch', 1, 'Fim de ano', 'Year''s end', '{family-time,laugh-out-loud}', '{207317,613}', null),
  ('ferias-verao', 'epoch', 2, 'Férias de verão', 'Summer holidays', '{adventures,family-time}', '{7312,6876,14724,5767}', null),
  ('ferias-julho', 'epoch', 3, 'Férias de julho', 'July holidays', '{family-time,adventures}', '{33694,6876}', null),
  -- festividades
  ('natal',          'fest', 1, 'Natal', 'Christmas', '{family-time,romantic}', '{207317,260365,1441}', 'christmas'),
  ('reveillon',      'fest', 2, 'Réveillon', 'New Year''s Eve', '{laugh-out-loud,romantic}', '{613,252123}', null),
  ('halloween',      'fest', 3, 'Halloween', 'Halloween', '{dark-and-scary}', '{3335,3358}', 'halloween'),
  ('carnaval',       'fest', 4, 'Carnaval', 'Carnival', '{laugh-out-loud,drug-trip}', '{3473}', null),
  ('namorados',      'fest', 5, 'Dia dos Namorados', 'Valentine''s Day', '{romantic}', '{160404,13072}', null),
  ('festa-junina',   'fest', 6, 'Festa Junina', 'June Festival', '{family-time,laugh-out-loud}', '{}', null),
  ('pascoa',         'fest', 7, 'Páscoa', 'Easter', '{family-time,catharsis}', '{}', null),
  ('acao-gracas',    'fest', 8, 'Ação de Graças', 'Thanksgiving', '{family-time,catharsis}', '{4543}', null),
  ('quatro-julho',   'fest', 9, '4 de Julho', 'Fourth of July', '{adventures,adrenaline}', '{159743}', null),
  ('muertos',        'fest', 10, 'Día de Muertos', 'Day of the Dead', '{family-time,dark-and-scary}', '{}', null),
  ('ano-novo-lunar', 'fest', 11, 'Ano Novo Lunar', 'Lunar New Year', '{family-time,adventures}', '{}', null),
  ('diwali',         'fest', 12, 'Diwali', 'Diwali', '{family-time,romantic}', '{}', null)
on conflict (key) do update set kind = excluded.kind, ord = excluded.ord, name_pt = excluded.name_pt,
  name_en = excluded.name_en, moods = excluded.moods, keywords = excluded.keywords, event_id = excluded.event_id;

-- ---------------------------------------------------------------------------
-- 2. Datas: Páscoa, estação, épocas e festas de cada região
-- ---------------------------------------------------------------------------
create or replace function public.jornal_wx_easter(p_year int)
returns date
language plpgsql
immutable
set search_path to 'public'
as $function$
declare
  a int := p_year % 19; b int := p_year / 100; c int := p_year % 100;
  d int; e int; f int; g int; h int; i int; k int; l int; m int; mo int; dy int;
begin
  d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4;
  l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  mo := (h + l - 7 * m + 114) / 31; dy := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(p_year, mo, dy);
end;
$function$;
revoke all on function public.jornal_wx_easter(int) from public, anon, authenticated;

-- estação do dia no hemisfério ('N' ou 'S')
create or replace function public.jornal_wx_season(p_day date, p_hemi text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
    when md between '0320' and '0620' then case when p_hemi = 'S' then 'outono' else 'primavera' end
    when md between '0621' and '0921' then case when p_hemi = 'S' then 'inverno' else 'verao' end
    when md between '0922' and '1220' then case when p_hemi = 'S' then 'primavera' else 'outono' end
    else case when p_hemi = 'S' then 'verao' else 'inverno' end
  end
  from (select to_char(p_day, 'MMDD') as md) x;
$function$;
revoke all on function public.jornal_wx_season(date, text) from public, anon, authenticated;

-- a época ou festa vale nesse dia, nesse hemisfério e nesse país?
create or replace function public.jornal_wx_tag_on(p_key text, p_day date, p_hemi text, p_cc text)
returns boolean
language plpgsql
immutable
set search_path to 'public'
as $function$
declare
  md text := to_char(p_day, 'MMDD');
  mon int := extract(month from p_day)::int;
  dom int := extract(day from p_day)::int;
  dow int := extract(isodow from p_day)::int;
  y int := extract(year from p_day)::int;
  cc text := upper(coalesce(p_cc, ''));
  ea date;
  lunar date[] := array['2026-02-17','2027-02-06','2028-01-26','2029-02-13','2030-02-03','2031-01-23']::date[];
  diwali date[] := array['2026-11-08','2027-10-29','2028-10-17','2029-11-05','2030-10-26','2031-11-14']::date[];
  x date;
begin
  case p_key
    when 'fim-de-ano' then return md >= '1215' or md <= '0106';
    when 'ferias-verao' then return (p_hemi = 'S' and mon in (1, 2)) or (p_hemi = 'N' and mon in (7, 8));
    when 'ferias-julho' then return p_hemi = 'S' and mon = 7;
    when 'natal' then return md between '1201' and '1225';
    when 'reveillon' then return md >= '1226' or md <= '0101';
    when 'halloween' then return mon = 10;
    when 'carnaval' then
      if cc not in ('BR', 'PT', 'IT', 'DE', 'TT') then return false; end if;
      ea := jornal_wx_easter(y);
      return p_day between ea - 50 and ea - 46;
    when 'namorados' then
      return (cc = 'BR' and md = '0612') or (cc <> 'BR' and md = '0214');
    when 'festa-junina' then return cc = 'BR' and mon = 6;
    when 'pascoa' then
      if cc not in ('BR','PT','ES','IT','FR','DE','AT','BE','NL','LU','CH','IE','GB','US','CA','MX','AR','CL','CO',
                    'PE','VE','UY','PY','BO','EC','CR','PA','GT','HN','SV','NI','DO','CU','PR','PL','CZ','SK','HU',
                    'HR','SI','RO','BG','GR','CY','MT','PH','AU','NZ','ZA','NO','SE','DK','FI','IS','EE','LV','LT',
                    'UA','RS','ME','MK','BA','AO','MZ','CV','ST','TL') then return false; end if;
      ea := jornal_wx_easter(y);
      return p_day between ea - 2 and ea;
    when 'acao-gracas' then
      return (cc = 'US' and mon = 11 and dow = 4 and dom between 22 and 28)
          or (cc = 'CA' and mon = 10 and dow = 1 and dom between 8 and 14);
    when 'quatro-julho' then return cc = 'US' and md = '0704';
    when 'muertos' then return cc = 'MX' and md between '1031' and '1102';
    when 'ano-novo-lunar' then
      if cc not in ('CN', 'TW', 'HK', 'MO', 'SG', 'VN', 'KR', 'MY') then return false; end if;
      foreach x in array lunar loop
        if p_day between x - 1 and x + 6 then return true; end if;
      end loop;
      return false;
    when 'diwali' then
      if cc not in ('IN', 'NP') then return false; end if;
      foreach x in array diwali loop
        if p_day between x - 2 and x + 2 then return true; end if;
      end loop;
      return false;
    else return false;
  end case;
end;
$function$;
revoke all on function public.jornal_wx_tag_on(text, date, text, text) from public, anon, authenticated;

-- estação (meio da semana), épocas e festas da semana, conforme a seleção
create or replace function public.jornal_wx_week_tags(p_week date, p_hemi text, p_cc text,
  p_season boolean, p_epoch boolean, p_fest_off text[])
returns text[]
language sql
stable
set search_path to 'public'
as $function$
  select coalesce(array_agg(k order by kord), '{}') from (
    select jornal_wx_season(p_week + 3, p_hemi) as k, 0 as kord where p_season
    union all
    select t.key, case t.kind when 'epoch' then 100 else 200 end + t.ord
      from jornal_wx_tags t
     where ((t.kind = 'epoch' and p_epoch) or (t.kind = 'fest' and not (t.key = any(coalesce(p_fest_off, '{}')))))
       and exists (select 1 from generate_series(0, 6) g where jornal_wx_tag_on(t.key, p_week + g, p_hemi, p_cc))
  ) s;
$function$;
revoke all on function public.jornal_wx_week_tags(date, text, text, boolean, boolean, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. A cidade: busca no Nominatim (OpenStreetMap), pelo banco
-- ---------------------------------------------------------------------------
create table if not exists public.jornal_wx_places (
  q text primary key,          -- texto normalizado + '|' + língua
  results jsonb,
  status int,
  req_id bigint,
  req_at timestamptz,
  fetched_at timestamptz
);
alter table public.jornal_wx_places enable row level security;
revoke all on public.jornal_wx_places from anon, authenticated;

create or replace function public.jornal_wx_places_collect(p_q text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  w jornal_wx_places;
  r record;
  v_res jsonb;
begin
  select * into w from jornal_wx_places where q = p_q for update;
  if not found or w.req_id is null then
    return;
  end if;
  select id, status_code, content into r from net._http_response where id = w.req_id;
  if not found then
    if w.req_at < now() - interval '2 minutes' then
      update jornal_wx_places set req_id = null, status = -1, fetched_at = now() where q = p_q;
    end if;
    return;
  end if;
  if r.status_code = 200 then
    select coalesce(jsonb_agg(x order by x ->> 'i'), '[]') into v_res from (
      select distinct on (lower(nm), lower(coalesce(rg, '')), cc)
             jsonb_build_object('i', lpad(ord::text, 2, '0'), 'name', nm, 'region', rg, 'country', ct, 'cc', cc,
                                'lat', round(la, 2), 'lon', round(lo, 2)) as x
        from (
          select e.ord,
                 coalesce(nullif(e.v ->> 'name', ''), split_part(e.v ->> 'display_name', ',', 1)) as nm,
                 coalesce(e.v #>> '{address,state}', e.v #>> '{address,region}', e.v #>> '{address,county}') as rg,
                 e.v #>> '{address,country}' as ct,
                 upper(e.v #>> '{address,country_code}') as cc,
                 (e.v ->> 'lat')::numeric as la,
                 (e.v ->> 'lon')::numeric as lo
            from jsonb_array_elements(r.content::jsonb) with ordinality e(v, ord)
           where e.v ->> 'lat' is not null and e.v ->> 'lon' is not null
        ) z
       where nm is not null and la between -90 and 90 and lo between -180 and 180
       order by lower(nm), lower(coalesce(rg, '')), cc, ord
    ) s;
    update jornal_wx_places set results = v_res, status = 200, req_id = null, fetched_at = now() where q = p_q;
  else
    update jornal_wx_places set status = coalesce(r.status_code, -1), req_id = null, fetched_at = now() where q = p_q;
  end if;
exception when others then
  update jornal_wx_places set req_id = null, status = -1, fetched_at = now() where q = p_q;
end;
$function$;
revoke all on function public.jornal_wx_places_collect(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. O tempo: MET Norway por lugar (lat,lon com 2 casas), dias guardados
-- ---------------------------------------------------------------------------
create table if not exists public.jornal_wx_forecast (
  place text primary key,      -- 'lat,lon'
  lat numeric not null,
  lon numeric not null,
  days jsonb not null default '{}',  -- {"2026-12-15": {"c": "chuva", "tmax": 21, "tmin": 15, "wind": 18, "n": 13}}
  fetched_at timestamptz,
  expires_at timestamptz,
  last_modified text,
  status int,
  req_id bigint,
  req_at timestamptz
);
alter table public.jornal_wx_forecast enable row level security;
revoke all on public.jornal_wx_forecast from anon, authenticated;

create or replace function public.jornal_wx_symbol_base(p_sym text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
    when p_sym is null then null
    when p_sym like '%thunder%' or p_sym like 'heavyrain%' then 'storm'
    when p_sym like '%snow%' or p_sym like '%sleet%' then 'snow'
    when p_sym like 'fog%' then 'fog'
    when p_sym like '%rain%' then 'rain'
    when p_sym like 'cloudy%' then 'cloud'
    else 'clear'   -- clearsky, fair, partlycloudy
  end;
$function$;
revoke all on function public.jornal_wx_symbol_base(text) from public, anon, authenticated;

-- clima do dia: horas de 9h a 21h; tempestade conta se cobre 1/3 do dia, neve,
-- neblina e chuva se cobrem 1/4 (nessa precedência); senão calor, frio, vento,
-- e por fim sol ou nublado
create or replace function public.jornal_wx_day_climate(p_storm numeric, p_snow numeric, p_fog numeric,
  p_rain numeric, p_cloud numeric, p_clear numeric, p_tmax numeric, p_wind numeric)
returns text
language plpgsql
immutable
set search_path to 'public'
as $function$
declare
  tot numeric := coalesce(p_storm, 0) + coalesce(p_snow, 0) + coalesce(p_fog, 0) + coalesce(p_rain, 0)
               + coalesce(p_cloud, 0) + coalesce(p_clear, 0);
begin
  if tot <= 0 then return null; end if;
  if coalesce(p_storm, 0) >= tot / 3 then return 'tempestade'; end if;
  if coalesce(p_snow, 0) >= tot / 4 then return 'neve'; end if;
  if coalesce(p_fog, 0) >= tot / 4 then return 'neblina'; end if;
  if coalesce(p_storm, 0) + coalesce(p_rain, 0) >= tot / 4 then return 'chuva'; end if;
  if p_tmax >= 30 then return 'calor'; end if;
  if p_tmax <= 12 then return 'frio'; end if;
  if p_wind >= 30 then return 'vento'; end if;
  if coalesce(p_clear, 0) >= coalesce(p_cloud, 0) then return 'sol'; end if;
  return 'nublado';
end;
$function$;
revoke all on function public.jornal_wx_day_climate(numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric) from public, anon, authenticated;

create or replace function public.jornal_wx_weather_request(p_place text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  w jornal_wx_forecast;
  v_headers jsonb;
  v_req bigint;
begin
  select * into w from jornal_wx_forecast where place = p_place for update;
  if not found then
    return;
  end if;
  if (w.req_id is not null and w.req_at > now() - interval '2 minutes') or (w.expires_at is not null and w.expires_at > now()) then
    return;
  end if;
  v_headers := jsonb_build_object('User-Agent', 'CineOracle/1.0 https://cineoracle.com/privacidade');
  if w.last_modified is not null and w.days <> '{}'::jsonb then
    v_headers := v_headers || jsonb_build_object('If-Modified-Since', w.last_modified);
  end if;
  v_req := net.http_get(
    url := 'https://api.met.no/weatherapi/locationforecast/2.0/compact',
    params := jsonb_build_object('lat', w.lat::text, 'lon', w.lon::text),
    headers := v_headers,
    timeout_milliseconds := 8000
  );
  update jornal_wx_forecast set req_id = v_req, req_at = now() where place = p_place;
end;
$function$;
revoke all on function public.jornal_wx_weather_request(text) from public, anon, authenticated;

create or replace function public.jornal_wx_weather_collect(p_place text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  w jornal_wx_forecast;
  r record;
  v_new jsonb;
  v_days jsonb;
  v_exp timestamptz;
  v_off int;
  v_today date;
begin
  select * into w from jornal_wx_forecast where place = p_place for update;
  if not found or w.req_id is null then
    return;
  end if;
  select id, status_code, headers, content into r from net._http_response where id = w.req_id;
  if not found then
    if w.req_at < now() - interval '2 minutes' then
      update jornal_wx_forecast set req_id = null where place = p_place;
    end if;
    return;
  end if;
  begin
    v_exp := coalesce(r.headers ->> 'Expires', r.headers ->> 'expires')::timestamptz;
  exception when others then
    v_exp := null;
  end;
  v_off := round(w.lon / 15)::int;
  v_today := ((now() at time zone 'UTC') + make_interval(hours => v_off))::date;
  if r.status_code = 200 then
    with ts as (
      select ((t ->> 'time')::timestamptz at time zone 'UTC') + make_interval(hours => v_off) as lt,
             coalesce(t #>> '{data,next_1_hours,summary,symbol_code}', t #>> '{data,next_6_hours,summary,symbol_code}') as sym,
             (t #> '{data,next_1_hours}') is not null as hourly,
             (t #>> '{data,instant,details,air_temperature}')::numeric as temp,
             (t #>> '{data,instant,details,wind_speed}')::numeric * 3.6 as wind
        from jsonb_array_elements(r.content::jsonb #> '{properties,timeseries}') t
    ), hw as (
      select lt::date as d, jornal_wx_symbol_base(sym) as base, temp, wind,
             case
               when sym is null then 0
               when hourly then case when extract(hour from lt) between 9 and 21 then 1 else 0 end
               else greatest(0, least(extract(hour from lt) + 6, 22) - greatest(extract(hour from lt), 9))
             end as wt
        from ts
    ), dd as (
      select d,
             max(temp) as tmax, min(temp) as tmin, max(wind) as wmax,
             sum(wt) filter (where base = 'storm') as s_storm,
             sum(wt) filter (where base = 'snow') as s_snow,
             sum(wt) filter (where base = 'fog') as s_fog,
             sum(wt) filter (where base = 'rain') as s_rain,
             sum(wt) filter (where base = 'cloud') as s_cloud,
             sum(wt) filter (where base = 'clear') as s_clear,
             sum(wt) as n
        from hw group by d
    )
    select coalesce(jsonb_object_agg(d::text, jsonb_build_object(
             'c', jornal_wx_day_climate(s_storm, s_snow, s_fog, s_rain, s_cloud, s_clear, tmax, wmax),
             'tmax', round(tmax)::int, 'tmin', round(tmin)::int, 'wind', round(wmax)::int, 'n', n)), '{}')
      into v_new
      from dd where n > 0 and d >= v_today;
    -- junta com os dias guardados: dias passados ficam como estavam; hoje só
    -- troca se a nova leitura cobre pelo menos tantas horas quanto a antiga
    select coalesce(jsonb_object_agg(k, v), '{}') into v_days from (
      select o.key as k, o.value as v
        from jsonb_each(w.days) o
       where o.key::date >= v_today - 21
         and (not (v_new ? o.key)
              or (o.key::date = v_today and (o.value ->> 'n')::numeric > ((v_new -> o.key) ->> 'n')::numeric))
      union all
      select nn.key, nn.value
        from jsonb_each(v_new) nn
       where not (w.days ? nn.key)
          or nn.key::date > v_today
          or ((w.days -> nn.key) ->> 'n')::numeric <= (nn.value ->> 'n')::numeric
    ) m;
    update jornal_wx_forecast
       set days = v_days, fetched_at = now(), status = 200, req_id = null,
           expires_at = greatest(coalesce(v_exp, now() + interval '30 minutes'), now() + interval '10 minutes'),
           last_modified = coalesce(r.headers ->> 'Last-Modified', r.headers ->> 'last-modified', last_modified)
     where place = p_place;
  elsif r.status_code = 304 then
    update jornal_wx_forecast
       set status = 304, req_id = null,
           expires_at = greatest(coalesce(v_exp, now() + interval '30 minutes'), now() + interval '10 minutes')
     where place = p_place;
  else
    update jornal_wx_forecast
       set status = coalesce(r.status_code, -1), req_id = null,
           expires_at = now() + case when r.status_code = 429 then interval '1 hour' else interval '30 minutes' end
     where place = p_place;
  end if;
exception when others then
  update jornal_wx_forecast set req_id = null, status = -1, expires_at = now() + interval '30 minutes' where place = p_place;
end;
$function$;
revoke all on function public.jornal_wx_weather_collect(text) from public, anon, authenticated;

-- clima da semana: o mais comum entre os dias conhecidos (empate: precedência)
create or replace function public.jornal_wx_week_climate(p_place text, p_week date)
returns text
language sql
stable
set search_path to 'public'
as $function$
  select d.value ->> 'c'
    from jornal_wx_forecast f
    cross join lateral jsonb_each(f.days) d
    join jornal_wx_tags t on t.key = d.value ->> 'c'
   where f.place = p_place and d.key::date between p_week and p_week + 6
   group by d.value ->> 'c', t.ord
   order by count(*) desc, t.ord
   limit 1;
$function$;
revoke all on function public.jornal_wx_week_climate(text, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. A seleção de cada pessoa e o sorteio da semana
-- ---------------------------------------------------------------------------
create table if not exists public.jornal_wx_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  city_name text,
  city_region text,
  country text,
  cc text,
  lat numeric,
  lon numeric,
  moods text[],       -- null = todos
  oracles text[],     -- null = todos
  media text[],       -- null = filmes e séries
  use_season boolean not null default true,
  use_epoch boolean not null default true,
  fest_off text[] not null default '{}',
  search_day date,
  search_count int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.jornal_wx_prefs enable row level security;
revoke all on public.jornal_wx_prefs from anon, authenticated;

create table if not exists public.jornal_wx_picks (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  place text,
  tags text[] not null default '{}',
  picks jsonb not null default '[]',
  bonus jsonb,
  bonus_climate text,   -- null = ainda não sorteado; 'none' = sorteado sem tempo
  made_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.jornal_wx_picks enable row level security;
revoke all on public.jornal_wx_picks from anon, authenticated;

-- Sorteio ponderado sem repetição (chave = -ln(u)/peso, menores primeiro).
-- Um atributo (estação, época, festa) combina "forte" pela palavra-chave ou
-- pela lista do Natal/Halloween (×3) e "leve" só pelo humor (×1,5). A tela
-- mostra os fortes e, na estação, também o humor.
-- p_climate null: peso dos sete. Com clima: peso do título extra, em que o
-- clima pesa mais que tudo (humor +6, palavra-chave +10).
create or replace function public.jornal_wx_draw(p_uid uuid, p_seed text, p_moods text[], p_oracles text[],
  p_media text[], p_tags text[], p_climate text, p_exclude text[], p_n int)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  with sel as (
    select p.tmdb_id, p.media_type,
           array_agg(distinct p.mood_key) as moods,
           array_agg(distinct p.card_type) as oracles
      from pool_titles p
     where p.mood_key in (select mood_key from cine_moods)
       and (p_moods is null or p.mood_key = any(p_moods))
       and (p_oracles is null or p.card_type = any(p_oracles))
       and (p_media is null or p.media_type = any(p_media))
     group by p.tmdb_id, p.media_type
  ), tg as materialized (
    select t.key, t.kind, t.moods, t.keywords,
           case when t.event_id is null then '{}'::int[] else (
             select coalesce(array_agg(distinct v::text::int), '{}')
               from seasonal_events se,
                    lateral (select jsonb_path_query(coalesce(se.movie_ids, '[]'), '$[*]') as v
                             union all
                             select jsonb_path_query(coalesce(se.movie_lists, '[]'), '$[*][*]')) z
              where se.id = t.event_id and jsonb_typeof(z.v) = 'number') end as ev
      from jornal_wx_tags t
     where t.key = any(coalesce(p_tags, '{}'))
  ), cl as materialized (
    select moods, keywords from jornal_wx_tags where key = p_climate and kind = 'climate'
  ), cand as (
    select s.tmdb_id, s.media_type, s.moods, s.oracles,
           mc.title_pt, mc.title_en, mc.poster_path, mc.poster_path_pt, extract(year from mc.release_date)::int as yr,
           array(select (e ->> 'id')::int
                   from jsonb_array_elements(case when jsonb_typeof(mc.keywords) = 'array' then mc.keywords else '[]' end) e
                  where e ->> 'id' ~ '^[0-9]+$') as kw
      from sel s
      join movie_cache mc on mc.tmdb_id = s.tmdb_id and mc.media_type = s.media_type
     where (s.tmdb_id::text || ':' || s.media_type) <> all(coalesce(p_exclude, '{}'))
       and not exists (select 1 from user_movies um
                        where um.user_id = p_uid and um.movie_id = s.tmdb_id and um.media_type = s.media_type
                          and um.rating is not null)
  ), scored as (
    select c.*,
           array(select tg.key from tg
                  where tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev))) as strong,
           array(select tg.key from tg
                  where tg.moods && c.moods
                    and not (tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev)))) as soft,
           array(select tg.key from tg
                  where tg.keywords && c.kw or (c.media_type = 'movie' and c.tmdb_id = any(tg.ev))
                     or (tg.kind = 'season' and tg.moods && c.moods)) as shown,
           coalesce((select cl.moods && c.moods from cl), false) as cl_mood,
           coalesce((select cl.keywords && c.kw from cl), false) as cl_kw
      from cand c
  ), weighted as (
    select s.*,
           case when p_climate is null
                then power(3::float8, cardinality(s.strong)) * power(1.5::float8, cardinality(s.soft))
                else 1 + 6 * (s.cl_mood)::int + 10 * (s.cl_kw)::int + 2 * cardinality(s.strong)
                       + 0.5 * cardinality(s.soft) end as w,
           ((hashtextextended(p_seed || ':' || s.tmdb_id || ':' || s.media_type, 0) & 9007199254740991)::float8 + 0.5)
             / 9007199254740992.0 as u
      from scored s
  ), chosen as (
    select w.*, -ln(w.u) / w.w as k from weighted w order by k limit greatest(p_n, 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.tmdb_id, 'mt', c.media_type, 'tp', c.title_pt, 'te', c.title_en,
           'pp', c.poster_path, 'ppt', c.poster_path_pt, 'y', c.yr,
           'mood', (select m.mood_key from cine_moods m
                     where m.mood_key = any(c.moods)
                     order by (p_climate is not null and m.mood_key = any(coalesce((select cl.moods from cl), '{}'))) desc,
                              m.sort_order
                     limit 1),
           'oracle', (select o from unnest(c.oracles) o order by array_position(array['bogart','fincher','cypher'], o) limit 1),
           'tags', to_jsonb(c.shown),
           'climate', c.cl_mood or c.cl_kw
         ) order by c.k), '[]')
    from chosen c;
$function$;
revoke all on function public.jornal_wx_draw(uuid, text, text[], text[], text[], text[], text, text[], int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. O que o app chama
-- ---------------------------------------------------------------------------
-- Busca a cidade. Devolve {status: 'ok', results} | {status: 'pending'} (o app
-- pergunta de novo em instantes) | {status: 'error'} | {status: 'limit'}.
create or replace function public.jornal_wx_city_search(p_q text, p_lang text default 'pt')
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_lang text := case when p_lang = 'en' then 'en' else 'pt' end;
  v_text text := lower(regexp_replace(btrim(coalesce(p_q, '')), '\s+', ' ', 'g'));
  v_key text;
  w jornal_wx_places;
  pr jornal_wx_prefs;
  v_req bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from bot_accounts where user_id = v_uid) then
    return jsonb_build_object('status', 'error');
  end if;
  if char_length(v_text) < 2 or char_length(v_text) > 80 then
    return jsonb_build_object('status', 'short');
  end if;
  v_key := v_text || '|' || v_lang;

  perform jornal_wx_places_collect(v_key);
  select * into w from jornal_wx_places where q = v_key;
  if found and w.status = 200 and w.fetched_at > now() - interval '30 days' then
    return jsonb_build_object('status', 'ok', 'q', v_text, 'results', coalesce(w.results, '[]'));
  end if;
  if found and w.req_id is not null then
    return jsonb_build_object('status', 'pending');
  end if;
  if found and w.status is not null and w.status <> 200 and w.fetched_at > now() - interval '5 minutes' then
    return jsonb_build_object('status', 'error');
  end if;

  -- um pedido por segundo para o site todo (regra do Nominatim)
  perform pg_advisory_xact_lock(hashtext('jornal_wx_nominatim'));
  if exists (select 1 from jornal_wx_places where req_at > now() - interval '1100 milliseconds') then
    return jsonb_build_object('status', 'pending');
  end if;
  -- e até 30 buscas novas por dia por pessoa
  insert into jornal_wx_prefs (user_id) values (v_uid) on conflict do nothing;
  select * into pr from jornal_wx_prefs where user_id = v_uid for update;
  if pr.search_day = current_date and pr.search_count >= 30 then
    return jsonb_build_object('status', 'limit');
  end if;
  update jornal_wx_prefs
     set search_count = case when search_day = current_date then search_count + 1 else 1 end,
         search_day = current_date
   where user_id = v_uid;

  v_req := net.http_get(
    url := 'https://nominatim.openstreetmap.org/search',
    params := jsonb_build_object('q', v_text, 'format', 'jsonv2', 'addressdetails', '1', 'limit', '5',
                                 'featureType', 'settlement', 'accept-language', v_lang),
    headers := jsonb_build_object('User-Agent', 'CineOracle/1.0 https://cineoracle.com/privacidade'),
    timeout_milliseconds := 8000
  );
  insert into jornal_wx_places (q, req_id, req_at) values (v_key, v_req, now())
  on conflict (q) do update set req_id = excluded.req_id, req_at = excluded.req_at;
  return jsonb_build_object('status', 'pending');
end;
$function$;
revoke all on function public.jornal_wx_city_search(text, text) from public, anon;
grant execute on function public.jornal_wx_city_search(text, text) to authenticated;

-- Escolhe um dos resultados da busca. Trocar de cidade refaz só o bônus.
create or replace function public.jornal_wx_set_city(p_q text, p_lang text, p_index int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_key text := lower(regexp_replace(btrim(coalesce(p_q, '')), '\s+', ' ', 'g')) || '|'
                || case when p_lang = 'en' then 'en' else 'pt' end;
  v_res jsonb;
  c jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  select results into v_res from jornal_wx_places where q = v_key and status = 200;
  c := v_res -> p_index;
  if c is null or c ->> 'lat' is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  insert into jornal_wx_prefs (user_id) values (v_uid) on conflict do nothing;
  update jornal_wx_prefs
     set city_name = left(c ->> 'name', 120), city_region = left(c ->> 'region', 120),
         country = left(c ->> 'country', 120), cc = left(c ->> 'cc', 2),
         lat = round((c ->> 'lat')::numeric, 2), lon = round((c ->> 'lon')::numeric, 2), updated_at = now()
   where user_id = v_uid;
  update jornal_wx_picks set bonus = null, bonus_climate = null where user_id = v_uid;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.jornal_wx_set_city(text, text, int) from public, anon;
grant execute on function public.jornal_wx_set_city(text, text, int) to authenticated;

-- Muda a primeira seleção. Refaz o sorteio da semana.
create or replace function public.jornal_wx_set_prefs(p_moods text[], p_oracles text[], p_media text[],
  p_use_season boolean, p_use_epoch boolean, p_fest_off text[])
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_all_moods text[] := array(select mood_key from cine_moods);
  v_moods text[]; v_oracles text[]; v_media text[]; v_off text[];
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  v_moods := array(select distinct m from unnest(coalesce(p_moods, '{}')) m where m = any(v_all_moods));
  v_oracles := array(select distinct o from unnest(coalesce(p_oracles, '{}')) o where o in ('bogart', 'fincher', 'cypher'));
  v_media := array(select distinct x from unnest(coalesce(p_media, '{}')) x where x in ('movie', 'tv'));
  v_off := array(select distinct f from unnest(coalesce(p_fest_off, '{}')) f
                  where f in (select key from jornal_wx_tags where kind = 'fest'));
  if cardinality(v_moods) = 0 or cardinality(v_oracles) = 0 or cardinality(v_media) = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty');
  end if;
  insert into jornal_wx_prefs (user_id) values (v_uid) on conflict do nothing;
  update jornal_wx_prefs
     set moods = case when v_moods @> v_all_moods then null else v_moods end,
         oracles = case when cardinality(v_oracles) = 3 then null else v_oracles end,
         media = case when cardinality(v_media) = 2 then null else v_media end,
         use_season = coalesce(p_use_season, true), use_epoch = coalesce(p_use_epoch, true),
         fest_off = v_off, updated_at = now()
   where user_id = v_uid;
  delete from jornal_wx_picks where user_id = v_uid;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.jornal_wx_set_prefs(text[], text[], text[], boolean, boolean, text[]) from public, anon;
grant execute on function public.jornal_wx_set_prefs(text[], text[], text[], boolean, boolean, text[]) to authenticated;

-- A previsão da semana. {status: 'needs_setup' | 'ok' | 'off', ...}
-- weather: 'ok' | 'pending' | 'error'. bonus null + bonus_pending: o app
-- pergunta de novo em instantes.
create or replace function public.get_jornal_forecast()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pr jornal_wx_prefs;
  pk jornal_wx_picks;
  f jornal_wx_forecast;
  v_off int;
  v_today date;
  v_week date;
  v_hemi text;
  v_place text;
  v_tags text[];
  v_climate text;
  v_weather text;
  v_picks jsonb;
  v_bonus jsonb;
  v_ex text[];
  v_moods jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('key', mood_key, 'pt', name_pt, 'en', name_en) order by sort_order), '[]')
    into v_moods from cine_moods;
  if exists (select 1 from bot_accounts where user_id = v_uid) then
    return jsonb_build_object('status', 'off');
  end if;
  select * into pr from jornal_wx_prefs where user_id = v_uid;
  if not found or pr.lat is null then
    return jsonb_build_object('status', 'needs_setup', 'moods', v_moods);
  end if;

  v_off := round(pr.lon / 15)::int;
  v_today := ((now() at time zone 'UTC') + make_interval(hours => v_off))::date;
  v_week := v_today - ((extract(isodow from v_today)::int - 2 + 7) % 7);
  v_hemi := case when pr.lat < 0 then 'S' else 'N' end;
  v_place := pr.lat::text || ',' || pr.lon::text;

  -- o tempo
  insert into jornal_wx_forecast (place, lat, lon) values (v_place, pr.lat, pr.lon) on conflict do nothing;
  perform jornal_wx_weather_collect(v_place);
  perform jornal_wx_weather_request(v_place);
  select * into f from jornal_wx_forecast where place = v_place;
  v_climate := jornal_wx_week_climate(v_place, v_week);
  v_weather := case
    when v_climate is not null then 'ok'
    when f.req_id is not null or f.status is null then 'pending'
    else 'error' end;

  -- os sete da semana
  perform pg_advisory_xact_lock(hashtext('jornal_wx_picks:' || v_uid::text));
  select * into pk from jornal_wx_picks where user_id = v_uid and week_start = v_week;
  if not found then
    v_tags := jornal_wx_week_tags(v_week, v_hemi, pr.cc, pr.use_season, pr.use_epoch, pr.fest_off);
    v_picks := jornal_wx_draw(v_uid, v_uid::text || ':' || v_week::text, pr.moods, pr.oracles, pr.media,
                              v_tags, null, '{}', 7);
    insert into jornal_wx_picks (user_id, week_start, place, tags, picks)
    values (v_uid, v_week, v_place, v_tags, v_picks)
    returning * into pk;
  end if;

  -- o título extra (bônus de clima)
  if pk.bonus_climate is null or (pk.bonus_climate = 'none' and v_climate is not null) then
    if v_climate is not null or v_weather = 'error' then
      v_ex := array(select (p ->> 'id') || ':' || (p ->> 'mt') from jsonb_array_elements(pk.picks) p);
      v_bonus := jornal_wx_draw(v_uid, v_uid::text || ':' || v_week::text || ':bonus:' || v_place,
                                pr.moods, pr.oracles, pr.media, pk.tags, coalesce(v_climate, '-'), v_ex, 1) -> 0;
      update jornal_wx_picks
         set bonus = v_bonus, bonus_climate = coalesce(v_climate, 'none'), place = v_place
       where user_id = v_uid and week_start = v_week
       returning * into pk;
    end if;
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'moods', v_moods,
    'city', jsonb_build_object('name', pr.city_name, 'region', pr.city_region, 'country', pr.country, 'cc', pr.cc),
    'week_start', v_week,
    'today', v_today,
    'weather', v_weather,
    'climate', v_climate,
    'climate_moods', (select to_jsonb(moods) from jornal_wx_tags where key = v_climate),
    'days', (select jsonb_agg(jsonb_build_object(
                'date', v_week + g,
                'climate', f.days -> (v_week + g)::text ->> 'c',
                'tmax', (f.days -> (v_week + g)::text ->> 'tmax')::int,
                'tmin', (f.days -> (v_week + g)::text ->> 'tmin')::int,
                'pick', pk.picks -> g) order by g)
               from generate_series(0, 6) g),
    'bonus', pk.bonus,
    'bonus_climate', nullif(pk.bonus_climate, 'none'),
    'bonus_pending', pk.bonus_climate is null,
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('key', t.key, 'kind', t.kind, 'pt', t.name_pt, 'en', t.name_en)
                                       order by array_position(pk.tags, t.key)), '[]')
               from jornal_wx_tags t where t.key = any(pk.tags)),
    'fests', (select coalesce(jsonb_agg(jsonb_build_object('key', t.key, 'pt', t.name_pt, 'en', t.name_en,
                                                           'from', x.d, 'on', not (t.key = any(pr.fest_off)))
                                        order by x.d, t.ord), '[]')
                from jornal_wx_tags t
                cross join lateral (select min(v_week + g) as d from generate_series(0, 27) g
                                     where jornal_wx_tag_on(t.key, v_week + g, v_hemi, pr.cc)) x
               where t.kind = 'fest' and x.d is not null),
    'prefs', jsonb_build_object(
      'moods', coalesce(to_jsonb(pr.moods), (select jsonb_agg(mood_key order by sort_order) from cine_moods)),
      'oracles', coalesce(to_jsonb(pr.oracles), '["bogart","fincher","cypher"]'::jsonb),
      'media', coalesce(to_jsonb(pr.media), '["movie","tv"]'::jsonb),
      'use_season', pr.use_season, 'use_epoch', pr.use_epoch, 'fest_off', to_jsonb(pr.fest_off))
  );
end;
$function$;
revoke all on function public.get_jornal_forecast() from public, anon;
grant execute on function public.get_jornal_forecast() to authenticated;
