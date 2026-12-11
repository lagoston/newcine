import type { TFunction } from 'i18next';

// Os nomes do que chegou com os níveis novos do estúdio (11/12/2026).
//
// Pedido do Bruno (10/12/2026, 22h35): "75 poker [...] 500 estúdio maior, 600
// pipoqueira dourada [...] 900 tapete persa". Os outros móveis já tinham nome em
// locales (personaWorld.furniture.*); estes quatro moram aqui porque os
// arquivos de texto entram na abertura do site, que está no limite do
// orçamento de tamanho. Este arquivo só baixa com o estúdio aberto ou o guia.
const NEW: Record<string, [string, string]> = {
  table: ['a mesa de pôquer', 'the poker table'],
  bigRoom: ['o estúdio maior', 'the bigger studio'],
  goldPopcorn: ['a pipoqueira dourada', 'the golden popcorn cart'],
  persianRug: ['o tapete persa', 'the Persian rug'],
};

// o móvel que um nível traz, com artigo ("a poltrona")
export function furnitureName(t: TFunction, lang: string | undefined, key: string): string {
  const own = NEW[key];
  return own ? own[lang?.startsWith('pt') ? 0 : 1] : (t(`personaWorld.furniture.${key}`) as string);
}

// as duas páginas da trilha de evoluções do guia
export const TRAIL_PAGES: [string, string][] = [
  ['do ovo ao nível 6', 'from the egg to level 6'],
  ['do nível 7 ao 14', 'from level 7 to 14'],
];
