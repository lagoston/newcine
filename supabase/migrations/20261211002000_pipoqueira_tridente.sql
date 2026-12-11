-- A Pipoqueira, parte 3 (11/12/2026): o enfeite "baú" vira o tridente dourado.
--
-- O banner do aquário já tem um baú na areia (o de sempre, que abre e solta
-- bolhas, e o Bruno pediu "Mantenha o design atual do banner aquário"): um
-- segundo baú, comprado, não apareceria. No lugar dele a banca da Cobra vende
-- um tridente dourado. A parte 1 tinha semeado a vaga como 'decor-chest';
-- ninguém comprou nada ainda (a tela só vai ao ar depois desta migração).
update public.popcorn_shop set id = 'decor-trident' where id = 'decor-chest';
