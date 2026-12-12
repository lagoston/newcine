-- Jornal: a previsão vira 3 recomendações da semana, dentro da folha (12/12/2026).
--
-- Pedido do Bruno (12/12/2026, 11h44): "No jornal foi criado um modal de
-- previsão com um design precário, e recomendando um filme para cada dia da
-- semana [...] Esse modal deve ser acoplado na estrutura do jornal [...] para
-- receber as recomendações semanais do jornal é preciso selecionar a cidade,
-- depois de selecionada, no próximo jornal virão 3 recomendações para a semana
-- com base no clima, nao uma todo dia, voce vai interpretar a semana".
--
-- get_jornal_week() lê a semana (terça a segunda) da cidade da pessoa e a
-- divide em até 3 momentos, nesta ordem:
--   1. o clima que domina a semana;
--   2. o fim de semana, se o clima dele for outro;
--   3. os outros climas que aparecem, do mais marcante ao menos (tempestade,
--      neve, neblina, chuva, calor, frio, vento, sol, nublado), com os dias;
--   e, faltando momento, a estação, a época e as festas da região.
-- Cada momento ganha um título, sorteado das prateleiras como antes
-- (jornal_wx_draw), sem repetir e sem os títulos já avaliados. O sorteio fica
-- guardado: é o mesmo a semana inteira, e só muda se a pessoa trocar de cidade.
--
-- Nada do módulo de 11/12/2026 é apagado: a cidade, a busca, o tempo e a
-- seleção (jornal_wx_prefs) são os mesmos, e get_jornal_forecast() continua
-- respondendo ao site e ao APK antigos.

create table if not exists public.jornal_wx_week (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  place text not null,
  items jsonb not null,
  made_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.jornal_wx_week enable row level security;
revoke all on public.jornal_wx_week from anon, authenticated;

create or replace function public.get_jornal_week()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  pr jornal_wx_prefs;
  f jornal_wx_forecast;
  wk jornal_wx_week;
  v_off int;
  v_today date;
  v_week date;
  v_hemi text;
  v_place text;
  v_climate text;
  v_weekend text;
  v_weather text;
  v_tags text[];
  v_moments jsonb := '[]'::jsonb;
  v_items jsonb := '[]'::jsonb;
  v_used text[] := '{}';
  v_ex text[] := '{}';
  v_pick jsonb;
  v_days jsonb;
  m jsonb;
  r record;
  i int := 0;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from bot_accounts where user_id = v_uid) then
    return jsonb_build_object('status', 'off');
  end if;
  select * into pr from jornal_wx_prefs where user_id = v_uid;
  if not found or pr.lat is null then
    return jsonb_build_object('status', 'needs_city');
  end if;

  -- a semana do jornal, de terça a segunda, na hora da cidade
  v_off := round(pr.lon / 15)::int;
  v_today := ((now() at time zone 'UTC') + make_interval(hours => v_off))::date;
  v_week := v_today - ((extract(isodow from v_today)::int - 2 + 7) % 7);
  v_hemi := case when pr.lat < 0 then 'S' else 'N' end;
  v_place := pr.lat::text || ',' || pr.lon::text;

  insert into jornal_wx_forecast (place, lat, lon) values (v_place, pr.lat, pr.lon) on conflict do nothing;
  perform jornal_wx_weather_collect(v_place);
  perform jornal_wx_weather_request(v_place);
  select * into f from jornal_wx_forecast where place = v_place;
  v_climate := jornal_wx_week_climate(v_place, v_week);
  v_weather := case
    when v_climate is not null then 'ok'
    when f.req_id is not null or f.status is null then 'pending'
    else 'error' end;

  select jsonb_agg(jsonb_build_object(
           'date', v_week + g,
           'climate', f.days -> (v_week + g)::text ->> 'c',
           'tmax', (f.days -> (v_week + g)::text ->> 'tmax')::int,
           'tmin', (f.days -> (v_week + g)::text ->> 'tmin')::int) order by g)
    into v_days from generate_series(0, 6) g;

  if v_weather <> 'pending' then
    perform pg_advisory_xact_lock(hashtext('jornal_wx_week:' || v_uid::text));
    select * into wk from jornal_wx_week where user_id = v_uid and week_start = v_week and place = v_place;
    if found then
      v_items := wk.items;
    else
      v_tags := jornal_wx_week_tags(v_week, v_hemi, pr.cc, pr.use_season, pr.use_epoch, pr.fest_off);

      -- 1. o clima da semana
      if v_climate is not null then
        v_moments := v_moments || jsonb_build_object('kind', 'week', 'climate', v_climate);
        v_used := v_used || v_climate;
      end if;
      -- 2. o fim de semana (sábado e domingo são os dias 4 e 5 da semana que começa na terça)
      select d.value ->> 'c' into v_weekend
        from jsonb_each(f.days) d join jornal_wx_tags t on t.key = d.value ->> 'c'
       where d.key::date in (v_week + 4, v_week + 5)
       order by t.ord limit 1;
      if v_weekend is not null and not (v_weekend = any (v_used)) then
        v_moments := v_moments || jsonb_build_object('kind', 'weekend', 'climate', v_weekend);
        v_used := v_used || v_weekend;
      end if;
      -- 3. os outros climas da semana, do mais marcante ao menos
      for r in
        select d.value ->> 'c' as c, jsonb_agg(d.key order by d.key) as ds
          from jsonb_each(f.days) d join jornal_wx_tags t on t.key = d.value ->> 'c'
         where d.key::date between v_week and v_week + 6
         group by d.value ->> 'c', t.ord
         order by t.ord
      loop
        exit when jsonb_array_length(v_moments) >= 3;
        if not (r.c = any (v_used)) then
          v_moments := v_moments || jsonb_build_object('kind', 'days', 'climate', r.c, 'days', r.ds);
          v_used := v_used || r.c;
        end if;
      end loop;
      -- faltando momento: as festas, a época e a estação da região
      for r in
        select t.key from jornal_wx_tags t
         where t.key = any (coalesce(v_tags, '{}'))
         order by case t.kind when 'fest' then 1 when 'epoch' then 2 else 3 end, t.ord
      loop
        exit when jsonb_array_length(v_moments) >= 3;
        v_moments := v_moments || jsonb_build_object('kind', 'tag', 'tag', r.key);
      end loop;
      while jsonb_array_length(v_moments) < 3 loop
        v_moments := v_moments || jsonb_build_object('kind', 'free');
      end loop;

      -- um título para cada momento
      for m in select * from jsonb_array_elements(v_moments) loop
        i := i + 1;
        v_pick := jornal_wx_draw(
          v_uid, v_uid::text || ':' || v_week::text || ':tres:' || i || ':' || v_place,
          pr.moods, pr.oracles, pr.media,
          case when m ->> 'kind' = 'tag' then array[m ->> 'tag'] else v_tags end,
          m ->> 'climate', v_ex, 1) -> 0;
        if v_pick is not null then
          v_ex := v_ex || ((v_pick ->> 'id') || ':' || (v_pick ->> 'mt'));
        end if;
        v_items := v_items || (m || jsonb_build_object(
          'pick', v_pick,
          'tag', (select jsonb_build_object('key', t.key, 'kind', t.kind, 'pt', t.name_pt, 'en', t.name_en)
                    from jornal_wx_tags t where t.key = m ->> 'tag')));
      end loop;

      -- só guarda com o tempo lido: sem ele, a próxima visita tenta de novo
      if v_climate is not null then
        insert into jornal_wx_week (user_id, week_start, place, items)
        values (v_uid, v_week, v_place, v_items)
        on conflict (user_id, week_start) do update set place = excluded.place, items = excluded.items, made_at = now();
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'city', jsonb_build_object('name', pr.city_name, 'region', pr.city_region, 'country', pr.country, 'cc', pr.cc),
    'week_start', v_week,
    'today', v_today,
    'weather', v_weather,
    'climate', v_climate,
    'days', v_days,
    'items', case when v_weather = 'pending' then null else v_items end
  );
end;
$function$;
revoke all on function public.get_jornal_week() from public, anon;
grant execute on function public.get_jornal_week() to authenticated;

-- O convite do Jackpot conta só os amigos do próprio convite de fichas (os que
-- entraram pelo convite de um robô não aparecem no cartão do Jackpot).
do $patch$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.get_my_invite()'::regprocedure);
  v_new := replace(v_def,
    $a$'joined', (select count(*) from invite_redemptions where inviter_id = v_uid),$a$,
    $b$'joined', (select count(*) from invite_redemptions where inviter_id = v_uid and prize is null),$b$);
  assert v_new <> v_def, 'get_my_invite: trecho joined não encontrado';
  execute v_new;
end
$patch$;
