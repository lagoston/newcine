-- 11/12/2026 — Kits do Jackpot (contrato lendário da Cobra) também só se vestem com Premium.
--
-- Pedido do Bruno (11/12/2026, 11h04): "Sim, só Premium", em resposta a
-- "Os kits do contrato lendário do Jackpot também ficam só para Premium?".
--
-- Mesmo modelo de 20261211020000_premium_kits_e_enfeites: quem é free continua
-- assinando o contrato e ganhando o kit (a posse fica em user_cosmetic_unlocks),
-- mas só veste a moldura e o banner com Premium. is_cosmetic_unlocked já lê
-- owned_needs_premium; equip_cobra_kit passa a responder 'premium'.
--
-- No dia do pedido, nenhum usuário free tinha ou usava kit do Jackpot.
--
-- Para voltar atrás (só os kits do Jackpot):
--   update cosmetic_requirements set owned_needs_premium = false
--    where required_tag = 'cobra-kit' and cosmetic_id not in ('aquarium', 'swamp');

update public.cosmetic_requirements
   set owned_needs_premium = true
 where required_tag = 'cobra-kit';

create or replace function public.equip_cobra_kit(p_kit text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_kit public.cobra_kits%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select * into v_kit from cobra_kits where id = p_kit and is_active;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  -- 11/12/2026: kit da Cobra só se veste com Premium
  if not popcorn_is_premium(v_uid) and exists (
       select 1 from cosmetic_requirements r
        where r.owned_needs_premium
          and ((r.category = 'frame' and r.cosmetic_id = v_kit.frame_id)
            or (r.category = 'banner' and r.cosmetic_id = v_kit.banner_id))) then
    return jsonb_build_object('ok', false, 'error', 'premium');
  end if;
  if not is_cosmetic_unlocked(v_uid, 'frame', v_kit.frame_id) or not is_cosmetic_unlocked(v_uid, 'banner', v_kit.banner_id) then
    return jsonb_build_object('ok', false, 'error', 'not_owned');
  end if;
  update profiles set avatar_frame = v_kit.frame_id, banner = v_kit.banner_id, updated_at = now() where id = v_uid;
  return jsonb_build_object('ok', true, 'frame_id', v_kit.frame_id, 'banner_id', v_kit.banner_id);
end;
$function$;
