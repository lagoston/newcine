# Migrações pendentes

Arquivos prontos que **ainda não foram aplicados** no banco. Ficam fora de
`supabase/migrations/` para a pasta de migrações continuar batendo com o que
está aplicado.

Hoje não há nenhuma.

- 30/11/2026: `20261105145000_mesa_upkeep_fixes.sql` saiu daqui. O Bruno
  aprovou e as três correções foram aplicadas por
  `supabase/migrations/20261130210000_mesa_upkeep_fixes.sql`, que as põe na
  definição que estava no banco (o arquivo antigo trazia a função inteira na
  versão de 05/11 e desfaria a mudança de 18/11, que faz a construção gravar
  só o que muda). Detalhes em `claude/mesa-dos-oraculos.md`.
