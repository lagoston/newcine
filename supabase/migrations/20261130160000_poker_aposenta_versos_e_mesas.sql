-- 30/11/2026 — Pôster Poker: os versos de baralho e as mesas avulsos saem de cena.
--
-- Pedido do Bruno: "Vamos remover do perfil do usuário em customizações o versos
-- de cartas e mesas de poker [...] Esses versos de cartas e mesa de poker, exclua
-- os atuais, vou pensar em algo mais pra frente referente a eles."
--
-- Os quatro itens (Baralho Noir, Feltro Meia-Noite, Baralho e Mesa Breaking Bad)
-- deixam de existir para o jogo: saem do catálogo (is_active) e da caixa da
-- Cobra (cobra_pool). A caixa da Cobra passa a ter só os itens do estúdio (o
-- rifle de parede e o toca-discos). Quem muda a mesa e o verso do baralho agora
-- é o conjunto de cartas dos oráculos (profiles.card_style), escolhido na
-- Coleção do pôquer.
--
-- Nada é apagado: as linhas ficam (o aplicativo antigo ainda conhece os ids), só
-- desligadas. Conferido antes, em 30/11: ninguém tinha nenhum dos quatro
-- (poker_owned_items) e nenhum estava em uso (poker_loadouts). O baralho e o
-- feltro padrão (deck-classico, table-feltro-verde) continuam ativos: são o que
-- poker_loadout_json devolve para todo mundo.
--
-- Para desfazer: is_active = true nos quatro e cobra_pool = true nos dois
-- Breaking Bad.

update public.poker_items
   set is_active = false,
       cobra_pool = false
 where id in ('deck-noir', 'deck-breaking-bad', 'table-meia-noite', 'table-breaking-bad');
