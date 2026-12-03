-- Liga os kits Aquário e Pântano Encantado (03/12/2026).
--
-- Entraram desligados na 20261203060000_kits_aquario_e_pantano.sql, para
-- ninguém ganhar um kit que a tela ainda não desenhava. O site com as cenas e
-- as molduras já está no ar: a partir daqui o contrato lendário da Cobra pode
-- entregá-los (50% de chance de kit enquanto faltar algum).
update public.cobra_kits
   set is_active = true
 where id in ('aquarium', 'enchanted-swamp');
