import type { Rarity } from '../../lib/popcorn';

// Quem mora no lago e o que a Cobra vende para enfeitar o aquário (11/12/2026).
//
// Pedido do Bruno (10/12/2026): peixes "tudo conectado com filmes" e enfeites
// "como o pérola negra naufragado". Cada um é a espécie (ou o objeto) de
// verdade, e o filme vem como um convite: tocar no nome do filme abre o menu
// do título no catálogo. Nenhum é personagem.

export interface Film {
  id: number;
  pt: string;
  en: string;
}
export interface SpeciesInfo {
  rarity: Rarity;
  pt: string;
  en: string;
  film: Film;
}

export const SPECIES: Record<string, SpeciesInfo> = {
  clown: { rarity: 'common', pt: 'Peixe-palhaço', en: 'Clownfish', film: { id: 12, pt: 'Procurando Nemo', en: 'Finding Nemo' } },
  gold: { rarity: 'common', pt: 'Peixinho-dourado', en: 'Goldfish', film: { id: 12429, pt: 'Ponyo', en: 'Ponyo' } },
  flounder: { rarity: 'common', pt: 'Linguado', en: 'Flounder', film: { id: 10144, pt: 'A Pequena Sereia', en: 'The Little Mermaid' } },
  flying: { rarity: 'common', pt: 'Peixe-voador', en: 'Flying fish', film: { id: 87827, pt: 'As Aventuras de Pi', en: 'Life of Pi' } },
  tang: { rarity: 'rare', pt: 'Cirurgião-azul', en: 'Blue tang', film: { id: 127380, pt: 'Procurando Dory', en: 'Finding Dory' } },
  betta: { rarity: 'rare', pt: 'Peixe-de-briga', en: 'Fighting fish', film: { id: 232, pt: 'O Selvagem da Motocicleta', en: 'Rumble Fish' } },
  angel: { rarity: 'rare', pt: 'Acará-bandeira', en: 'Angelfish', film: { id: 623, pt: 'Um Peixe Chamado Wanda', en: 'A Fish Called Wanda' } },
  piranha: { rarity: 'rare', pt: 'Piranha', en: 'Piranha', film: { id: 24831, pt: 'Piranha', en: 'Piranha' } },
  catfish: { rarity: 'rare', pt: 'Bagre gigante', en: 'Giant catfish', film: { id: 587, pt: 'Peixe Grande', en: 'Big Fish' } },
  wrasse: { rarity: 'epic', pt: 'Bodião-limpador', en: 'Cleaner wrasse', film: { id: 10555, pt: 'O Espanta Tubarões', en: 'Shark Tale' } },
  marlin: { rarity: 'epic', pt: 'Marlim-azul', en: 'Blue marlin', film: { id: 11331, pt: 'O Velho e o Mar', en: 'The Old Man and the Sea' } },
  angler: { rarity: 'epic', pt: 'Peixe-pescador', en: 'Anglerfish', film: { id: 2756, pt: 'O Segredo do Abismo', en: 'The Abyss' } },
  shark: { rarity: 'epic', pt: 'Tubarão de bolso', en: 'Pocket shark', film: { id: 578, pt: 'Tubarão', en: 'Jaws' } },
  orca: { rarity: 'legendary', pt: 'Orca nanica', en: 'Pygmy orca', film: { id: 1634, pt: 'Free Willy', en: 'Free Willy' } },
  whale: { rarity: 'legendary', pt: 'Cachalote nanico', en: 'Pygmy sperm whale', film: { id: 10895, pt: 'Pinóquio', en: 'Pinocchio' } },
};

export const DECOR: Record<string, { pt: string; en: string; film?: Film }> = {
  'decor-anchor': { pt: 'Âncora', en: 'Anchor', film: { id: 597, pt: 'Titanic', en: 'Titanic' } },
  'decor-clam': { pt: 'Concha da pérola', en: 'Pearl clam' },
  'decor-trident': { pt: 'Tridente dourado', en: 'Golden trident', film: { id: 297802, pt: 'Aquaman', en: 'Aquaman' } },
  'decor-helmet': { pt: 'Escafandro', en: 'Diving helmet', film: { id: 173, pt: '20.000 Léguas Submarinas', en: '20,000 Leagues Under the Sea' } },
  'decor-columns': { pt: 'Colunas de Atlântida', en: 'Columns of Atlantis', film: { id: 10865, pt: 'Atlantis: O Reino Perdido', en: 'Atlantis: The Lost Empire' } },
  'decor-galleon': { pt: 'Galeão de velas negras', en: 'Black-sailed galleon', film: { id: 22, pt: 'Piratas do Caribe', en: 'Pirates of the Caribbean' } },
};

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];

// 11/12/2026 (Bruno: "Baleias afastam o tubarão"): com uma delas viva no
// aquário, o tubarão não caça (popcorn_species.guard no banco)
export const GUARDS = ['orca', 'whale'];

// As nove regiões do lago, na ordem do tabuleiro (a mesma do banco).
export const ZONES = ['reeds', 'spring', 'rocks', 'shallow', 'open', 'pier', 'cove', 'deep', 'island'] as const;
export type Zone = (typeof ZONES)[number];
