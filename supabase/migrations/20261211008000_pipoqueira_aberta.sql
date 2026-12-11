-- A Pipoqueira, parte 9 (11/12/2026): o jogo aberto para todos.
--
-- Pedido do Bruno (10/12/2026, 23h46): "Já podemos liberar para todos os
-- usuários em seguida" (depois dos ajustes da comida, do limo e da moldura,
-- que foram ao ar no commit 9d5795c).
--
-- Joga quem tem a pipoqueira no estúdio: 100 títulos avaliados (a regra de
-- popcorn_allowed desde a parte 6). A Conta Diretor continua jogando sempre.
-- Para fechar de novo: update public.popcorn_settings set is_open = false where id;

update public.popcorn_settings set is_open = true, updated_at = now() where id;
