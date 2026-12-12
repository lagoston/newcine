// Fonte única de verdade para as definições de tags/conquistas do site.
//
// ATENÇÃO (19/11/2026, Reborn): o banco calcula o progresso da própria pessoa
// (get_tag_progress / sync_my_tags) com uma CÓPIA destas definições, a tabela
// tag_rules. Criou uma tag, mudou meta, nome, emoji ou franquia aqui? O banco
// precisa da mesma mudança por migração, senão a tela e o banco discordam.
// `npm run check:tags` avisa (roda antes de todo build) e
// `npm run check:tags -- --sql` escreve a migração. Passo a passo no topo de
// scripts/check-tag-rules.mjs.
// O progresso de cada uma é calculado em lib/tagProgress.ts (usado pelo
// modal de Tags, pelo card de tags dos perfis e pelo Personalizar perfil).
// Tags de humor (condition.type 'mood') contam os títulos avaliados (filmes e
// séries, desde 21/10/2026) que moram naquela prateleira da Biblioteca dos
// Oráculos — as mesmas prateleiras da personalidade (lib/moods.ts).

export interface ProgressionTag {
  name: string;
  emoji: string;
  minMovies: number;
  maxMovies?: number;
  description: string;
  descriptionPt: string;
  condition?: {
    type: 'rating' | 'mood' | 'director' | 'countries' | 'continents' | 'review_count' | 'completed_series';
    value?: number | number[] | string;
  };
}

export interface ThemeTag {
  id: string;
  name: string;
  emoji: string;
  requirement: string;
  requirementPt: string;
  condition: {
    type: 'rating' | 'genre' | 'director' | 'franchise';
    count: number;
    value?: number | string | number[];
  };
}

export interface CommunityTag {
  name: string;
  emoji: string;
  minFollowers: number;
  maxFollowers?: number;
  description: string;
  descriptionPt: string;
}

export interface OracleTag {
  id: string;
  name: string;
  emoji: string;
  requirement: string;
  requirementPt: string;
  condition: {
    type: 'curated_pool' | 'ai_review_count';
    count: number;
    // Pra 'curated_pool', value é o card_type na tabela
    // recommendation_pools: 'bogart' | 'fincher' | 'cypher'.
    value?: string;
  };
}

export const PROGRESSION_TAGS: ProgressionTag[] = [
  { name: 'Balcony Regular', emoji: '🎬', minMovies: 1, maxMovies: 19, description: '1 - 19 movies', descriptionPt: '1 - 19 filmes' },
  { name: 'Seat Warmer', emoji: '🪑', minMovies: 20, maxMovies: 49, description: '20 - 49 movies', descriptionPt: '20 - 49 filmes' },
  { name: 'Popcorn Pro', emoji: '🍿', minMovies: 50, maxMovies: 99, description: '50 - 99 movies', descriptionPt: '50 - 99 filmes' },
  { name: 'Reel Addict', emoji: '🎞️', minMovies: 100, maxMovies: 199, description: '100 - 199 movies', descriptionPt: '100 - 199 filmes' },
  { name: 'Cine Elite', emoji: '🏆', minMovies: 200, maxMovies: 499, description: '200 - 499 movies', descriptionPt: '200 - 499 filmes' },
  { name: 'Projectionist Supreme', emoji: '📽️', minMovies: 500, maxMovies: 999, description: '500 - 999 movies', descriptionPt: '500 - 999 filmes' },
  { name: 'Cinematic Guru', emoji: '🧙', minMovies: 1000, description: '1000+ movies', descriptionPt: '1000+ filmes' },
  {
    name: 'CineHater',
    emoji: '👎',
    minMovies: 20,
    description: '20 movies rated 0-3/10',
    descriptionPt: '20 filmes avaliados com 0-3/10',
    condition: { type: 'rating', value: [0, 1, 2, 3] }
  },
  {
    name: 'Golden Reel',
    emoji: '🌟',
    minMovies: 20,
    description: '20 movies rated 10/10',
    descriptionPt: '20 filmes avaliados com 10/10',
    condition: { type: 'rating', value: 10 }
  },
  // Uma tag por prateleira (humor), na ordem das letras da personalidade.
  {
    name: 'Enigmatic',
    emoji: '🧩',
    minMovies: 50,
    description: '50 movies or series from the Mind-Blowing shelf',
    descriptionPt: '50 filmes ou séries da prateleira Mind-Blowing',
    condition: { type: 'mood', value: 'mind-blowing' }
  },
  {
    name: 'Bloody Mary',
    emoji: '🩸',
    minMovies: 50,
    description: '50 movies or series from the Dark & Scary shelf',
    descriptionPt: '50 filmes ou séries da prateleira Sombrio e Assustador',
    condition: { type: 'mood', value: 'dark-and-scary' }
  },
  {
    name: 'Dreamwalker',
    emoji: '🍭',
    minMovies: 50,
    // 25/11/2026: a prateleira Psicodélico passou a se chamar Sensorial
    description: '50 movies or series from the Sensory shelf',
    descriptionPt: '50 filmes ou séries da prateleira Sensorial',
    condition: { type: 'mood', value: 'drug-trip' }
  },
  {
    name: 'Trailblazer',
    emoji: '🤿',
    minMovies: 50,
    description: '50 movies or series from the Adventures shelf',
    descriptionPt: '50 filmes ou séries da prateleira Aventuras',
    condition: { type: 'mood', value: 'adventures' }
  },
  {
    name: 'Soul Collector',
    emoji: '☯️',
    minMovies: 50,
    description: '50 movies or series from the Catharsis shelf',
    descriptionPt: '50 filmes ou séries da prateleira Catarse',
    condition: { type: 'mood', value: 'catharsis' }
  },
  {
    name: 'Daredevil',
    emoji: '🧨',
    minMovies: 50,
    description: '50 movies or series from the Adrenaline shelf',
    descriptionPt: '50 filmes ou séries da prateleira Adrenalina',
    condition: { type: 'mood', value: 'adrenaline' }
  },
  {
    name: 'Cine Cupid',
    emoji: '💕',
    minMovies: 50,
    description: '50 movies or series from the Romantic shelf',
    descriptionPt: '50 filmes ou séries da prateleira Romântico',
    condition: { type: 'mood', value: 'romantic' }
  },
  {
    name: 'Peter Pan',
    emoji: '🧚‍♂️',
    minMovies: 50,
    description: '50 movies or series from the Family Time shelf',
    descriptionPt: '50 filmes ou séries da prateleira Família',
    condition: { type: 'mood', value: 'family-time' }
  },
  {
    name: 'Punchliner',
    emoji: '😂',
    minMovies: 50,
    description: '50 movies or series from the Laugh Out Loud shelf',
    descriptionPt: '50 filmes ou séries da prateleira Muitas Risadas',
    condition: { type: 'mood', value: 'laugh-out-loud' }
  },
  {
    name: "Director's Cut",
    emoji: '🎥',
    minMovies: 10,
    description: '10 movies from the same director',
    descriptionPt: '10 filmes do mesmo diretor',
    condition: { type: 'director' }
  },
  {
    name: 'Nowhere',
    emoji: '📍',
    minMovies: 30,
    description: '30 different countries',
    descriptionPt: '30 países diferentes',
    condition: { type: 'countries', value: 30 }
  },
  {
    name: 'World Tour',
    emoji: '🌎',
    minMovies: 5,
    description: 'Movies from all 5 continents',
    descriptionPt: 'Filmes dos 5 continentes',
    condition: { type: 'continents', value: 5 }
  },
  {
    name: 'Scribbler',
    emoji: '✏️',
    minMovies: 1,
    maxMovies: 9,
    description: '1 review written',
    descriptionPt: '1 resenha escrita',
    condition: { type: 'review_count' }
  },
  {
    name: 'Screenwriter',
    emoji: '🖋️',
    minMovies: 10,
    maxMovies: 29,
    description: '10 reviews written',
    descriptionPt: '10 resenhas escritas',
    condition: { type: 'review_count' }
  },
  {
    name: 'Memoirist',
    emoji: '📓',
    minMovies: 30,
    description: '30 reviews written',
    descriptionPt: '30 resenhas escritas',
    condition: { type: 'review_count' }
  },
  {
    name: 'Sofa Sleeper',
    emoji: '🛋️',
    minMovies: 1,
    description: 'Watched every episode of a finished TV show',
    descriptionPt: 'Assistiu todos os episódios de uma série finalizada',
    condition: { type: 'completed_series' }
  }
];

export const THEME_TAGS: ThemeTag[] = [
  { id: 'mockingjay-victor', name: 'Mockingjay Victor', emoji: '🏹', requirement: 'All 5 Hunger Games movies', requirementPt: 'Todos os 5 filmes Jogos Vorazes', condition: { type: 'franchise', count: 5, value: 'Hunger Games' } },
  { id: 'lucky-player', name: 'Lucky Player', emoji: '🎲', requirement: 'Jumanji (1995) and Zathura (2005)', requirementPt: 'Jumanji (1995) e Zathura (2005)', condition: { type: 'franchise', count: 2, value: 'Jumanji-Zathura' } },
  { id: 'death-dodger', name: 'Death Dodger', emoji: '💀', requirement: 'All 5 Final Destination movies', requirementPt: 'Todos os 5 filmes Premonição', condition: { type: 'franchise', count: 5, value: 'Final Destination' } },
  { id: 'hogwarts-graduate', name: 'Hogwarts Graduate', emoji: '🧙‍♂️', requirement: 'All 8 Harry Potter movies', requirementPt: 'Todos os 8 filmes Harry Potter', condition: { type: 'franchise', count: 8, value: 'Harry Potter' } },
  { id: 'force-founder', name: 'Force Founder', emoji: '⚔️', requirement: 'Star Wars Original Trilogy (IV-V-VI)', requirementPt: 'Trilogia Original Star Wars (IV-V-VI)', condition: { type: 'franchise', count: 3, value: 'Star Wars Original' } },
  { id: 'don-of-cinema', name: 'Don of Cinema', emoji: '🎩', requirement: 'The Godfather Trilogy (I-II-III)', requirementPt: 'Trilogia O Poderoso Chefão (I-II-III)', condition: { type: 'franchise', count: 3, value: 'The Godfather' } },
  { id: 'trap-builder', name: 'Trap Builder', emoji: '🏠', requirement: 'Home Alone 1 & 2', requirementPt: 'Esqueceram de Mim 1 & 2', condition: { type: 'franchise', count: 2, value: 'Home Alone' } },
  { id: 'red-pill-adept', name: 'Red-Pill Adept', emoji: '💊', requirement: 'The Matrix Trilogy', requirementPt: 'Trilogia Matrix', condition: { type: 'franchise', count: 3, value: 'The Matrix' } },
  { id: 'flux-capacitor-fan', name: 'Flux-Capacitor Fan', emoji: '⚡', requirement: 'Back to the Future Trilogy', requirementPt: 'Trilogia De Volta para o Futuro', condition: { type: 'franchise', count: 3, value: 'Back to the Future' } },
  { id: 'ring-expert', name: 'Ring Expert', emoji: '💍', requirement: 'LOTR Extended Trilogy', requirementPt: 'Trilogia O Senhor dos Anéis (versão estendida)', condition: { type: 'franchise', count: 3, value: 'The Lord of the Rings' } },
  { id: 'toy-collector', name: 'Toy Collector', emoji: '🧸', requirement: 'All 4 Toy Story movies', requirementPt: 'Todos os 4 filmes Toy Story', condition: { type: 'franchise', count: 4, value: 'Toy Story' } },
  { id: 'whip-crack-scholar', name: 'Whip-Crack Scholar', emoji: '🤠', requirement: 'Indiana Jones Quadrilogy', requirementPt: 'Quadrilogia Indiana Jones', condition: { type: 'franchise', count: 4, value: 'Indiana Jones' } },
  { id: 'sailor', name: 'Sailor', emoji: '🏴‍☠️', requirement: 'All 5 Pirates of the Caribbean movies', requirementPt: 'Todos os 5 filmes Piratas do Caribe', condition: { type: 'franchise', count: 5, value: 'Pirates' } },
  { id: 'senior-mechanic', name: 'Senior Mechanic', emoji: '🏎️', requirement: 'All 10 Fast & Furious main saga movies', requirementPt: 'Todos os 10 filmes principais de Velozes e Furiosos', condition: { type: 'franchise', count: 10, value: 'Fast Saga' } },
  { id: 'cybertron-sentinel', name: 'Cybertron Sentinel', emoji: '🤖', requirement: 'All 7 live-action Transformers movies', requirementPt: 'Todos os 7 filmes live-action Transformers', condition: { type: 'franchise', count: 7, value: 'Transformers' } },
  // 11/11/2026: a tag 🏍️ Spirit of Vengeance (hell-rider, os dois filmes do
  // Motoqueiro Fantasma) saiu a pedido do Bruno: a moldura e o banner do
  // Motoqueiro viraram o primeiro kit da Cobra, que só sai na roleta com a
  // ficha especial (ver lib/frames.ts e a migração 20261111100000_cobra_kits).
  { id: 'swamp-royalty', name: 'Swamp Royalty', emoji: '👹', requirement: 'All 4 Shrek movies', requirementPt: 'Todos os 4 filmes Shrek', condition: { type: 'franchise', count: 4, value: 'Shrek' } },
  { id: 'dino-tamer', name: 'Dino Tamer', emoji: '🦖', requirement: 'All 6 Jurassic Park/World movies', requirementPt: 'Todos os 6 filmes Jurassic Park/World', condition: { type: 'franchise', count: 6, value: 'Jurassic' } },
  { id: 'banana-boss', name: 'Banana Boss', emoji: '🍌', requirement: 'All 5 Despicable Me/Minions movies', requirementPt: 'Todos os 5 filmes Meu Malvado Favorito/Minions', condition: { type: 'franchise', count: 5, value: 'Minions' } },
  { id: 'baba-yaga', name: 'Baba Yaga', emoji: '🔫', requirement: 'John Wick Saga', requirementPt: 'Saga John Wick', condition: { type: 'franchise', count: 4, value: 'John Wick' } },
  { id: 'casual-drinker', name: 'Casual Drinker', emoji: '🍺', requirement: 'The Hangover Trilogy', requirementPt: 'Trilogia Se Beber Não Case', condition: { type: 'franchise', count: 3, value: 'Hangover' } },
  { id: 'sweetie-pie', name: 'Sweetie Pie', emoji: '🥧', requirement: 'American Pie (original four)', requirementPt: 'American Pie (os quatro originais)', condition: { type: 'franchise', count: 4, value: 'American Pie' } },
  { id: 'visceral-gamer', name: 'Visceral Gamer', emoji: '🎮', requirement: 'Saw Franchise', requirementPt: 'Franquia Jogos Mortais', condition: { type: 'franchise', count: 10, value: 'Saw' } },
  { id: 'nuts', name: 'Nuts', emoji: '🐿️', requirement: 'Ice Age Saga', requirementPt: 'Saga A Era do Gelo', condition: { type: 'franchise', count: 6, value: 'Ice Age' } },
  { id: 'dark-spirit', name: 'Dark Spirit', emoji: '🦇', requirement: 'The Dark Knight Trilogy', requirementPt: 'Trilogia Batman: O Cavaleiro das Trevas', condition: { type: 'franchise', count: 3, value: 'Dark Knight' } },
  { id: 'infinity-gauntlet', name: 'Infinity Gauntlet', emoji: '🧤', requirement: 'All 4 Avengers movies (2012-2019)', requirementPt: 'Todos os 4 filmes Vingadores (2012-2019)', condition: { type: 'franchise', count: 4, value: [24428, 299536, 99861, 299534] } },
  { id: 'sharp-canine', name: 'Sharp Canine', emoji: '🧛', requirement: 'Twilight Saga', requirementPt: 'Saga Crepúsculo', condition: { type: 'franchise', count: 5, value: 'Twilight' } },
  { id: 'primal-essence', name: 'Primal Essence', emoji: '🦍', requirement: 'Planet of the Apes (2011 reboot line)', requirementPt: 'Planeta dos Macacos (reboot de 2011)', condition: { type: 'franchise', count: 4, value: 'Apes Reboot' } }
];

// Aposentamos previsões e recomendações do Oráculo — a categoria em si
// continua existindo (aba própria, cor rosa, tudo como antes), só o
// CONTEÚDO trocou: as 3 curadorias que já sustentam o site (Biblioteca
// dos Oráculos, Recomendações do Dia, selos nos menus de filme) e as
// resenhas geradas pelo Oráculo. curated_pool soma os filmes e as séries
// (movie_ids e tv_ids, desde 21/10/2026) de TODOS os moods de um card_type
// (recommendation_pools) e conta quantos desses o usuário já avaliou. ai_review_count conta reviews com
// is_ai_generated = true — postar (não só gerar) é o que conta, já que
// só reviews publicadas existem na tabela reviews de fato.
export const ORACLE_TAGS: OracleTag[] = [
  { id: 'lagooner', name: 'Lagooner', emoji: '🚤', requirement: '50 titles from Sapo Bogart\'s curation', requirementPt: '50 títulos da curadoria do Sapo Bogart', condition: { type: 'curated_pool', count: 50, value: 'bogart' } },
  { id: 'fly-eater', name: 'Bug-eater', emoji: '🦟', requirement: '100 titles from Sapo Bogart\'s curation', requirementPt: '100 títulos da curadoria do Sapo Bogart', condition: { type: 'curated_pool', count: 100, value: 'bogart' } },
  { id: 'quick-tongue', name: 'Quick Tongue', emoji: '🐸', requirement: '200 titles from Sapo Bogart\'s curation', requirementPt: '200 títulos da curadoria do Sapo Bogart', condition: { type: 'curated_pool', count: 200, value: 'bogart' } },

  { id: 'tape-colector', name: 'Tape Colector', emoji: '📼', requirement: '50 titles from Raposo Fincher\'s curation', requirementPt: '50 títulos da curadoria do Raposo Fincher', condition: { type: 'curated_pool', count: 50, value: 'fincher' } },
  { id: 'cine-smoker', name: 'Cine Smoker', emoji: '🚬', requirement: '100 titles from Raposo Fincher\'s curation', requirementPt: '100 títulos da curadoria do Raposo Fincher', condition: { type: 'curated_pool', count: 100, value: 'fincher' } },
  { id: 'keen-sense', name: 'Keen Sense', emoji: '🦊', requirement: '200 titles from Raposo Fincher\'s curation', requirementPt: '200 títulos da curadoria do Raposo Fincher', condition: { type: 'curated_pool', count: 200, value: 'fincher' } },

  { id: 'crawler', name: 'Crawler', emoji: '🚇', requirement: '50 titles from Cobra Cypher\'s curation', requirementPt: '50 títulos da curadoria da Cobra Cypher', condition: { type: 'curated_pool', count: 50, value: 'cypher' } },
  { id: 'poison-taster', name: 'Poison Taster', emoji: '🧪', requirement: '100 titles from Cobra Cypher\'s curation', requirementPt: '100 títulos da curadoria da Cobra Cypher', condition: { type: 'curated_pool', count: 100, value: 'cypher' } },
  { id: 'underworld-king', name: 'Underworld King', emoji: '🐍', requirement: '200 titles from Cobra Cypher\'s curation', requirementPt: '200 títulos da curadoria da Cobra Cypher', condition: { type: 'curated_pool', count: 200, value: 'cypher' } },

  { id: 'from-beyond', name: 'From Beyond', emoji: '✉️', requirement: 'Post 1 Oracle review', requirementPt: 'Poste 1 resenha do Oráculo', condition: { type: 'ai_review_count', count: 1 } },
  { id: 'non-reflective', name: 'Ghost Writer', emoji: '👻', requirement: 'Post 10 Oracle reviews', requirementPt: 'Poste 10 resenhas do Oráculo', condition: { type: 'ai_review_count', count: 10 } },
  { id: 'third-eye-open', name: 'Third Eye Open', emoji: '👁️', requirement: 'Post 50 Oracle reviews', requirementPt: 'Poste 50 resenhas do Oráculo', condition: { type: 'ai_review_count', count: 50 } },
];

export const COMMUNITY_TAGS: CommunityTag[] = [
  { name: 'Spotlight Spark', emoji: '✨', minFollowers: 1, maxFollowers: 9, description: '1 - 9 friends', descriptionPt: '1 - 9 amigos' },
  { name: 'Rising Star', emoji: '⭐', minFollowers: 10, maxFollowers: 24, description: '10 - 24 friends', descriptionPt: '10 - 24 amigos' },
  { name: 'Red-Carpet Regular', emoji: '🎭', minFollowers: 25, maxFollowers: 49, description: '25 - 49 friends', descriptionPt: '25 - 49 amigos' },
  { name: 'Festival Favorite', emoji: '🎪', minFollowers: 50, maxFollowers: 99, description: '50 - 99 friends', descriptionPt: '50 - 99 amigos' },
  { name: 'Blockbuster', emoji: '💥', minFollowers: 100, maxFollowers: 199, description: '100 - 199 friends', descriptionPt: '100 - 199 amigos' },
  { name: 'Cult Legend', emoji: '👑', minFollowers: 200, description: '200+ friends', descriptionPt: '200+ amigos' }
];

// Jogos (03/11/2026, categoria vermelha): as tags do Poster Jackpot e do
// Pôster Poker. Diferente das outras listas, quem concede é o BANCO — as
// linhas moram em special_tags (category 'games', mesmos ids, nomes, emojis
// e textos; requirement_data traz a métrica e a meta) e a posse em
// user_special_tags. Esta lista dá a ordem de exibição, o jogo de cada uma
// e o texto da regra no story do Feed dos Amigos (que não lê special_tags).
// Mudou uma tag aqui? Mude a linha no banco também (e vice-versa).
// metric: a chave de get_my_game_tag_progress() que mostra o progresso.
export type GameId = 'jackpot' | 'poker' | 'fishing';

// 12/12/2026: o que cada conquista de Jogos dá (a tabela game_tag_rewards do
// banco, migração 20261212010000_conquistas_jogos_recompensas.sql). O prêmio
// chega num baú, aberto no Tag Pins ou no sussurro.
export type GameRewardTier = 'bronze' | 'silver' | 'gold' | 'top' | 'secret';
export type GameRewardItem = 'kit:roulette' | 'kit:green-table' | 'popcorn:kit-fisher' | 'popcorn:decor-trophy' | 'popcorn:decor-bottle';
export interface GameReward {
  tier: GameRewardTier;
  tickets?: number;
  special?: number;
  legend?: number;
  popcorn?: number;
  items?: GameRewardItem[];
}

export interface GameTag {
  id: string;
  game: GameId;
  name: string;
  emoji: string;
  requirement: string;
  requirementPt: string;
  metric?: string;
  goal?: number;
  // secreta: a regra só aparece depois de ganha
  secret?: boolean;
  reward: GameReward;
}

const ITEM_NAME: Record<GameRewardItem, { pt: string; en: string }> = {
  'kit:roulette': { pt: 'Kit Roleta', en: 'Roulette Kit' },
  'kit:green-table': { pt: 'Kit Mesa Verde', en: 'Green Table Kit' },
  'popcorn:kit-fisher': { pt: 'Kit Pescador', en: 'Fisher Kit' },
  'popcorn:decor-trophy': { pt: 'enfeite Troféu de Pesca', en: 'Fishing Trophy decor' },
  'popcorn:decor-bottle': { pt: 'enfeite Garrafa com Mensagem', en: 'Message in a Bottle decor' },
};

export const gameItemName = (item: string, pt: boolean): string => {
  const known = ITEM_NAME[item as GameRewardItem];
  return known ? (pt ? known.pt : known.en) : item;
};

// "3 fichas comuns", "Kit Pescador e 8 pipocas"
export const gameRewardParts = (reward: Omit<GameReward, 'tier'>, pt: boolean): string[] => {
  const parts: string[] = [];
  for (const item of reward.items ?? []) parts.push(gameItemName(item, pt));
  const n = (count: number | undefined, one: [string, string], many: [string, string]) => {
    if (count && count > 0) parts.push(`${count} ${count === 1 ? (pt ? one[0] : one[1]) : pt ? many[0] : many[1]}`);
  };
  n(reward.legend, ['ficha lendária', 'legendary chip'], ['fichas lendárias', 'legendary chips']);
  n(reward.special, ['ficha especial', 'special chip'], ['fichas especiais', 'special chips']);
  n(reward.tickets, ['ficha comum', 'common chip'], ['fichas comuns', 'common chips']);
  n(reward.popcorn, ['pipoca', 'popcorn'], ['pipocas', 'popcorn']);
  return parts;
};

export const joinParts = (parts: string[], pt: boolean): string =>
  parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${pt ? 'e' : 'and'} ${parts[parts.length - 1]}`;

// 15/11/2026 (tarde), pedido do Bruno: "As tags vermelhas, elas estão muito
// fáceis de ganhar. Eu praticamente já ganhei todas só testando os jogos […]
// elas têm que ser no nível de dificuldade de ganhar igual todas as outras
// categorias […] manter os emojis, porém os nomes mudar ou aumentar a
// dificuldade". Os nomes e os emojis ficaram; subiram as metas (migração
// 20261115191000_game_tags_harder.sql, com a conta de cada uma): Gambler 10 →
// 50 giros, High Roller 100 → 200, Lucky Charm 1 → 10 Giros da Sorte, Jackpot
// 1 → 10 lendários, Shiny Hunter 10 → 20, Croupier 10 → 25 trocas, Curator 50
// → 100 pôsteres, Black Market 1 → 5 contratos, Alchemist 1 → 3; All-in 1 → 5
// vitórias, Outfoxed 1 → 5 torneios, Clean Sweep 1 → 3, High Stakes 1 → 5,
// Card Shark 10 → 20. Poker Face, Seven Nights, Royal Flush e Full House não
// mudaram.
//
// 15/11/2026 (noite): das 18h11 às 18h46 valeu uma regra bem mais rara (250
// giros, feitos no pôquer; migração 20261115213000_game_tags_rare.sql). O
// Bruno voltou atrás: "Eu me confundi, volte para a raridade anterior das
// tags, pois como eu as estava portando, não percebi a mudança". Valem de
// novo as metas acima (20261115223000_game_tags_back_to_afternoon.sql).
// 12/12/2026 (pedido do Bruno, "Aplicar" na proposta revisada): cada tag dá
// um prêmio (reward); Card Shark passou a 3 torneios vencidos na primeira
// tentativa do dia e Seven Nights vale torneio, mesa livre ou sala; entraram
// Home Game, Close Encounters (secreta) e as 11 da pesca; Poker Face é a
// secreta do pôquer.
export const GAME_TAGS: GameTag[] = [
  { id: 'jackpot-gambler', game: 'jackpot', name: 'Gambler', emoji: '🎰', requirement: 'Spin the Poster Jackpot wheel 50 times (with a regular or special chip)', requirementPt: 'Dê 50 giros na roleta do Poster Jackpot (com ficha comum ou especial)', metric: 'spins', goal: 50, reward: { tier: 'bronze', tickets: 3 } },
  { id: 'jackpot-croupier', game: 'jackpot', name: 'Croupier', emoji: '🤝', requirement: 'Make 25 poster trades with friends', requirementPt: 'Faça 25 trocas de pôster com amigos', metric: 'trades', goal: 25, reward: { tier: 'bronze', tickets: 3 } },
  { id: 'jackpot-lucky-charm', game: 'jackpot', name: 'Lucky Charm', emoji: '🍀', requirement: 'Use 10 Lucky Spins', requirementPt: 'Use 10 Giros da Sorte', metric: 'lucky_spins', goal: 10, reward: { tier: 'silver', special: 1 } },
  // 04/11/2026: as duas do Mercado Negro da Cobra (o contrato do Poster
  // Jackpot). Mesmos ids, nomes e textos das linhas de special_tags
  // (migração 20261104090000_jackpot_contracts.sql).
  { id: 'jackpot-black-market', game: 'jackpot', name: 'Black Market', emoji: '🕶️', requirement: "Close 5 contracts at the Cobra's Black Market (in the Poster Jackpot)", requirementPt: 'Feche 5 contratos no Mercado Negro da Cobra (no Poster Jackpot)', metric: 'contracts', goal: 5, reward: { tier: 'silver', special: 1 } },
  { id: 'jackpot-shiny-hunter', game: 'jackpot', name: 'Shiny Hunter', emoji: '🌈', requirement: 'Have 20 posters with an effect', requirementPt: 'Tenha 20 pôsteres com efeito', metric: 'effect_posters', goal: 20, reward: { tier: 'silver', special: 1 } },
  { id: 'jackpot-curator', game: 'jackpot', name: 'Curator', emoji: '🗃️', requirement: 'Have 100 posters in your collection', requirementPt: 'Tenha 100 pôsteres na coleção', metric: 'posters', goal: 100, reward: { tier: 'silver', special: 1 } },
  { id: 'jackpot-jackpot', game: 'jackpot', name: 'Jackpot', emoji: '💰', requirement: 'Pull 10 legendary posters on the wheel', requirementPt: 'Tire 10 pôsteres lendários na roleta', metric: 'legendary_pulls', goal: 10, reward: { tier: 'gold', special: 2 } },
  { id: 'jackpot-alchemist', game: 'jackpot', name: 'Alchemist', emoji: '⚗️', requirement: 'Forge 3 legendary posters in Black Market contracts', requirementPt: 'Consiga 3 pôsteres lendários em contratos do Mercado Negro', metric: 'contract_legendaries', goal: 3, reward: { tier: 'gold', special: 2 } },
  { id: 'jackpot-high-roller', game: 'jackpot', name: 'High Roller', emoji: '💸', requirement: 'Spin the wheel 200 times (with a regular or special chip)', requirementPt: 'Dê 200 giros na roleta (com ficha comum ou especial)', metric: 'spins', goal: 200, reward: { tier: 'top', legend: 1, items: ['kit:roulette'] } },
  { id: 'jackpot-close-encounters', game: 'jackpot', name: 'Close Encounters', emoji: '🛸', requirement: 'Catch 30 flying chips', requirementPt: 'Pegue 30 fichas voadoras', metric: 'ufo_catches', goal: 30, secret: true, reward: { tier: 'secret', special: 1 } },

  { id: 'poker-seven-nights', game: 'poker', name: 'Seven Nights', emoji: '🌙', requirement: 'Play poker on 7 days in a row: tournament, free table or room (Brasília time)', requirementPt: 'Jogue pôquer 7 dias seguidos: torneio, mesa livre ou sala (dia de Brasília)', reward: { tier: 'bronze', tickets: 3 } },
  { id: 'poker-home-game', game: 'poker', name: 'Home Game', emoji: '🃏', requirement: 'Win a room with 2 or more friends', requirementPt: 'Vença uma sala com 2 ou mais amigos', reward: { tier: 'bronze', tickets: 3 } },
  { id: 'poker-first-win', game: 'poker', name: 'All-in', emoji: '♠️', requirement: 'Win 5 Poster Poker tournaments', requirementPt: 'Vença 5 torneios do Pôster Poker', metric: 'poker_wins', goal: 5, reward: { tier: 'silver', special: 1 } },
  { id: 'poker-fox-hunter', game: 'poker', name: 'Outfoxed', emoji: '🎯', requirement: 'Knock out the Fox in 5 tournaments', requirementPt: 'Elimine o Raposo em 5 torneios', metric: 'poker_fox', goal: 5, reward: { tier: 'silver', special: 1 } },
  { id: 'poker-clean-sweep', game: 'poker', name: 'Clean Sweep', emoji: '🧹', requirement: 'Knock out all three oracles in the same tournament, 3 times', requirementPt: 'Elimine os três oráculos no mesmo torneio, 3 vezes', metric: 'poker_sweeps', goal: 3, reward: { tier: 'silver', special: 1 } },
  { id: 'poker-high-stakes', game: 'poker', name: 'High Stakes', emoji: '💎', requirement: 'Win 5 tournaments with a poster from your collection as the stake', requirementPt: 'Vença 5 torneios apostando um pôster da sua coleção', metric: 'poker_stake_wins', goal: 5, reward: { tier: 'gold', special: 2 } },
  { id: 'poker-royal-flush', game: 'poker', name: 'Royal Flush', emoji: '⚜️', requirement: 'Win a legendary tournament', requirementPt: 'Vença um torneio lendário', reward: { tier: 'gold', special: 2 } },
  { id: 'poker-card-shark', game: 'poker', name: 'Card Shark', emoji: '🦈', requirement: 'Win 3 tournaments on your first attempt of the day', requirementPt: 'Vença 3 torneios na primeira tentativa do dia', metric: 'poker_first_attempt_wins', goal: 3, reward: { tier: 'gold', special: 2 } },
  { id: 'poker-full-house', game: 'poker', name: 'Full House', emoji: '🖼️', requirement: 'Own all 9 Poster Poker posters', requirementPt: 'Tenha os 9 pôsteres do Pôster Poker', metric: 'poker_posters', goal: 9, reward: { tier: 'top', legend: 1, items: ['kit:green-table'] } },
  { id: 'poker-oscar-bluff', game: 'poker', name: 'Poker Face', emoji: '😐', requirement: 'Win a pot of 20+ big blinds without showdown when an opponent who folded had the better hand', requirementPt: 'Leve um pote de 20 BB ou mais sem showdown quando um oponente que desistiu tinha mão melhor', secret: true, reward: { tier: 'secret', special: 1 } },

  { id: 'fishing-hooked', game: 'fishing', name: 'Hooked', emoji: '🪝', requirement: 'Catch 5 different species', requirementPt: 'Pesque 5 espécies diferentes', metric: 'fish_species', goal: 5, reward: { tier: 'bronze', popcorn: 2 } },
  { id: 'fishing-every-corner', game: 'fishing', name: 'Every Corner', emoji: '🗺️', requirement: 'Catch a fish in all 9 parts of the lake', requirementPt: 'Pesque nas 9 regiões do lago', metric: 'fish_zones', goal: 9, reward: { tier: 'bronze', popcorn: 2 } },
  { id: 'fishing-wanderer', game: 'fishing', name: 'Wanderer', emoji: '🧭', requirement: 'Catch a fish in 3 different places', requirementPt: 'Pesque em 3 lugares diferentes', metric: 'fish_places', goal: 3, reward: { tier: 'bronze', popcorn: 2 } },
  { id: 'fishing-full-tank', game: 'fishing', name: 'Full Tank', emoji: '🐠', requirement: 'Have 8 fish alive in the aquarium at the same time', requirementPt: 'Tenha 8 peixes vivos no aquário ao mesmo tempo', metric: 'fish_alive', goal: 8, reward: { tier: 'silver', popcorn: 4 } },
  { id: 'fishing-storm-chaser', game: 'fishing', name: 'Storm Chaser', emoji: '🌧️', requirement: 'Catch the 4 weather fish: flying fish, betta, piranha and marlin', requirementPt: 'Pesque os 4 peixes de tempo marcado: voador, peixe-de-briga, piranha e marlim', metric: 'fish_weather', goal: 4, reward: { tier: 'silver', popcorn: 4 } },
  { id: 'fishing-night-shift', game: 'fishing', name: 'Night Shift', emoji: '🦉', requirement: 'Catch the 3 fish with set hours: giant catfish, anglerfish and pocket shark', requirementPt: 'Pesque os 3 peixes de hora marcada: bagre gigante, peixe-pescador e tubarão de bolso', metric: 'fish_night', goal: 3, reward: { tier: 'silver', popcorn: 4 } },
  { id: 'fishing-big-fish', game: 'fishing', name: 'Big Fish', emoji: '🐡', requirement: 'Raise 3 fish to giant size', requirementPt: 'Crie 3 peixes até o tamanho gigante', metric: 'fish_giants', goal: 3, reward: { tier: 'silver', items: ['popcorn:decor-trophy'] } },
  { id: 'fishing-angler', game: 'fishing', name: 'Angler', emoji: '🎣', requirement: 'Catch 50 fish', requirementPt: 'Pesque 50 peixes', metric: 'fish_total', goal: 50, reward: { tier: 'gold', popcorn: 6 } },
  { id: 'fishing-leviathan', game: 'fishing', name: 'Leviathan', emoji: '🐋', requirement: 'Catch the dwarf orca and the dwarf sperm whale', requirementPt: 'Pesque a orca nanica e o cachalote nanico', metric: 'fish_legends', goal: 2, reward: { tier: 'gold', popcorn: 6 } },
  { id: 'fishing-whole-ocean', game: 'fishing', name: 'The Whole Ocean', emoji: '🌊', requirement: 'Catch all 15 fish', requirementPt: 'Pesque todos os 15 peixes', metric: 'fish_species', goal: 15, reward: { tier: 'top', popcorn: 8, items: ['popcorn:kit-fisher'] } },
  { id: 'fishing-peace-treaty', game: 'fishing', name: 'Peace Treaty', emoji: '🫧', requirement: 'Keep a giant pocket shark alive together with a whale', requirementPt: 'Tenha o tubarão de bolso gigante vivo junto de uma baleia', secret: true, reward: { tier: 'secret', items: ['popcorn:decor-bottle'] } },
];

// O jogo de uma tag de Jogos pelo nome (os selos só guardam o nome).
export const gameOfTagName = (name: string | null | undefined): GameId | null => GAME_TAGS.find((tag) => tag.name === name)?.game ?? null;

export const FRANCHISE_MOVIES = {
  'Jumanji-Zathura': [8844, 6795],
  'Harry Potter': [671, 672, 673, 674, 675, 767, 12444, 12445],
  'Star Wars Original': [11, 1891, 1892],
  'The Godfather': [238, 240, 242],
  'Home Alone': [771, 772],
  'The Matrix': [603, 604, 605],
  'Back to the Future': [105, 165, 196],
  'The Lord of the Rings': [120, 121, 122],
  'Toy Story': [862, 863, 10193, 301528],
  'Indiana Jones': [85, 89, 90, 91],
  'Hunger Games': [70160, 101299, 131631, 131634, 695721],
  'Final Destination': [9532, 9358, 9286, 19912, 55779],
  'Pirates': [22, 58, 285, 1865, 166426],
  'Fast Saga': [9799, 584, 9615, 13804, 51497, 82992, 168259, 337339, 385128, 385687],
  'Shrek': [808, 809, 810, 10192],
  'Jurassic': [329, 330, 331, 135397, 351286, 507086],
  'Minions': [39538, 93456, 324852, 211672, 438148],
  'John Wick': [245891, 324552, 458156, 603692],
  'Hangover': [18785, 45243, 109439],
  'American Pie': [2105, 2770, 8273, 71552],
  'Saw': [176, 215, 214, 663, 11917, 22804, 41439, 298250, 602734, 951491],
  'Ice Age': [425, 950, 8355, 57800, 278154, 774825],
  'Dark Knight': [272, 155, 49026],
  'Transformers': [424783, 1858, 91314, 667538, 335988, 8373, 38356],
  'Twilight': [122, 121, 240, 50619, 50620],
  'Apes Reboot': [61791, 119450, 281338, 653346]
} as const;
// O que a tag pede, pelo nome e pela categoria — usado nos stories de
// conquista do Feed dos Amigos ("Nova tag desbloqueada").
export const tagRequirementText = (category: string, name: string, language: string): string | null => {
  const pt = language.toLowerCase().startsWith('pt');
  if (category === 'basic') {
    const tag = PROGRESSION_TAGS.find((item) => item.name === name);
    return tag ? (pt ? tag.descriptionPt : tag.description) : null;
  }
  if (category === 'theme') {
    const tag = THEME_TAGS.find((item) => item.name === name);
    return tag ? (pt ? tag.requirementPt : tag.requirement) : null;
  }
  if (category === 'oracle') {
    const tag = ORACLE_TAGS.find((item) => item.name === name);
    return tag ? (pt ? tag.requirementPt : tag.requirement) : null;
  }
  if (category === 'community') {
    const tag = COMMUNITY_TAGS.find((item) => item.name === name);
    return tag ? (pt ? tag.descriptionPt : tag.description) : null;
  }
  if (category === 'games') {
    const tag = GAME_TAGS.find((item) => item.name === name);
    return tag ? (pt ? tag.requirementPt : tag.requirement) : null;
  }
  return null;
};
