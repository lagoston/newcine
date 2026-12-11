-- Previsão da Semana: tempestade só quando cobre 1/3 do dia; trovoada de fim
-- de tarde conta como chuva. A migração 20261211180000 já traz esta versão.
-- Desfazer: nada a desfazer além da migração 20261211180000.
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
