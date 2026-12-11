import { fishGrid, type FishGrid, type Species } from './fish';

// Os peixes do lago da Pipoqueira (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "Precisamos de mais peixes comuns raros e
// épicos tudo conectado com filmes" e "Mantenha o design atual [...] dos
// peixes que são pescados e vão nadar no aquário". Por isso estes treze nascem
// da mesma conta dos dois primeiros (fish.ts): um corpo em elipse, a cauda em
// leque, a luz por cima, a sombra por baixo e o contorno escuro em volta. O
// que muda de um para o outro é a cor, a proporção e uns poucos pontos a mais
// (a nadadeira, o bico, a isca de luz).
//
// Nenhum deles é personagem de filme: são as espécies de verdade. O filme
// aparece só como texto, no cartão do peixe (popcorn/species.ts).

export type LakeSpecies = 'gold' | 'flounder' | 'flying' | 'betta' | 'angel' | 'piranha' | 'catfish' | 'wrasse' | 'marlin' | 'angler' | 'shark' | 'orca' | 'whale';
export type AnySpecies = Species | LakeSpecies;

interface Spec {
  w: number;
  h: number;
  cx: number;
  cy: number;
  a: number;
  b: number;
  tail: number;
  // a cauda partida ao meio (os peixes de mar aberto e as baleias)
  fork?: boolean;
  out: string;
  // q: o ponto, onde ele cai no corpo (u: 0 na raiz da cauda, 1 no focinho) e se é borda
  paint: (q: { x: number; y: number; u: number; top: boolean; bottom: boolean; tail: boolean; s: Spec }) => string;
  // pontos fora do corpo: [x, y, cor]
  extra?: [number, number, string][];
}

type Q = Parameters<Spec['paint']>[0];

const EYE = '#0b0b0b';
const eyeAt = (q: Q, back = 3, up = 1) => q.x === q.s.w - back && q.y === q.s.cy - up;
const shade = (q: Q, top: string, mid: string, bottom: string) => (q.top ? top : q.bottom ? bottom : mid);

const SPECS: Record<LakeSpecies, Spec> = {
  // o peixinho-dourado: gordinho, a cauda em véu
  gold: {
    w: 13,
    h: 7,
    cx: 8,
    cy: 3,
    a: 4.6,
    b: 2.9,
    tail: 4,
    out: '#4a1f08',
    paint: (q) => {
      if (q.tail) return q.x < 2 ? '#ffd98a' : '#ffb53d';
      if (eyeAt(q)) return EYE;
      if (q.bottom && q.u > 0.3) return '#ffe0a3';
      return shade(q, '#ffc95a', '#f79a1c', '#d9730a');
    },
    extra: [
      [6, -1, '#ffb53d'],
      [7, -1, '#ffb53d'],
      [8, -1, '#f79a1c'],
      [7, 7, '#ffb53d'],
    ],
  },
  // o linguado: chato, cor de areia, os dois olhos do mesmo lado
  flounder: {
    w: 16,
    h: 5,
    cx: 9.5,
    cy: 2,
    a: 6.4,
    b: 2.2,
    tail: 3,
    out: '#3d2c14',
    paint: (q) => {
      if (q.tail) return '#b8935c';
      if ((q.x === q.s.w - 3 || q.x === q.s.w - 5) && q.y === 1) return EYE;
      if (!q.top && !q.bottom && (q.x * 3 + q.y * 5) % 7 === 0) return '#6e5330';
      return shade(q, '#d8b57c', '#b08a52', '#8c6a3a');
    },
    extra: [
      [6, -1, '#c9a26a'],
      [8, -1, '#c9a26a'],
      [10, -1, '#c9a26a'],
      [7, 5, '#9a7844'],
      [9, 5, '#9a7844'],
    ],
  },
  // o peixe-voador: fino, azul e prata, a "asa" aberta para trás
  flying: {
    w: 15,
    h: 5,
    cx: 9,
    cy: 2,
    a: 6,
    b: 2.1,
    tail: 3,
    fork: true,
    out: '#0f2146',
    paint: (q) => {
      if (q.tail) return '#3d68c9';
      if (eyeAt(q, 3, 0)) return EYE;
      return shade(q, '#3f6fd6', '#8fb8ee', '#eef5ff');
    },
    extra: [
      [9, -1, '#cfe3ff'],
      [8, -1, '#cfe3ff'],
      [7, -2, '#cfe3ff'],
      [6, -2, '#e8f2ff'],
      [5, -3, '#e8f2ff'],
      [4, -3, '#cfe3ff'],
      [8, 5, '#a9c8f2'],
      [7, 5, '#a9c8f2'],
    ],
  },
  // o betta: corpo pequeno, véus enormes
  betta: {
    w: 13,
    h: 7,
    cx: 9,
    cy: 3,
    a: 3.8,
    b: 2.3,
    tail: 6,
    out: '#2a0a24',
    paint: (q) => {
      if (q.tail) return (q.x + q.y) % 2 === 0 ? '#7a3fe0' : '#5326b0';
      if (eyeAt(q)) return EYE;
      return shade(q, '#e0456f', '#b01c48', '#7a0f30');
    },
    extra: [
      [6, -1, '#7a3fe0'],
      [7, -1, '#9a5cf0'],
      [8, -1, '#7a3fe0'],
      [9, -1, '#5326b0'],
      [7, -2, '#7a3fe0'],
      [8, -2, '#5326b0'],
      [6, 7, '#5326b0'],
      [7, 7, '#7a3fe0'],
      [8, 7, '#9a5cf0'],
      [9, 7, '#7a3fe0'],
      [7, 8, '#5326b0'],
      [8, 8, '#7a3fe0'],
    ],
  },
  // o acará-bandeira: alto, prateado, de listras pretas e nadadeiras em ponta
  angel: {
    w: 11,
    h: 9,
    cx: 6.4,
    cy: 4,
    a: 4,
    b: 4.2,
    tail: 2,
    out: '#14181f',
    paint: (q) => {
      if (q.tail) return '#cfd8de';
      if (eyeAt(q, 3, 1)) return EYE;
      if (Math.abs(q.u - 0.3) < 0.06 || Math.abs(q.u - 0.62) < 0.06) return '#20242c';
      return shade(q, '#f8fbfd', '#dfe6ea', '#b4c0c8');
    },
    extra: [
      [5, -1, '#dfe6ea'],
      [4, -2, '#cfd8de'],
      [3, -3, '#cfd8de'],
      [5, 9, '#dfe6ea'],
      [4, 10, '#cfd8de'],
      [3, 11, '#cfd8de'],
      [6, 9, '#b4c0c8'],
    ],
  },
  // a piranha: redonda, prata por cima, a barriga vermelha, o dente à mostra
  piranha: {
    w: 12,
    h: 8,
    cx: 7.2,
    cy: 4,
    a: 4.4,
    b: 3.6,
    tail: 3,
    out: '#1c1210',
    paint: (q) => {
      if (q.tail) return '#5d6a74';
      if (eyeAt(q, 3, 1)) return '#e03a2a';
      if (q.x === q.s.w - 1 && q.y === q.s.cy + 1) return '#ffffff';
      if (q.y >= q.s.cy + 2 || (q.bottom && q.u > 0.2)) return q.bottom ? '#a82418' : '#d8402c';
      return shade(q, '#c5d0d8', '#93a1ab', '#93a1ab');
    },
    extra: [
      [6, -1, '#5d6a74'],
      [7, -1, '#5d6a74'],
    ],
  },
  // o bagre: comprido, verde-oliva, os bigodes para a frente
  catfish: {
    w: 18,
    h: 6,
    cx: 10.5,
    cy: 2,
    a: 7.4,
    b: 2.6,
    tail: 3,
    out: '#161c10',
    paint: (q) => {
      if (q.tail) return '#4c5a3c';
      if (eyeAt(q, 3, 1)) return EYE;
      if (q.bottom || q.y > q.s.cy + 1) return '#d6d2b0';
      return shade(q, '#7f9066', '#63744c', '#63744c');
    },
    extra: [
      [18, 3, '#262e1a'],
      [19, 4, '#262e1a'],
      [17, 5, '#262e1a'],
      [18, 6, '#262e1a'],
      [9, -1, '#4c5a3c'],
      [10, -1, '#4c5a3c'],
    ],
  },
  // o bodião-limpador: azul-claro, a faixa preta que engrossa para a cauda
  wrasse: {
    w: 16,
    h: 5,
    cx: 9.6,
    cy: 2,
    a: 6.6,
    b: 2.2,
    tail: 3,
    out: '#081426',
    paint: (q) => {
      if (q.tail) return q.y === q.s.cy ? '#0d1626' : '#49b6ff';
      if (eyeAt(q, 3, 0)) return '#ffffff';
      if (q.y === q.s.cy || (q.u < 0.4 && q.y === q.s.cy + 1 && !q.bottom)) return '#0d1626';
      if (q.u > 0.72) return q.top ? '#fff6c0' : '#ffe98a';
      return shade(q, '#9be0ff', '#49b6ff', '#2f8fe0');
    },
  },
  // o marlim: o bico, a vela nas costas, a cauda em foice
  marlin: {
    w: 20,
    h: 7,
    cx: 11.5,
    cy: 3,
    a: 8.2,
    b: 2.9,
    tail: 4,
    fork: true,
    out: '#0a1230',
    paint: (q) => {
      if (q.tail) return '#1b2f78';
      if (eyeAt(q, 3, 0)) return EYE;
      if (q.y > q.s.cy) return q.bottom ? '#b9c9dc' : '#e6eef7';
      return shade(q, '#2d4fb0', '#2343a0', '#e6eef7');
    },
    extra: [
      [20, 3, '#27376a'],
      [21, 3, '#27376a'],
      [22, 3, '#27376a'],
      [23, 3, '#27376a'],
      [8, -1, '#16296a'],
      [9, -1, '#16296a'],
      [10, -1, '#16296a'],
      [11, -1, '#16296a'],
      [12, -1, '#16296a'],
      [13, -1, '#16296a'],
      [9, -2, '#16296a'],
      [10, -2, '#1f3a8a'],
      [11, -2, '#16296a'],
      [12, -2, '#16296a'],
      [10, -3, '#16296a'],
      [11, -3, '#16296a'],
      [12, 7, '#b9c9dc'],
    ],
  },
  // o peixe-pescador do fundo: escuro, a boca cheia de dentes, a luz na ponta da vara
  angler: {
    w: 13,
    h: 9,
    cx: 7.6,
    cy: 4,
    a: 5,
    b: 4.1,
    tail: 3,
    out: '#0c070e',
    paint: (q) => {
      if (q.tail) return '#30222f';
      if (eyeAt(q, 4, 2)) return '#bfe9ff';
      if (q.u > 0.72 && q.y === q.s.cy + 1) return (q.x + 1) % 2 === 0 ? '#f4f0e0' : '#1a0f18';
      if (q.u > 0.72 && q.y === q.s.cy + 2) return '#1a0f18';
      return shade(q, '#5c4762', '#3b2a3c', '#241824');
    },
    extra: [
      [10, -1, '#6f5c72'],
      [11, -2, '#6f5c72'],
      [12, -3, '#6f5c72'],
      [13, -3, '#6f5c72'],
      [14, -2, '#fff6a0'],
      [14, -1, '#ffe14a'],
    ],
  },
  // o tubarão-branco de bolso: cinza por cima, branco por baixo, a barbatana
  shark: {
    w: 20,
    h: 7,
    cx: 11.5,
    cy: 3,
    a: 8.2,
    b: 3,
    tail: 4,
    fork: true,
    out: '#141a20',
    paint: (q) => {
      if (q.tail) return '#5f6d7a';
      if (eyeAt(q, 4, 1)) return EYE;
      if (q.y > q.s.cy + 1 || (q.y > q.s.cy && q.u > 0.25)) return q.bottom ? '#d5dde4' : '#f4f7f9';
      if (q.u > 0.62 && q.u < 0.7 && q.y >= q.s.cy - 1) return '#4c5863';
      return shade(q, '#93a2af', '#75838f', '#f4f7f9');
    },
    extra: [
      [10, -1, '#5f6d7a'],
      [11, -1, '#75838f'],
      [12, -1, '#5f6d7a'],
      [11, -2, '#5f6d7a'],
      [12, -2, '#5f6d7a'],
      [12, -3, '#5f6d7a'],
      [0, -1, '#5f6d7a'],
      [1, -1, '#5f6d7a'],
      [12, 7, '#75838f'],
      [13, 7, '#75838f'],
    ],
  },
  // a orca nanica: preta, a barriga e a mancha do olho brancas, a barbatana alta
  orca: {
    w: 20,
    h: 8,
    cx: 11.5,
    cy: 4,
    a: 8.2,
    b: 3.6,
    tail: 4,
    fork: true,
    out: '#05070a',
    paint: (q) => {
      if (q.tail) return '#14161c';
      if (q.x === q.s.w - 3 && q.y === q.s.cy) return '#3a4250';
      if ((q.x === q.s.w - 5 || q.x === q.s.w - 6) && q.y === q.s.cy - 1) return '#f6f8fa';
      if (q.y > q.s.cy + 1 && q.u > 0.2) return q.bottom ? '#cfd6dc' : '#f6f8fa';
      if (q.y === q.s.cy + 1 && q.u > 0.55) return '#f6f8fa';
      if (q.u > 0.36 && q.u < 0.48 && q.y === q.s.cy - 2) return '#59616e';
      return shade(q, '#2a2e38', '#14161c', '#14161c');
    },
    extra: [
      [10, -1, '#14161c'],
      [11, -1, '#14161c'],
      [12, -1, '#14161c'],
      [10, -2, '#14161c'],
      [11, -2, '#2a2e38'],
      [10, -3, '#14161c'],
      [10, -4, '#14161c'],
      [13, 8, '#14161c'],
      [14, 8, '#14161c'],
    ],
  },
  // o cachalote nanico: a cabeça quadrada, a boca fina lá embaixo
  whale: {
    w: 22,
    h: 9,
    cx: 13.5,
    cy: 4,
    a: 8.4,
    b: 4.3,
    tail: 5,
    fork: true,
    out: '#0c1218',
    paint: (q) => {
      if (q.tail) return '#3c4a5c';
      if (q.x === q.s.w - 5 && q.y === q.s.cy + 1) return EYE;
      if (q.u > 0.6 && q.y === q.s.cy + 3) return '#d9e0e8';
      if (!q.top && !q.bottom && q.u < 0.6 && (q.x + q.y * 2) % 6 === 0) return '#4e5d70';
      return shade(q, '#8496ab', '#5b6c80', '#3c4a5c');
    },
    extra: [
      // a testa reta do cachalote (enche os cantos da elipse)
      [19, 1, '#8496ab'],
      [20, 1, '#8496ab'],
      [20, 2, '#5b6c80'],
      [21, 2, '#8496ab'],
      [21, 3, '#5b6c80'],
      [21, 4, '#5b6c80'],
      [21, 5, '#5b6c80'],
      [20, 6, '#5b6c80'],
      [21, 6, '#3c4a5c'],
      [20, 7, '#3c4a5c'],
      [0, -1, '#3c4a5c'],
      [1, -1, '#3c4a5c'],
      [0, 9, '#3c4a5c'],
      [1, 9, '#3c4a5c'],
    ],
  },
};

function inside(s: Spec, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return false;
  if (x < s.tail) {
    if (s.fork && y === s.cy && x < s.tail - 2) return false;
    const spread = s.tail - x;
    return Math.abs(y - s.cy) <= Math.min(s.cy, spread + (s.h > 6 ? 0.5 : 0));
  }
  const dx = (x - s.cx) / s.a;
  const dy = (y - s.cy) / s.b;
  return dx * dx + dy * dy <= 1;
}

function bodyColor(s: Spec, x: number, y: number): string | null {
  if (!inside(s, x, y)) return null;
  return s.paint({ x, y, u: (x - s.tail) / (s.w - s.tail), top: !inside(s, x, y - 1), bottom: !inside(s, x, y + 1), tail: x < s.tail, s });
}

// 11/12/2026 (Bruno: "Cresce e vale mais"): o mesmo peixe em três tamanhos
// (0 filhote, 1 adulto, 2 gigante). A conta continua a mesma: só a elipse, a
// cauda e os pontos de fora crescem ou encolhem, e o contorno segue com um
// ponto. Assim o desenho muda de tamanho sem borrar.
export type FishSize = 0 | 1 | 2;
const SIZE_K = [0.7, 1, 1.35] as const;
function sized(s: Spec, k: number): Spec {
  if (k === 1) return s;
  // cada ponto de fora vira o bloco que ele cobre na escala nova
  const extra: [number, number, string][] = [];
  for (const [x, y, col] of s.extra ?? []) {
    const x0 = Math.floor(x * k);
    const y0 = Math.floor(y * k);
    const x1 = k > 1 ? Math.max(x0, Math.ceil((x + 1) * k) - 1) : x0;
    const y1 = k > 1 ? Math.max(y0, Math.ceil((y + 1) * k) - 1) : y0;
    for (let yy = y0; yy <= y1; yy += 1) for (let xx = x0; xx <= x1; xx += 1) if (!extra.some((e) => e[0] === xx && e[1] === yy)) extra.push([xx, yy, col]);
  }
  return {
    ...s,
    w: Math.max(7, Math.round(s.w * k)),
    h: Math.max(4, Math.round(s.h * k)),
    cx: s.cx * k,
    cy: Math.max(1, Math.round(s.cy * k)),
    a: s.a * k,
    b: s.b * k,
    tail: Math.max(2, Math.round(s.tail * k)),
    extra,
  };
}

function lakeGrid(sp: LakeSpecies, frame: number, size: FishSize = 1): FishGrid {
  const s = sized(SPECS[sp], SIZE_K[size]);
  const extra = s.extra ?? [];
  const xs = extra.map((e) => e[0]);
  const ys = extra.map((e) => e[1]);
  const x0 = Math.min(0, ...xs) - 1;
  const y0 = Math.min(0, ...ys) - 1;
  const x1 = Math.max(s.w - 1, ...xs) + 1;
  const y1 = Math.max(s.h - 1, ...ys) + 1 + (frame === 1 ? 1 : 0);
  // frame 1 = a cauda batida (um ponto para baixo), como em fish.ts
  const at = (x: number, y: number): string | null => {
    const shift = x < s.tail && frame === 1 ? 1 : 0;
    const hit = extra.find((e) => e[0] === x && e[1] + (e[0] < s.tail ? shift : 0) === y);
    if (hit) return hit[2];
    return shift ? (bodyColor(s, x, y - 1) ?? (x === s.tail - 1 ? bodyColor(s, x, y) : null)) : bodyColor(s, x, y);
  };
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const cells: (string | null)[] = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const col = at(x, y);
      if (col) cells.push(col);
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) cells.push(s.out);
      else cells.push(null);
    }
  }
  return { w, h, cells };
}

const cache = new Map<string, FishGrid>();
export const isLakeSpecies = (sp: string): sp is LakeSpecies => sp in SPECS;

// A grade de qualquer peixe, virado para a direita. Os dois de sempre
// (palhaço e cirurgião) continuam vindo de fish.ts, intocados.
// Com `size` (11/12/2026), o tamanho do aquário manda; sem ele, `young` (o kit de antes).
export function anyFishGrid(sp: AnySpecies, young: boolean, frame = 0, size?: FishSize): FishGrid {
  if (!isLakeSpecies(sp)) return size === undefined ? fishGrid(sp, young, frame) : fishGrid(sp, size === 0, frame, size === 2);
  const key = `${sp}${frame}${size ?? 1}`;
  let grid = cache.get(key);
  if (!grid) {
    grid = lakeGrid(sp, frame, size ?? 1);
    cache.set(key, grid);
  }
  return grid;
}

// Como cada um nada no aquário: o passo (pontos por segundo) e a faixa de
// altura em que prefere ficar (0 = a superfície, 1 = a areia).
export const SWIM: Record<AnySpecies, { speed: number; band: [number, number] }> = {
  clown: { speed: 11, band: [0, 1] },
  tang: { speed: 17, band: [0.1, 0.9] },
  gold: { speed: 10, band: [0.15, 0.8] },
  flounder: { speed: 7, band: [0.88, 1] },
  flying: { speed: 20, band: [0, 0.3] },
  betta: { speed: 8, band: [0.1, 0.6] },
  angel: { speed: 9, band: [0.2, 0.75] },
  piranha: { speed: 16, band: [0.2, 0.8] },
  catfish: { speed: 8, band: [0.8, 1] },
  wrasse: { speed: 18, band: [0.3, 0.95] },
  marlin: { speed: 24, band: [0.05, 0.5] },
  angler: { speed: 6, band: [0.7, 1] },
  shark: { speed: 19, band: [0.15, 0.7] },
  orca: { speed: 15, band: [0.05, 0.55] },
  whale: { speed: 9, band: [0.3, 0.8] },
};

// A grade num canvas (para os cartões do modal e o aquário do estúdio).
export function fishCanvas(sp: AnySpecies, frame = 0, size: FishSize = 1): HTMLCanvasElement {
  const g = anyFishGrid(sp, size === 0, frame, size);
  const c = document.createElement('canvas');
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext('2d');
  if (ctx) {
    g.cells.forEach((col, i) => {
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
    });
  }
  return c;
}
