import type React from 'react';
import { cardSetOf, type CardSetId } from '../../../lib/poker/client/cardSets';

// A cara da mesa do Pôster Poker: o verso do baralho e o pano.
//
// 30/11/2026, pedido do Bruno: "Vamos remover do perfil do usuário em
// customizações o versos de cartas e mesas de poker [...] Esses versos de cartas
// e mesa de poker, exclua os atuais, vou pensar em algo mais pra frente
// referente a eles. As cartas dos oráculos 'trailbalzer' e 'blood Mary' [...]
// essas sim serão as verdadeiras que alteram a mesa e o baralho."
//
// Antes (03/11 e 11/11) o verso e o pano eram itens à parte do catálogo
// (poker_items: Noir, Meia-Noite, Breaking Bad), equipados um a um. Saíram.
// Agora a mesa veste o CONJUNTO de cartas dos oráculos que a pessoa usa
// (lib/poker/client/cardSets.ts): Clássico (o baralho azul e o feltro verde de
// sempre), Verão e Bloody Mary. Os dois novos são desenhados em pixel (SVG de
// retângulos, bordas duras), no traço das próprias cartas.
//
// Uso na mesa:
//   const { deck, table, set } = pokerCosmetics({ cardStyle, mode });
//   <div style={table.felt}>… <span style={table.decor} /> … <span style={deck.back} />
// Tudo é CSS puro (gradientes e SVG em data URI): serve para a carta virada
// de 18×26 px e para a de 120×180 px, sem baixar imagem nenhuma.

export const DEFAULT_DECK_ID = 'deck-classico';
export const DEFAULT_TABLE_ID = 'table-feltro-verde';

// 'friends' (03/11/2026, fase 3): a mesa com amigos usa o feltro equipado, como a casual.
export type PokerMode = 'free' | 'bounty' | 'tutorial' | 'friends';

export interface DeckLook {
  id: string;
  // Fundo da carta virada (aplique com border-radius próprio).
  back: React.CSSProperties;
  // Cor do filete em volta da carta virada (contra o feltro).
  edge: string;
  // Cor de fundo enquanto o SVG não pinta (e para o canvas do compartilhar).
  base: string;
}

export interface TableLook {
  id: string;
  kind: 'felt' | 'velvet';
  // O pano da mesa.
  felt: React.CSSProperties;
  // A borda: couro com friso de ouro (SPEC §7.12).
  rim: React.CSSProperties;
  // Texto secundário sobre o pano (≥ 4,5:1 contra o tom do meio).
  textSoft: string;
  base: string;
  // O que fica por cima do pano, parado (sangue, estrela-do-mar…): uma camada
  // só, sem toque. Sem isso, pano liso.
  decor?: React.CSSProperties;
}

const svgUri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s{2,}/g, ' ').trim())}")`;

// Raios finos saindo do centro (o leque art déco), recortados pela moldura.
const rays = (cx: number, cy: number, count: number, radius: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const x = (cx + Math.cos(angle) * radius).toFixed(1);
    const y = (cy + Math.sin(angle) * radius).toFixed(1);
    return `<line x1='${cx}' y1='${cy}' x2='${x}' y2='${y}'/>`;
  }).join('');

// Arcos em degrau, em cima e (espelhados) embaixo.
const arches = (gold: string, opacity: number) => {
  const top = [
    'M30 24 Q50 8 70 24',
    'M35 27.5 Q50 15 65 27.5',
    'M40 31 Q50 22 60 31',
  ];
  const mirror = (d: string) => d.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_m, x, y) => `${x} ${(140 - Number(y)).toFixed(1)}`);
  return `<g fill='none' stroke='${gold}' stroke-width='.8' stroke-opacity='${opacity}' stroke-linecap='round'>${top
    .map((d) => `<path d='${d}'/><path d='${mirror(d)}'/>`)
    .join('')}</g>`;
};

// Clássico CineOracle: azul-noite com art déco dourado e a lua dos oráculos.
const CLASSIC_SVG = `
<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='xMidYMid slice'>
  <defs>
    <radialGradient id='b' cx='50%' cy='50%' r='65%'>
      <stop offset='0' stop-color='#1F2A86'/><stop offset='.68' stop-color='#141B5C'/><stop offset='1' stop-color='#0B1040'/>
    </radialGradient>
    <clipPath id='c'><rect x='9' y='9' width='82' height='122' rx='3'/></clipPath>
  </defs>
  <rect width='100' height='140' fill='url(#b)'/>
  <g clip-path='url(#c)' stroke='#E3B04B' stroke-opacity='.2' stroke-width='.45'>${rays(50, 70, 56, 110)}</g>
  ${arches('#E3B04B', 0.8)}
  <rect x='5' y='5' width='90' height='130' rx='5' fill='none' stroke='#E3B04B' stroke-width='1.5'/>
  <rect x='8.5' y='8.5' width='83' height='123' rx='3' fill='none' stroke='#E3B04B' stroke-opacity='.5' stroke-width='.6'/>
  <g fill='#E3B04B'>
    <path d='M9 9h6l-6 6z'/><path d='M91 9h-6l6 6z'/><path d='M9 131h6l-6-6z'/><path d='M91 131h-6l6-6z'/>
  </g>
  <circle cx='50' cy='70' r='18.5' fill='#141B5C' stroke='#F4C454' stroke-width='1.4'/>
  <circle cx='50' cy='70' r='15' fill='none' stroke='#F4C454' stroke-opacity='.5' stroke-width='.55' stroke-dasharray='1 1.7'/>
  <circle cx='48' cy='70.5' r='9.5' fill='#FFE8A3'/>
  <circle cx='52.6' cy='67.2' r='8.4' fill='#141B5C'/>
  <g fill='#FFE8A3'><circle cx='57.5' cy='76' r='.95'/><circle cx='60' cy='70.5' r='.6'/><circle cx='55.2' cy='80' r='.55'/></g>
</svg>`;

// ---------------------------------------------------------------------------
// Desenho em pixel: cada retângulo é um ou mais "pixels" de uma grade pequena.
// ---------------------------------------------------------------------------
const px = (x: number, y: number, w: number, h: number, fill: string) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${fill}'/>`;
const pixelSvg = (w: number, h: number, body: string, aspect = 'xMidYMid slice') =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='${aspect}' shape-rendering='crispEdges'>${body}</svg>`;
// Um disco em degraus (linhas de pixels centradas).
const disc = (cx: number, cy: number, widths: number[], fill: string) =>
  widths.map((w, i) => px(cx - w / 2, cy - widths.length / 2 + i, w, 1, fill)).join('');
// Letras viram pixels: cada linha é uma fileira; o ponto é vazio.
const sprite = (x0: number, y0: number, rows: string[], palette: Record<string, string>) => {
  const out: string[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      let end = x + 1;
      while (end < row.length && row[end] === row[x]) end += 1;
      const fill = palette[row[x]];
      if (fill) out.push(px(x0 + x, y0 + y, end - x, 1, fill));
      x = end;
    }
  });
  return out.join('');
};

// Verão: o mar turquesa com as ondinhas, a moldura de toalha de praia e o sol no meio.
const SUMMER_BACK = (() => {
  const waves: string[] = [];
  [4, 7, 20, 23].forEach((y) => {
    for (let x = 2; x < 18; x += 1) waves.push(px(x, y + (x % 4 < 2 ? 0 : 1), 1, 1, '#8DE6EC'));
  });
  return pixelSvg(
    20,
    28,
    px(0, 0, 20, 28, '#FFF4D6') +
      px(1, 1, 18, 26, '#FF7A59') +
      px(2, 2, 16, 24, '#18AFC2') +
      px(2, 14, 16, 12, '#1297AD') +
      waves.join('') +
      // os raios e o sol
      px(9, 8, 2, 1, '#FFB23E') + px(9, 19, 2, 1, '#FFB23E') + px(4, 13, 1, 2, '#FFB23E') + px(15, 13, 1, 2, '#FFB23E') +
      px(5, 9, 1, 1, '#FFB23E') + px(14, 9, 1, 1, '#FFB23E') + px(5, 18, 1, 1, '#FFB23E') + px(14, 18, 1, 1, '#FFB23E') +
      disc(10, 14, [4, 6, 8, 8, 8, 8, 6, 4], '#F59A1E') +
      disc(10, 14, [2, 4, 6, 6, 4, 2], '#FFD84A') +
      px(8, 12, 2, 1, '#FFF3B0'),
  );
})();

// Bloody Mary: o preto do porão, o sangue escorrendo de cima e a caveira no meio.
const HORROR_BACK = pixelSvg(
  20,
  28,
  px(0, 0, 20, 28, '#0E0406') +
    px(1, 1, 18, 26, '#7A0E12') +
    px(2, 2, 16, 24, '#1A0709') +
    // o sangue que escorre da moldura
    px(2, 2, 16, 2, '#B3121A') +
    px(3, 4, 2, 4, '#B3121A') + px(3, 8, 1, 2, '#B3121A') +
    px(7, 4, 1, 2, '#B3121A') +
    px(9, 4, 2, 5, '#B3121A') + px(10, 9, 1, 1, '#B3121A') +
    px(13, 4, 1, 3, '#B3121A') +
    px(15, 4, 2, 3, '#B3121A') + px(16, 7, 1, 2, '#B3121A') +
    px(4, 3, 3, 1, '#E0343C') + px(11, 3, 2, 1, '#E0343C') +
    sprite(6, 12, ['..WWWW..', '.WWWWWW.', 'WWWWWWWW', 'WKKWWKKW', 'WKKWWKKW', 'WWWKKWWW', '.WWWWWW.', '.WKWKWK.'], { W: '#EFE6D8', K: '#1A0709' }) +
    // a poça embaixo
    px(6, 23, 8, 1, '#7A0E12') + px(5, 24, 10, 2, '#B3121A') + px(7, 24, 3, 1, '#E0343C'),
);

const DECKS: Record<string, DeckLook> = {
  'deck-classico': {
    id: 'deck-classico',
    back: { backgroundColor: '#141B5C', backgroundImage: svgUri(CLASSIC_SVG), backgroundSize: 'cover', backgroundPosition: 'center' },
    edge: '#F4C454',
    base: '#141B5C',
  },
  'deck-verao': {
    id: 'deck-verao',
    back: { backgroundColor: '#18AFC2', backgroundImage: svgUri(SUMMER_BACK), backgroundSize: 'cover', backgroundPosition: 'center', imageRendering: 'pixelated' },
    edge: '#FFF4D6',
    base: '#18AFC2',
  },
  'deck-bloody-mary': {
    id: 'deck-bloody-mary',
    back: { backgroundColor: '#1A0709', backgroundImage: svgUri(HORROR_BACK), backgroundSize: 'cover', backgroundPosition: 'center', imageRendering: 'pixelated' },
    edge: '#B3121A',
    base: '#1A0709',
  },
};

// Grão do pano: ruído fino em preto translúcido (some no celular, aparece
// no computador como textura de feltro).
const GRAIN = svgUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'>
  <filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/>
  <feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .3 0'/></filter>
  <rect width='100%' height='100%' filter='url(#n)'/>
</svg>`);

const RIM: React.CSSProperties = {
  boxShadow: 'inset 0 0 0 1.5px #F4C454, inset 0 0 0 7px #2A1A12, inset 0 0 0 8px rgba(244,196,84,0.45), inset 0 14px 30px -12px rgba(0,0,0,0.55)',
};

// Verão (30/11/2026): a mesa é o mar raso, visto de cima. A luz desce em
// degraus (sem degradê liso, como nas cartas), as ondinhas se repetem num
// ladrilho de pixels e a borda é de madeira clara de deque.
const SUMMER_WAVES = svgUri(
  pixelSvg(
    24,
    12,
    // duas ondinhas curtas por ladrilho, desencontradas
    sprite(2, 2, ['..ww....', 'ww..ww..'], { w: '#46BCCB' }) + sprite(14, 8, ['..ww....', 'ww..ww..'], { w: '#46BCCB' }),
    'none',
  ),
);
const STARFISH = svgUri(
  pixelSvg(
    9,
    9,
    sprite(0, 0, ['....k....', '...kOk...', 'kkkkOkkkk', 'kOOOoOOOk', '.kOOoOOk.', '..kOoOk..', '.kOOkOOk.', '.kOk.kOk.', '.kk...kk.'], { O: '#FF7A45', o: '#FFB07A', k: '#96401C' }),
    'xMidYMid meet',
  ),
);
const SHELL = svgUri(
  pixelSvg(
    9,
    8,
    sprite(0, 0, ['..kkkkk..', '.kWwWwWk.', 'kWwWwWwWk', 'kWwWwWwWk', 'kWwWwWwWk', '.kWwWwWk.', '..kPPPk..', '...kkk...'], { W: '#FFF1DC', w: '#F4C9A8', P: '#F29E86', k: '#8A5A3C' }),
    'xMidYMid meet',
  ),
);

// Bloody Mary (30/11/2026): "sangue na mesa". O pano é o vinho quase preto do
// porão, a luz em degraus, e por cima as poças com as gotas espalhadas. As
// poças são sorteadas uma vez (semente fixa): sempre as mesmas.
const bloodSplat = (seed: number, n = 22): string => {
  let state = seed;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const grid = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const blob = (cx: number, cy: number, r: number, v: number) => {
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) grid[y][x] = Math.max(grid[y][x], v);
  };
  const c = n / 2;
  blob(c, c, n * 0.22, 2);
  for (let i = 0; i < 5; i += 1) {
    const a = rnd() * Math.PI * 2;
    const d = n * (0.14 + rnd() * 0.1);
    blob(c + Math.cos(a) * d, c + Math.sin(a) * d, n * (0.09 + rnd() * 0.07), 2);
  }
  blob(c - 1, c - 1, n * 0.11, 3);
  // as gotas que espirraram
  for (let i = 0; i < 9; i += 1) {
    const a = rnd() * Math.PI * 2;
    const d = n * (0.3 + rnd() * 0.17);
    blob(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.6 + rnd() * 1.0, 1);
  }
  const tone = ['', '#8E0E16', '#A8121B', '#6A0A10'];
  const rows = grid.map((row) => row.map((v) => 'abcd'[v]).join(''));
  return svgUri(pixelSvg(n, n, sprite(0, 0, rows, { b: tone[1], c: tone[2], d: tone[3] }) + px(c + 2, c - 4, 2, 1, '#D8323A') + px(c + 3, c - 3, 1, 1, '#D8323A'), 'xMidYMid meet'));
};
const BLOOD_A = bloodSplat(11);
const BLOOD_B = bloodSplat(29);
const BLOOD_C = bloodSplat(53, 14);

// A borda de sempre: couro com friso de ouro (SPEC §7.12).
const TABLES: Record<string, TableLook> = {
  'table-feltro-verde': {
    id: 'table-feltro-verde',
    kind: 'felt',
    felt: { backgroundColor: '#12513A', backgroundImage: `${GRAIN}, radial-gradient(120% 90% at 50% 38%, #1B6B4A 0%, #12513A 52%, #0A3326 100%)` },
    rim: RIM,
    textSoft: '#D9F2E4',
    base: '#12513A',
  },
  'table-verao': {
    id: 'table-verao',
    kind: 'felt',
    felt: {
      backgroundColor: '#0E6F82',
      backgroundImage: `${SUMMER_WAVES}, radial-gradient(120% 90% at 50% 38%, #168C9E 0 28%, #127E90 28% 50%, #0E6F82 50% 74%, #0A5C6E 74%)`,
      backgroundSize: '96px 48px, 100% 100%',
      imageRendering: 'pixelated',
    },
    rim: { boxShadow: 'inset 0 0 0 1.5px #FFF4D6, inset 0 0 0 7px #B98A4A, inset 0 0 0 8px rgba(255,244,214,0.5), inset 0 14px 30px -12px rgba(0,0,0,0.45)' },
    textSoft: '#E3FAFC',
    base: '#0E6F82',
    decor: {
      backgroundImage: `${STARFISH}, ${SHELL}`,
      backgroundRepeat: 'no-repeat',
      // o pano passa 14% da tela de cada lado: as peças ficam para dentro
      backgroundPosition: '21% 78%, 80% 27%',
      backgroundSize: '36px 36px, 27px 24px',
      imageRendering: 'pixelated',
      opacity: 0.9,
    },
  },
  'table-bloody-mary': {
    id: 'table-bloody-mary',
    // "velvet": as letras claras de cima do pano escuro (as mesmas do veludo do torneio)
    kind: 'velvet',
    felt: {
      backgroundColor: '#2A0B11',
      backgroundImage: `${GRAIN}, radial-gradient(120% 90% at 50% 38%, #4A1220 0 26%, #3A0F1A 26% 50%, #2A0B11 50% 76%, #17060A 76%)`,
    },
    rim: { boxShadow: 'inset 0 0 0 1.5px #B3121A, inset 0 0 0 7px #120608, inset 0 0 0 8px rgba(179,18,26,0.55), inset 0 14px 30px -12px rgba(0,0,0,0.6)' },
    textSoft: '#F6DCE2',
    base: '#2A0B11',
    decor: {
      backgroundImage: `${BLOOD_A}, ${BLOOD_B}, ${BLOOD_C}, ${BLOOD_C}`,
      backgroundRepeat: 'no-repeat',
      backgroundPosition: '17% 26%, 84% 80%, 33% 90%, 74% 16%',
      backgroundSize: '110px 110px, 132px 132px, 56px 56px, 42px 42px',
      imageRendering: 'pixelated',
      opacity: 0.92,
    },
  },
};

// A mesa do prêmio é sempre de veludo vinho (veredito Q7) — com as cartas
// clássicas. Com Verão ou Bloody Mary, o conjunto veste também a mesa do torneio.
const VELVET: TableLook = {
  id: 'velvet',
  kind: 'velvet',
  felt: {
    backgroundColor: '#5A1626',
    backgroundImage: `${GRAIN}, linear-gradient(115deg, rgba(255,255,255,0.07), transparent 38%), radial-gradient(120% 90% at 50% 38%, #7A2133 0%, #5A1626 52%, #2E0B14 100%)`,
  },
  rim: RIM,
  textSoft: '#F6DCE2',
  base: '#5A1626',
};

// O verso e o pano de cada conjunto.
const SET_LOOKS: Record<CardSetId, { deck: string; table: string }> = {
  classic: { deck: DEFAULT_DECK_ID, table: DEFAULT_TABLE_ID },
  summer: { deck: 'deck-verao', table: 'table-verao' },
  horror: { deck: 'deck-bloody-mary', table: 'table-bloody-mary' },
};

export const deckLook = (id?: string | null): DeckLook => DECKS[id || ''] ?? DECKS[DEFAULT_DECK_ID];
export const tableLookById = (id?: string | null): TableLook => TABLES[id || ''] ?? TABLES[DEFAULT_TABLE_ID];

// O verso e o pano de um conjunto, fora da mesa (a vitrine da Coleção).
export function setLooks(set: CardSetId): { deck: DeckLook; table: TableLook } {
  const look = SET_LOOKS[set] ?? SET_LOOKS.classic;
  return { deck: deckLook(look.deck), table: tableLookById(look.table) };
}

// O que a mesa pede: dado o conjunto de cartas em uso (profiles.card_style) e o
// modo, o verso e o pano. O treino é sempre o clássico (as três mãos ensinam
// com a mesa de sempre); o torneio com as cartas clássicas é de veludo.
export function pokerCosmetics(sel: { cardStyle?: string | null; mode?: PokerMode }): { set: CardSetId; deck: DeckLook; table: TableLook } {
  const mode = sel.mode ?? 'free';
  const set: CardSetId = mode === 'tutorial' ? 'classic' : cardSetOf(sel.cardStyle);
  const looks = setLooks(set);
  return { set, deck: looks.deck, table: set === 'classic' && mode === 'bounty' ? VELVET : looks.table };
}
