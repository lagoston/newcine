import type { Rarity } from '../../lib/popcorn';
import type { CharId, EnemyId, Gift, ItemId, Klass, RegionId, TrapId } from '../../lib/trilha';

// O catálogo da Trilha do Brejo no aplicativo (12/12/2026): os nomes, o filme
// que cada figura lembra e o que cada uma faz. As regras de verdade (força,
// sorteio, efeito) são do banco (popcorn_swamp_catalog); isto aqui é o rótulo.
//
// As figuras são ORIGINAIS: um burro de carga, um vaga-lume, um ogro eremita...
// Nenhuma é o personagem de um filme. Cada uma só aponta para um filme com
// pântano do catálogo (como os peixes do aquário apontam para os seus), e
// tocar no nome do filme abre o título.

export interface Film {
  id: number; // o id do TMDB
  pt: string;
  en: string;
}
const SHREK: Film = { id: 808, pt: 'Shrek', en: 'Shrek' };
const FROG: Film = { id: 10198, pt: 'A Princesa e o Sapo', en: 'The Princess and the Frog' };
const TOWERS: Film = { id: 121, pt: 'O Senhor dos Anéis: As Duas Torres', en: 'The Lord of the Rings: The Two Towers' };
const LABYRINTH: Film = { id: 13597, pt: 'Labirinto: A Magia do Tempo', en: 'Labyrinth' };
const EMPIRE: Film = { id: 1891, pt: 'O Império Contra-Ataca', en: 'The Empire Strikes Back' };
const BRIDE: Film = { id: 2493, pt: 'A Princesa Prometida', en: 'The Princess Bride' };
const RESCUERS: Film = { id: 11319, pt: 'Bernardo e Bianca', en: 'The Rescuers' };
const CRAWL: Film = { id: 511987, pt: 'Predadores Assassinos', en: 'Crawl' };
const STORY: Film = { id: 34584, pt: 'A História sem Fim', en: 'The NeverEnding Story' };

interface Entry {
  pt: string;
  en: string;
  // o que faz, numa linha
  doPt: string;
  doEn: string;
  film: Film | null;
}

export const CHARS: Record<CharId, Entry & { rarity: Rarity; klass: Klass | 'all'; power: number }> = {
  donkey: { pt: 'Burro de Carga', en: 'Pack Donkey', rarity: 'common', klass: 'scout', power: 1, doPt: '+1 casa por dado no caminho seco', doEn: '+1 space per die on the dry path', film: SHREK },
  firefly: { pt: 'Vaga-lume', en: 'Firefly', rarity: 'common', klass: 'healer', power: 1, doPt: 'a neblina não esconde as casas', doEn: 'fog does not hide the spaces', film: FROG },
  porter: { pt: 'Carregador Leal', en: 'Loyal Porter', rarity: 'common', klass: 'warrior', power: 1, doPt: 'carrega 1 item a mais', doEn: 'carries 1 extra item', film: TOWERS },
  goblin: { pt: 'Duende Resmungão', en: 'Grumpy Goblin', rarity: 'common', klass: 'scout', power: 1, doPt: 'não cai no Poço do Fedor', doEn: 'never falls in the Stench Pit', film: LABYRINTH },
  gator: { pt: 'Jacaré Manso', en: 'Gentle Gator', rarity: 'rare', klass: 'warrior', power: 2, doPt: '+1 em batalha no caminho alagado', doEn: '+1 in battle on the flooded path', film: FROG },
  moonblade: { pt: 'Guerreira da Lua', en: 'Moon Warrior', rarity: 'rare', klass: 'warrior', power: 2, doPt: '+2 em batalha de noite na sua cidade', doEn: '+2 in battle at night in your city', film: SHREK },
  ogre: { pt: 'Ogro Eremita', en: 'Hermit Ogre', rarity: 'epic', klass: 'warrior', power: 3, doPt: 'a lama não atrasa o grupo', doEn: 'mud does not slow the party', film: SHREK },
  turtle: { pt: 'Tartaruga Sábia', en: 'Wise Turtle', rarity: 'legendary', klass: 'all', power: 4, doPt: 'uma vez por dia, escolhe o número do dado', doEn: 'once a day, picks the number on the die', film: EMPIRE },
};
export const CHAR_ORDER: CharId[] = ['donkey', 'firefly', 'porter', 'goblin', 'gator', 'moonblade', 'ogre', 'turtle'];

export const ENEMIES: Record<EnemyId, Entry> = {
  rats: { pt: 'Ratos Gigantes', en: 'Giant Rats', doPt: 'na Margem', doEn: 'on the Shore', film: BRIDE },
  thief: { pt: 'Salamandra Ladra', en: 'Thieving Salamander', doPt: 'no Caminho das Luzes', doEn: 'on the Path of Lights', film: TOWERS },
  twins: { pt: 'Crocodilos Gêmeos', en: 'Twin Crocodiles', doPt: 'no caminho alagado', doEn: 'on the flooded path', film: RESCUERS },
  shadows: { pt: 'Sombras do Brejo', en: 'Marsh Shadows', doPt: 'na Ilha da Névoa', doEn: 'on the Isle of Mist', film: FROG },
  flood: { pt: 'Jacaré da Enchente', en: 'Flood Gator', doPt: 'no caminho alagado, só com chuva na sua cidade', doEn: 'on the flooded path, only when it rains in your city', film: CRAWL },
  boss: { pt: 'O Rei do Lodo', en: 'The Mire King', doPt: 'o chefe, na casa 30', doEn: 'the boss, on space 30', film: null },
};

export const TRAPS: Record<TrapId, Entry> = {
  mud: { pt: 'Lama', en: 'Mud', doPt: 'recua 2 casas', doEn: 'back 2 spaces', film: null },
  stench: { pt: 'Poço do Fedor', en: 'Stench Pit', doPt: 'recua 3 casas', doEn: 'back 3 spaces', film: LABYRINTH },
  sorrow: { pt: 'Charco da Tristeza', en: 'Mire of Sorrow', doPt: 'perde 1 dado guardado', doEn: 'lose 1 stored die', film: STORY },
  lights: { pt: 'Luzes do Charco', en: 'Marsh Lights', doPt: 'o próximo dado vale no máximo 3', doEn: 'the next die counts 3 at most', film: TOWERS },
  fire: { pt: 'Fogo do Brejo', en: 'Swamp Fire', doPt: 'recua 2 casas', doEn: 'back 2 spaces', film: BRIDE },
};

export const ITEMS: Record<ItemId, Entry & { rarity: Rarity }> = {
  lantern: { pt: 'Lanterna', en: 'Lantern', rarity: 'common', doPt: 'a neblina não esconde as casas e as Luzes não pegam o grupo', doEn: 'fog hides nothing and the Lights cannot catch the party', film: null },
  boots: { pt: 'Botas de lama', en: 'Mud boots', rarity: 'common', doPt: 'a lama não atrasa', doEn: 'mud does not slow you', film: null },
  oar: { pt: 'Remo', en: 'Oar', rarity: 'common', doPt: 'no atalho de chuva, pula 1 casa a mais', doEn: 'on the rain shortcut, skip 1 more space', film: RESCUERS },
  sword: { pt: 'Florete', en: 'Rapier', rarity: 'rare', doPt: '+1 em batalha', doEn: '+1 in battle', film: BRIDE },
  rope: { pt: 'Corda de prata', en: 'Silver rope', rarity: 'rare', doPt: 'tira o grupo de 1 armadilha por expedição', doEn: 'pulls the party out of 1 trap per expedition', film: TOWERS },
  powder: { pt: 'Pó encantado', en: 'Enchanted powder', rarity: 'epic', doPt: '+2 em batalha', doEn: '+2 in battle', film: FROG },
  staff: { pt: 'Cajado de luz', en: 'Staff of light', rarity: 'epic', doPt: '+3 em batalha', doEn: '+3 in battle', film: EMPIRE },
  amulet: { pt: 'Amuleto do Brejo', en: 'Marsh Amulet', rarity: 'legendary', doPt: 'nenhuma armadilha pega o grupo', doEn: 'no trap catches the party', film: STORY },
};
export const ITEM_ORDER: ItemId[] = ['lantern', 'boots', 'oar', 'sword', 'rope', 'powder', 'staff', 'amulet'];

export const KLASSES: Record<Klass, Entry> = {
  warrior: { pt: 'Guerreiro', en: 'Warrior', doPt: '+2 em toda batalha', doEn: '+2 in every battle', film: null },
  scout: { pt: 'Batedor', en: 'Scout', doPt: 'uma vez por dia, anda 1 ou 2 casas em vez de jogar o dado', doEn: 'once a day, walk 1 or 2 spaces instead of rolling', film: null },
  healer: { pt: 'Curandeiro', en: 'Healer', doPt: 'armadilhas fazem recuar só a metade, e perder uma batalha recua 1 casa em vez de 3', doEn: 'traps push back only half, and a lost battle costs 1 space instead of 3', film: null },
};
// a 1ª letra da Persona dá a classe
export const KLASS_OF: Record<Gift, Klass> = { Z: 'warrior', X: 'warrior', L: 'warrior', M: 'scout', A: 'scout', P: 'scout', C: 'healer', F: 'healer', R: 'healer' };

// a 2ª letra dá o dom
export const GIFTS: Record<Gift, Entry> = {
  M: { pt: 'Prever', en: 'Foresee', doPt: 'o dado de batalha nunca sai menor que 2', doEn: 'the battle die never rolls under 2', film: null },
  X: { pt: 'Sem medo', en: 'Fearless', doPt: '+2 contra as Sombras e no Bayou das Sombras', doEn: '+2 against the Shadows and in the Shadow Bayou', film: null },
  P: { pt: 'Olhos na névoa', en: 'Eyes in the mist', doPt: 'a neblina não esconde as casas', doEn: 'fog does not hide the spaces', film: null },
  A: { pt: 'Pé na estrada', en: 'On the road', doPt: '+1 casa no primeiro dado do dia', doEn: '+1 space on the first die of the day', film: null },
  C: { pt: 'Levantar', en: 'Get back up', doPt: 'depois de perder uma batalha, o próximo dado vale +2', doEn: 'after losing a battle, the next die counts +2', film: null },
  Z: { pt: 'Ímpeto', en: 'Momentum', doPt: '+1 em toda batalha', doEn: '+1 in every battle', film: null },
  R: { pt: 'Laços', en: 'Bonds', doPt: '+1 em batalha com o grupo completo (2 companheiros)', doEn: '+1 in battle with a full party (2 companions)', film: null },
  F: { pt: 'Fogueira', en: 'Campfire', doPt: 'cada acampamento dá 1 dado', doEn: 'every camp gives 1 die', film: null },
  L: { pt: 'Rir de si', en: 'Laugh it off', doPt: 'a primeira armadilha de cada dia não atrasa', doEn: 'the first trap each day does not slow you', film: null },
};

export const REGIONS: Record<RegionId, { pt: string; en: string; a: { pt: string; en: string; hintPt: string; hintEn: string }; b: { pt: string; en: string; hintPt: string; hintEn: string } }> = {
  1: {
    pt: 'Margem',
    en: 'Shore',
    a: { pt: 'Caminho seco', en: 'Dry path', hintPt: 'mais seguro: 1 baú e lama', hintEn: 'safer: 1 chest and mud' },
    b: { pt: 'Caminho alagado', en: 'Flooded path', hintPt: '3 baús, crocodilos, atalho na chuva', hintEn: '3 chests, crocodiles, a shortcut in the rain' },
  },
  2: {
    pt: 'Brejo Fundo',
    en: 'Deep Marsh',
    a: { pt: 'Caminho das Luzes', en: 'Path of Lights', hintPt: 'Luzes, a Salamandra e 2 baús', hintEn: 'Lights, the Salamander and 2 chests' },
    b: { pt: 'Ponte de raízes', en: 'Root bridge', hintPt: 'Charco da Tristeza e 2 encontros', hintEn: 'Mire of Sorrow and 2 encounters' },
  },
  3: {
    pt: 'Ilha da Névoa',
    en: 'Isle of Mist',
    a: { pt: 'Trilha do Fedor', en: 'Stench trail', hintPt: '2 Poços do Fedor e 2 baús', hintEn: '2 Stench Pits and 2 chests' },
    b: { pt: 'Bayou das Sombras', en: 'Shadow Bayou', hintPt: 'Fogo, Sombras e 1 encontro', hintEn: 'Fire, Shadows and 1 encounter' },
  },
};
