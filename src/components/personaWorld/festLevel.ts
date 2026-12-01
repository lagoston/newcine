import type { PersonaWorld } from '../../lib/personaWorld';

// O nível do objeto de uma festa no estúdio (01/12/2026).
//
// Pedido do Bruno (01/12/2026, 11h14): "verifique também se a evolução dos
// itens Arvore de Natal e Portal do Terror estão confirmadas com 3 níveis em
// que cada ano que são ganhos novamente o item fica mais legal".
//
// A regra (claude/festa-sazonal.md): o algarismo da tag mais alta que a pessoa
// tem daquele objeto, igual à tag. O banco cria uma tag por edição da festa
// (ensure_seasonal_edition_tags): 'spark-of-grace' é a I (2026),
// 'spark-of-grace-2' a II ("Spark of Grace II", 2027), 'spark-of-grace-3' a III
// (2028). Nada desce: quem tem a II e a I mostra a II. Quem chega só em 2027
// ganha direto a do ano. Há desenho até o III; uma 4ª edição continua no III
// até ganhar desenho.
//
// Fica num arquivo só dele (sem nada do estúdio) porque o desenho da árvore e
// o do portal, que o estúdio importa, também leem o nível.

export type FestLevel = 1 | 2 | 3;
export const FEST_LEVELS = 3;

// 0 = a pessoa não tem nenhuma tag daquele objeto
export function festLevel(world: Pick<PersonaWorld, 'tags'>, base: string): FestLevel | 0 {
  let best = 0;
  world.tags.forEach((tag) => {
    if (tag.id === base) best = Math.max(best, 1);
    else if (tag.id.startsWith(`${base}-`)) {
      const n = Number(tag.id.slice(base.length + 1));
      if (Number.isInteger(n) && n > 0) best = Math.max(best, n);
    }
  });
  return Math.min(FEST_LEVELS, best) as FestLevel | 0;
}

// o nível de uma edição de festa (event.level), dentro do que há desenhado
export const clampFestLevel = (level: number | null | undefined): FestLevel => Math.max(1, Math.min(FEST_LEVELS, Math.round(level || 1))) as FestLevel;

export const TREE_TAG = 'spark-of-grace';
export const TERROR_TAG = 'deadly-sleeping';
