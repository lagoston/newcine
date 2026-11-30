/**
 * Os conjuntos de cartas dos oráculos no Pôster Poker (30/11/2026).
 *
 * Pedido do Bruno: "As cartas dos oráculos 'trailblazer' e 'blood Mary' que devem
 * alterar os personagens em jogo do poker, devem vir para o poker também, saindo
 * do customize no profile - e essas sim serão as verdadeiras que alteram a mesa e
 * o baralho. [...] O que esses dois sets extras de cartas que temos devem fazer -
 * alterar a mesa, o verso das cartas, os próprios oráculos como já faziam, e os
 * próprios diálogos dos oráculos na mesa devem refletir as cartas; blood Mary por
 * exemplo deve ter diálogos macabros, sangue na mesa, etc."
 *
 * Um conjunto é uma escolha só, guardada onde sempre esteve (profiles.card_style):
 *   classic → 'default'   as cartas de sempre, feltro verde, baralho azul
 *   summer  → 'yugioh'    Verão (o nome antigo do valor ficou; ver lib/oracleTheme.ts)
 *   horror  → 'horror'    Bloody Mary
 * A regra de quem pode usar não mudou (cosmetic_requirements, no banco): Verão e
 * Bloody Mary pedem Premium e a tag (🤿 Trailblazer, 🩸 Bloody Mary). O que mudou
 * foi o lugar da escolha (a Coleção do pôquer) e o que ela muda na mesa.
 */
import type { OracleCardStyle } from '../../oracleTheme.ts';

export type CardSetId = 'classic' | 'summer' | 'horror';

export interface CardSet {
  id: CardSetId;
  /** o valor guardado em profiles.card_style */
  style: OracleCardStyle;
  /** a tag de progressão que libera (nome, como em lib/tags.ts) */
  tag: string | null;
  premium: boolean;
}

export const CARD_SETS: CardSet[] = [
  { id: 'classic', style: 'default', tag: null, premium: false },
  { id: 'summer', style: 'yugioh', tag: 'Trailblazer', premium: true },
  { id: 'horror', style: 'horror', tag: 'Bloody Mary', premium: true },
];

/** O conjunto de um valor de card_style (qualquer coisa desconhecida é o clássico). */
export function cardSetOf(style: string | null | undefined): CardSetId {
  return style === 'yugioh' ? 'summer' : style === 'horror' ? 'horror' : 'classic';
}

export const cardSetById = (id: CardSetId): CardSet => CARD_SETS.find((set) => set.id === id) ?? CARD_SETS[0];

/** O conjunto que tempera as falas (`set=` nas fontes): o clássico não tempera nada. */
export type LineSet = 'summer' | 'horror';
export function lineSetOf(style: string | null | undefined): LineSet | undefined {
  const set = cardSetOf(style);
  return set === 'classic' ? undefined : set;
}
