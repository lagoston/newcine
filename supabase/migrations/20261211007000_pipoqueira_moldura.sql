-- A Pipoqueira, parte 8 (11/12/2026): os peixes de verdade na moldura.
--
-- Pedido do Bruno (10/12/2026, 23h46): "Na moldura do aquário faça com que os
-- peixes do aquário passem por ele, e não somente o Nemo como está".
--
-- A moldura de vidro (kitFrames/LiveKitFrame.tsx) passa a pedir o aquário do
-- dono a get_aquarium, como o banner. Até aqui get_aquarium só respondia a
-- quem veste o banner do aquário; agora responde também a quem veste só a
-- moldura. Nada mais muda (recolher peixe continua só pelo banner).

create or replace function public.popcorn_frame_on(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce((select p.avatar_frame = 'aquarium' and is_cosmetic_unlocked(p.id, 'frame', 'aquarium')
                     from profiles p where p.id = p_owner), false);
$function$;
revoke all on function public.popcorn_frame_on(uuid) from public, anon, authenticated;

-- A função é a da parte 7; o remendo parte da versão que está no banco e
-- troca só a pergunta da porta.
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_aquarium(uuid)'::regprocedure);
  v_old constant text := 'not (p_owner = v_uid or kit_aquarium_on(p_owner))';
  v_new constant text := 'not (p_owner = v_uid or kit_aquarium_on(p_owner) or popcorn_frame_on(p_owner))';
begin
  if position('popcorn_frame_on' in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'get_aquarium mudou: a pergunta da porta não está lá';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;
