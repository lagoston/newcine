-- A Pipoqueira, parte 4 (11/12/2026): o banner de quem não tem o aquário.
--
-- get_aquarium (parte 1) devolvia "vidro imundo" para quem nunca jogou (sem
-- ficha em popcorn_players a sujeira caía em 2). Quem veste o banner sem ter o
-- aquário (hoje, só a Conta Diretor, que tem tudo liberado) veria o vidro
-- coberto de limo e sem peixe nenhum. Agora a resposta diz se o dono TEM o
-- aquário ("tank"): sem ele não há limo, e a tela mostra o casal de mostruário
-- de sempre. O resto da função é igual.
create or replace function public.get_aquarium(p_owner uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_tank boolean;
begin
  if p_owner is null or not (p_owner = v_uid or kit_aquarium_on(p_owner)) then
    return jsonb_build_object('ok', false, 'error', 'off');
  end if;
  v_tank := exists (select 1 from popcorn_owned o where o.user_id = p_owner and o.item_id = 'tank');
  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'tank', v_tank,
    'can_collect', v_uid is not null and not popcorn_is_bot(v_uid),
    'fish', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'sp', f.species, 'hp', popcorn_fish_hp(f.fed_at), 'dead', popcorn_fish_hp(f.fed_at) = 0)
                       order by f.caught_at, f.id)
        from popcorn_fish f
       where f.user_id = p_owner and f.gone_at is null), '[]'::jsonb),
    'decor', coalesce((
      select jsonb_agg(o.item_id order by o.bought_at, o.item_id)
        from popcorn_owned o join popcorn_shop i on i.id = o.item_id
       where o.user_id = p_owner and i.kind = 'decor'), '[]'::jsonb),
    'dirty', case when not v_tank then 0 else coalesce((
      select case when pl.cleaned_at is null or now() - pl.cleaned_at > interval '72 hours' then 2
                  when now() - pl.cleaned_at > interval '24 hours' then 1 else 0 end
        from popcorn_players pl where pl.user_id = p_owner), 2) end
  );
end;
$function$;
