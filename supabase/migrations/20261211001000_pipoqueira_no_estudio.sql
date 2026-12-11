-- A Pipoqueira, parte 2 (11/12/2026): o estúdio fica sabendo do aquário e os
-- dois kits saem do Jackpot.
--
-- Pedido do Bruno (10/12/2026): "Vamos transferir o aquário e o pântano dos
-- itens do jackpot, e fazer os itens desse novo, afinal temos um 'jogo' novo."
-- e "O aquário item e banner devem refletir a realidade do aquário do usuário".
--
-- Vem separado da parte 1 porque estas duas coisas valem na hora para quem já
-- está com o site aberto (a parte 1 só cria o que ainda ninguém chama).

-- ---------------------------------------------------------------------------
-- 9. O estúdio fica sabendo (get_persona_world ganha a chave "pop")
-- ---------------------------------------------------------------------------
-- A função é grande e outras sessões mexem nela: em vez de copiá-la aqui, o
-- remendo parte da versão que ESTÁ no banco e só acrescenta a chave, antes de
-- 'pets'. Quem não conhece a chave (o aplicativo antigo) não a lê.
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_persona_world(uuid)'::regprocedure);
  v_anchor constant text := '''pets'', jsonb_build_object(';
begin
  if position('popcorn_world_json' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'get_persona_world mudou: a âncora de pets não aparece uma vez só';
  end if;
  execute replace(v_def, v_anchor, '''pop'', public.popcorn_world_json(p_user_id),' || E'\n    ' || v_anchor);
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 10. O Aquário e o Pântano Encantado saem do Jackpot
-- ---------------------------------------------------------------------------
-- Com is_active = false eles somem do sorteio da Especial, do contrato
-- lendário e do cofre da Cobra de uma vez (todas as funções do Jackpot já
-- filtram por is_active). Ninguém os tinha ganho (cobra_kit_drops vazio para
-- os dois), então ninguém perde nada.
update public.cobra_kits set is_active = false where id in ('aquarium', 'enchanted-swamp');
