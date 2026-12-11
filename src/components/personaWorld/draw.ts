import { MOOD_BY_LETTER, showLetter } from '../../lib/moods';
import { MIST, NIGHT, PAPER, VELVET } from '../../lib/oracleTheme';
import { LETTERS, type PersonaWorld, type WorldState, type WorldTitle } from '../../lib/personaWorld';
import { GLOW_SOFT, glowAlphas, glowOf, paintGlow, type Glow } from './glow';
import { COBRA_RIFLE, hasCobraItem } from './cobraItems';
import { pokeFrame } from './pixel';
import {
  arrangeTargets,
  drawLounge,
  frogHome,
  hasPet,
  isBigRoom,
  itemPortrait,
  looksKey,
  loungeSpots,
  NO_EXTRAS,
  paintFrog,
  paintLounge,
  pickAt,
  PROJECTOR_LENS,
  solidRect,
  studioLayout,
  type Arranging,
  type ArrangeTargets,
  type ItemId,
  type Kit,
  type Rect,
  type Spot,
  type SpotKind,
  type StudioExtras,
} from './studio';

// O desenho da Persona viva (13/11/2026): a cabine de projeção isométrica em
// pixel art e a mariposa. Tudo é desenhado num canvas pequeno (160 × 142) e
// ampliado pelo CSS em escala inteira, com image-rendering: pixelated — a
// cara da era do Habbo Hotel que o Bruno pediu, sem imagem pronta nem 3D pago.
//
// Cada coisa da cena nasce de um dado de quem avaliou:
//   • estante (parede direita): as nove prateleiras, na ordem das letras. Cada
//     peça é um filme (até 30/11/2026 chamávamos de "lata"; o Bruno: "são
//     filmes"). Na cor da prateleira = 1 filme; no tom claro dela = 10; no tom
//     escuro, com a faixa clara = 100 (filmTones; até 30/11/2026 as de 10 e de
//     100 eram douradas). A cor só diz QUANTOS são: a tampa dourada de nota
//     9 ou 10 saiu em 01/12/2026. As três prateleiras do código ficam acesas;
//   • tela (parede esquerda): a capa do filme da Persona (reduzida a 38 × 29
//     pixels; sem imagem, um vulto);
//   • néon: as três letras do código;
//   • quadros da parede: os 4 últimos pôsteres que a pessoa ganhou no Poster
//     Jackpot (a imagem de verdade, reduzida), com a moldura na cor da
//     raridade. Sem nenhum, a parede fica vazia. Até 14/11/2026 à tarde eram
//     os títulos de nota 10;
//   • caixa de arquivo: os títulos de fora das prateleiras;
//   • cores da sala: as do trio (parede = a mais forte, chão = a segunda);
//   • mobília: um móvel por nível do estúdio (projetor, poltrona, tapete,
//     abajur, pipoqueira, planta, cortina, cadeira de diretor, tela grande,
//     letreiro). Até 15/11/2026 era um por bitola. Os que ficam no chão são
//     objetos com lugar (studio.ts);
//   • mariposa: o formato da asa vem da prateleira mais forte; as faixas, das
//     fatias de cada humor nos últimos 30 títulos; cada olho é um título de
//     nota 9 ou 10; a ponta das antenas tem a cor da terceira prateleira.
// Antes de a Persona nascer: um ovo (nada avaliado) ou uma lagarta com um gomo
// por título de prateleira.

type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export const GOLD = '#F4C454';

// Os tons de um filme na estante (30/11/2026), do pé para a tampa: 1 filme é
// a cor da prateleira; 10 filmes, o tom claro dela; 100, o tom escuro com a
// faixa clara no meio. A legenda do guia usa os mesmos.
export type FilmSize = 'one' | 'ten' | 'hundred';
export const filmTones = (color: string, size: FilmSize): { lid: string; body: string; base: string } =>
  size === 'hundred'
    ? { lid: dark(color, 0.45), body: light(color, 0.7), base: dark(color, 0.62) }
    : size === 'ten'
      ? { lid: light(color, 0.85), body: light(color, 0.55), base: color }
      : { lid: light(color, 0.4), body: color, base: dark(color, 0.35) };
// o escuro em volta da cena e da mariposa de perto (o fundo do palco)
export const STAGE_BG = '#0D0919';
// uma nota por extenso: 9, 8.5
export const fmtRating = (rating: number): string => (Number.isInteger(rating) ? String(rating) : rating.toFixed(1));
// 14/11/2026 (o estúdio): a cabine ficou mais comprida para a direita, de
// 6 × 6 para 9 × 6 ladrilhos, para caber a sala de estar (studio.ts): a
// máquina do Jackpot, a mesa de pôquer, a estante do guia e os
// lugares marcados no chão. A parte do cinema não saiu do lugar.
//
// 11/12/2026 (Bruno: "500 estúdio maior"): no nível 9 o chão passa de 9 × 6
// para 11 × 7 ladrilhos (duas colunas a mais para a direita e uma fileira a
// mais na frente), e a cena cresce de 180 × 158 para 216 × 176 pixels. O canto
// de trás da sala (x = 0, y = 0) é o mesmo: a estante, a tela, os pôsteres e
// os móveis ficam onde estavam; a sala ganha chão, parede e lugares novos
// (studio.ts). As medidas abaixo são as da sala que está sendo desenhada:
// cada função daqui que desenha ou mede (drawRoom, paintFrame, studioSpots...)
// acerta a sala antes (setRoom), e o desenho todo é síncrono.
const OY = 62;
const HW = 12;
const HH = 6;
const WALL = 56;
export interface RoomSize {
  // o tamanho da cena em pixels
  w: number;
  h: number;
  // ladrilhos ao longo da parede da direita (x) e da parede da esquerda (y)
  nx: number;
  ny: number;
  // onde fica, na cena, o canto de trás da sala
  cx: number;
}
const roomOfTiles = (nx: number, ny: number): RoomSize => ({ w: (nx + ny) * HW, h: OY + (nx + ny) * HH + 6, nx, ny, cx: ny * HW });
const SMALL_ROOM = roomOfTiles(9, 6);
const BIG_ROOM = roomOfTiles(11, 7);
// a sala de quem está neste estágio (o estúdio maior chega no nível 9)
export const roomSize = (st: Pick<WorldState, 'stage'>): RoomSize => (isBigRoom(st.stage) ? BIG_ROOM : SMALL_ROOM);
// A escala da cena numa largura (em px de CSS). Inteira sempre que dá (o
// pixel fica do mesmo tamanho). De 316 a 359 px a cena de 180 px ainda fica em
// 2× (as pontas das paredes passam da borda e são cortadas). Fora isso, onde
// caberia só 1× e a tela tem pixels de sobra (celular, 2× ou 3×), a escala
// quebrada que enche a largura: cada pixel da cena vira 3 ou 4 da tela, e a
// diferença não se vê (11/12/2026, para o estúdio maior caber no celular).
export const sceneScale = (width: number, roomW: number, max: number): number => {
  const whole = Math.floor(width / roomW);
  if (whole >= 2) return Math.min(max, whole);
  if (width + 44 >= roomW * 2) return Math.min(max, 2);
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const fit = Math.floor((width / roomW) * 100) / 100;
  return fit > 1 && fit * dpr >= 2.5 ? fit : 1;
};
let RW = SMALL_ROOM.w;
let RH = SMALL_ROOM.h;
let CX = SMALL_ROOM.cx;
let NX = SMALL_ROOM.nx;
let NY = SMALL_ROOM.ny;
let WALL_R = NX * HW;
let WALL_L = NY * HW;
const setRoom = (st: Pick<WorldState, 'stage'>) => {
  const room = roomSize(st);
  RW = room.w;
  RH = room.h;
  CX = room.cx;
  NX = room.nx;
  NY = room.ny;
  WALL_R = NX * HW;
  WALL_L = NY * HW;
};
const EDGE = '#150E26';

// ---------- cor ----------
const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixCache = new Map<string, string>();
const mix = (a: string, b: string, t: number): string => {
  const key = `${a}${b}${t}`;
  const hit = mixCache.get(key);
  if (hit) return hit;
  const x = rgb(a);
  const y = rgb(b);
  const out = `#${[0, 1, 2]
    .map((i) => {
      const v = Math.max(0, Math.min(255, Math.round(x[i] + (y[i] - x[i]) * t)));
      return (v < 16 ? '0' : '') + v.toString(16);
    })
    .join('')}`;
  mixCache.set(key, out);
  return out;
};
const dark = (c: string, t: number) => mix(c, '#0A0616', t);
const light = (c: string, t: number) => mix(c, '#FFFFFF', t);
const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const moodColor = (letter: string | null | undefined): string => (letter && MOOD_BY_LETTER[letter]?.color) || MIST;

// ---------- primitivas ----------
const px = (ctx: Ctx, x: number, y: number, c: string, w = 1, h = 1) => {
  ctx.fillStyle = c;
  ctx.fillRect(x | 0, y | 0, w, h);
};
// polígono preenchido por varredura (sem suavização)
const poly = (ctx: Ctx, pts: Pt[], c: string) => {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  ctx.fillStyle = c;
  for (let y = y0; y <= y1; y += 1) {
    const xs: number[] = [];
    const yc = y + 0.5;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.round(xs[k]);
      const xb = Math.round(xs[k + 1]);
      if (xb > xa) ctx.fillRect(xa, y, xb - xa, 1);
    }
  }
};

const iso = (x: number, y: number, z = 0): Pt => [CX + (x - y) * HW, OY + (x + y) * HH - z];

type Side = 'L' | 'R';
// retângulo no plano da parede: u = distância do canto, v = altura a partir do chão
const wallRect = (ctx: Ctx, side: Side, u: number, v: number, w: number, h: number, c: string) => {
  ctx.fillStyle = c;
  for (let d = 0; d < w; d += 1) {
    const ux = u + d;
    const X = side === 'R' ? CX + ux : CX - 1 - ux;
    ctx.fillRect(X, OY + (ux >> 1) - v - h, 1, h);
  }
};
// uma imagem já reduzida (w × h pixels) pregada na parede, coluna a coluna
const wallImage = (ctx: Ctx, side: Side, u: number, v: number, image: HTMLCanvasElement) => {
  const w = image.width;
  const h = image.height;
  ctx.imageSmoothingEnabled = false;
  for (let d = 0; d < w; d += 1) {
    const ux = u + d;
    const X = side === 'R' ? CX + ux : CX - 1 - ux;
    // na parede esquerda o "u" cresce para a esquerda: a imagem entra espelhada no laço
    ctx.drawImage(image, side === 'R' ? d : w - 1 - d, 0, 1, h, X, OY + (ux >> 1) - v - h, 1, h);
  }
};
// caixa isométrica (x, y = canto de trás; w ao longo de x, d ao longo de y, h de altura)
const box = (ctx: Ctx, x: number, y: number, z: number, w: number, d: number, h: number, c: string) => {
  const A = iso(x, y, z + h);
  const B = iso(x + w, y, z + h);
  const C = iso(x + w, y + d, z + h);
  const D = iso(x, y + d, z + h);
  const C0 = iso(x + w, y + d, z);
  const D0 = iso(x, y + d, z);
  const B0 = iso(x + w, y, z);
  poly(ctx, [D, C, C0, D0], dark(c, 0.3));
  poly(ctx, [B, C, C0, B0], dark(c, 0.12));
  poly(ctx, [A, B, C, D], light(c, 0.16));
};

// As ferramentas daqui, para o desenho da sala de estar (studio.ts).
// 11/12/2026: o tamanho e o chão são os da sala que está sendo desenhada (setRoom)
const KIT: Kit = {
  iso,
  box,
  poly,
  px,
  mix,
  dark,
  light,
  moodColor,
  get size(): [number, number] {
    return [RW, RH];
  },
  get floor(): [number, number] {
    return [NX, NY];
  },
};
// a prévia dos móveis dos humores (a bancada dos desenhistas) desenha um objeto sozinho com elas
export const STUDIO_KIT: Kit = KIT;

const FONT5: Record<string, string[]> = {
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X'],
  X: ['X...X', '.X.X.', '..X..', '.X.X.', 'X...X'],
  P: ['XXXX.', 'X...X', 'XXXX.', 'X....', 'X....'],
  // 25/11/2026: o Sensorial aparece como "S" (a letra interna continua "P")
  S: ['.XXXX', 'X....', '.XXX.', '....X', 'XXXX.'],
  A: ['.XXX.', 'X...X', 'XXXXX', 'X...X', 'X...X'],
  C: ['.XXXX', 'X....', 'X....', 'X....', '.XXXX'],
  Z: ['XXXXX', '...X.', '..X..', '.X...', 'XXXXX'],
  R: ['XXXX.', 'X...X', 'XXXX.', 'X..X.', 'X...X'],
  F: ['XXXXX', 'X....', 'XXXX.', 'X....', 'X....'],
  L: ['X....', 'X....', 'X....', 'X....', 'XXXXX'],
};

// ---------- geometria que o desenho e o toque compartilham ----------
// Os estágios da cena em que cada coisa do cinema chega (estágio = nível + 1).
// 11/12/2026: os níveis novos (lib/personaWorld.ts): o tapete no 5, a cortina
// no 8, o letreiro no 11, o tapete persa no 13 e a tela grande no 14.
const STAGE_RUG = 6;
const STAGE_CURTAIN = 9;
const STAGE_MARQUEE = 12;
const STAGE_PERSIAN = 14;
const STAGE_BIG_SCREEN = 15;
// a área de imagem da tela (cresce com a "tela grande", nível 14)
const screenRect = (stage: number) => (stage >= STAGE_BIG_SCREEN ? { u: 5, v: 8, w: 43, h: 36 } : { u: 8, v: 13, w: 38, h: 29 });
export const SCREEN_SIZE = (stage: number): { w: number; h: number } => {
  const r = screenRect(stage);
  return { w: r.w, h: r.h };
};
// 11/12/2026 (Bruno: "ao invés de serem 4 pequenos, ser um do tamanho dos 4"):
// a parede tem um pôster grande (a imagem, 17 × 27, dentro da moldura de
// 19 × 29: o lugar dos quatro quadros de 9 × 13). Ele mostra os pôsteres que
// a pessoa favoritou na Coleção, um de cada vez (posterTurn, PersonaScene);
// sem nenhum, um espaço vazio com um coração e um "+".
export const POSTER_SIZE = { w: 17, h: 27 };
// no meio do pedaço da parede da esquerda que sobra depois da tela (no estúdio
// maior a parede é mais comprida e ele anda junto)
const posterFrame = () => ({ u: NY > SMALL_ROOM.ny ? 57 : 50, v: 10, w: POSTER_SIZE.w + 2, h: POSTER_SIZE.h + 2 });
// o coração do espaço vazio (13 × 11), de cima para baixo, com o "+" dentro
const HEART = ['..###...###..', '.#####.#####.', '######+######', '######+######', '####+++++####', '.#####+#####.', '..####+####..', '...#######...', '....#####....', '.....###.....', '......#......'];
// a moldura do quadro: a cor da raridade do pôster (as mesmas do Poster Jackpot)
const RARITY_FRAME: Record<string, string> = { common: '#D8D2C6', rare: '#5EA8FF', epic: '#C77DFF', legendary: '#FFC83D' };

// O rifle de parede (17/11/2026, noite): um dos móveis que a Cobra dá no
// pôquer (cobraItems.ts). Pedido do Bruno: "um rifle de parede (único objeto
// por enquanto a ficar fixo no spot único na parede que sobrou)". O pedaço
// livre é o da parede da direita, depois da estante das latas, acima da
// máquina do Jackpot e da estante do guia: o rifle fica deitado em dois
// ganchos de latão, com a coronha para o canto e o cano apontando para a
// estante. É o rifle de Tchekhov: se ele aparece na parede no primeiro ato,
// tem de disparar até o fim. Tocar dispara (ver paintRifle): sai uma
// bandeirinha da boca do cano, como nos desenhos animados, e ela volta.
// Em coordenadas da parede: u = distância do canto, v = altura do chão.
// 11/12/2026: no estúdio maior a parede da direita cresce e o rifle vai para o
// meio do pedaço novo que sobra depois da estante (u 84 em vez de 72)
const rifleU = () => (NX > SMALL_ROOM.nx ? 84 : 72);
const RIFLE_V = 39;
// cada peça: [du, dv, largura, altura, cor] (du a partir da boca do cano)
const RIFLE_PARTS: [number, number, number, number, string][] = [
  // os ganchos de latão, por baixo
  [8, -2, 1, 2, '#B8862B'],
  [8, -1, 1, 1, '#F4C454'],
  [25, -2, 1, 2, '#B8862B'],
  [25, -1, 1, 1, '#F4C454'],
  // o cano, com a luz por cima, e a mira
  [0, 4, 17, 1, '#2E3139'],
  [1, 5, 15, 1, '#6C7282'],
  [1, 6, 1, 1, '#2E3139'],
  // a telha de madeira por baixo do cano
  [6, 2, 10, 2, '#7A4A2A'],
  [6, 3, 10, 1, '#A8683A'],
  // a caixa da culatra, com o guarda-mato
  [16, 2, 5, 4, '#3A3E48'],
  [16, 5, 5, 1, '#8A90A0'],
  [17, 0, 1, 2, '#2E3139'],
  [19, 0, 1, 2, '#2E3139'],
  [18, 0, 1, 1, '#2E3139'],
  // o pescoço e a coronha, com a soleira escura no fim
  [21, 2, 2, 3, '#5A341E'],
  [23, 2, 3, 4, '#7A4A2A'],
  [26, 1, 5, 5, '#7A4A2A'],
  [23, 5, 8, 1, '#A8683A'],
  [26, 1, 5, 1, '#5A341E'],
  [31, 1, 1, 5, '#2A1A12'],
];
const drawRifle = (ctx: Ctx, solid?: string) => {
  const ru = rifleU();
  RIFLE_PARTS.forEach(([du, dv, w, h, c]) => wallRect(ctx, 'R', ru + du, RIFLE_V + dv, w, h, solid ?? c));
};
const rifleBox = (): [number, number, number, number] => [rifleU() - 1, RIFLE_V - 3, 34, 11];
// O disparo de Tchekhov: um sopro de fumaça na boca do cano, a haste que
// salta para fora com a bandeirinha vermelha (que tremula) e a volta.
function paintRifle(ctx: Ctx, f: number) {
  const mu = rifleU() - 1;
  const mv = RIFLE_V + 4;
  if (f <= 3) {
    // a fumaça
    const puff = ['rgba(243,234,211,0.85)', 'rgba(243,234,211,0.6)', 'rgba(243,234,211,0.35)', 'rgba(243,234,211,0.15)'][f];
    wallRect(ctx, 'R', mu - 2 - f, mv - 1, 2, 3, puff);
    wallRect(ctx, 'R', mu - 4 - f, mv + 1 + (f >> 1), 1, 1, puff);
  }
  // a haste sai (quadros 1 a 3), fica (até 15) e volta (16 a 19)
  const out = f < 1 ? 0 : f <= 3 ? f * 3 : f <= 15 ? 9 : f <= 19 ? 9 - (f - 15) * 2 : 0;
  if (out <= 0) return;
  wallRect(ctx, 'R', mu - out, mv, out, 1, '#BDB4D6');
  if (out < 7) return;
  // a bandeirinha pendurada na ponta da haste, tremulando
  const fu = mu - out - 6;
  const wave = (f >> 1) % 2;
  wallRect(ctx, 'R', fu, mv - 5, 6, 5, '#E5484D');
  wallRect(ctx, 'R', fu + wave, mv - 5, 1, 5, '#C2333A');
  wallRect(ctx, 'R', fu + 2, mv - 3, 2, 1, '#F3EAD3');
  wallRect(ctx, 'R', fu + 6, mv - 5, 1, 6, '#BDB4D6');
}
const shelfCell = (index: number) => ({ u: 6 + (index % 3) * 20, v: 4 + Math.floor((2 - Math.floor(index / 3)) * 15.5) });

// ---------- imagens de verdade (pôsteres e retrato), reduzidas a pixel ----------
// Recorta como object-fit: cover (com o ponto fx, fy no centro do recorte e um
// zoom opcional) e reduz por metades, para a miniatura sair limpa em vez de
// serrilhada.
export function shrinkCover(img: HTMLImageElement, w: number, h: number, fx = 0.5, fy = 0.5, zoom = 1): HTMLCanvasElement {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const scale = Math.max(w / W, h / H) * zoom;
  const sw = w / scale;
  const sh = h / scale;
  const sx = (W - sw) * fx;
  const sy = (H - sh) * fy;
  let cw = Math.max(w, Math.round(sw));
  let ch = Math.max(h, Math.round(sh));
  const make = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d') as Ctx;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    return { canvas, context };
  };
  let cur = make(cw, ch);
  cur.context.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
  while (cw > w || ch > h) {
    const nw = Math.max(w, Math.ceil(cw / 2));
    const nh = Math.max(h, Math.ceil(ch / 2));
    const next = make(nw, nh);
    next.context.drawImage(cur.canvas, 0, 0, cw, ch, 0, 0, nw, nh);
    cur = next;
    cw = nw;
    ch = nh;
  }
  return cur.canvas;
}

export interface SceneImages {
  // a capa do filme da Persona, já no tamanho da tela
  portrait: HTMLCanvasElement | null;
  // os pôsteres favoritos (17 × 27), na ordem de world.favPosters
  posters: (HTMLCanvasElement | null)[];
}
export const NO_IMAGES: SceneImages = { portrait: null, posters: [] };


// ---------- a cabine (a parte parada) ----------
// `arranging`: a pessoa está arrumando o estúdio (os lugares do chão acendem).
export function drawRoom(ctx: Ctx, st: WorldState, world: PersonaWorld, images: SceneImages = NO_IMAGES, extras: StudioExtras = NO_EXTRAS, arranging: Arranging | null = null) {
  setRoom(st);
  const t1 = st.hasTrio ? moodColor(st.trio[0]) : '#6B5FA0';
  const t2 = st.hasTrio ? moodColor(st.trio[1]) : '#5A5390';
  const t3 = st.hasTrio ? moodColor(st.trio[2]) : '#8B7FC0';
  const wallR = mix(t1, VELVET, 0.8);
  const wallL = dark(wallR, 0.22);
  const floorA = mix(t2, NIGHT, 0.74);
  const floorB = dark(floorA, 0.14);
  ctx.clearRect(0, 0, RW, RH);

  // paredes, rodapé, friso e listras discretas do papel de parede
  wallRect(ctx, 'R', 0, 0, WALL_R, WALL, wallR);
  wallRect(ctx, 'L', 0, 0, WALL_L, WALL, wallL);
  wallRect(ctx, 'R', 0, WALL - 1, WALL_R, 1, light(wallR, 0.22));
  wallRect(ctx, 'L', 0, WALL - 1, WALL_L, 1, light(wallL, 0.18));
  wallRect(ctx, 'R', 0, 0, WALL_R, 2, dark(wallR, 0.3));
  wallRect(ctx, 'L', 0, 0, WALL_L, 2, dark(wallL, 0.3));
  for (let s = 5; s < WALL_R; s += 6) wallRect(ctx, 'R', s, 2, 1, WALL - 3, light(wallR, 0.05));
  for (let s = 5; s < WALL_L; s += 6) wallRect(ctx, 'L', s, 2, 1, WALL - 3, light(wallL, 0.04));
  px(ctx, CX - 1, OY - WALL, dark(wallL, 0.4), 2, WALL);

  // chão xadrez, pixel a pixel
  for (let py = OY; py < OY + (NX + NY) * HH + 1; py += 1) {
    for (let qx = CX - WALL_L; qx < CX + WALL_R; qx += 1) {
      const dx = qx + 0.5 - CX;
      const dy = py + 0.5 - OY;
      const fx = (dx / HW + dy / HH) / 2;
      const fy = (dy / HH - dx / HW) / 2;
      if (fx >= 0 && fx < NX && fy >= 0 && fy < NY) px(ctx, qx, py, (Math.floor(fx) + Math.floor(fy)) % 2 ? floorA : floorB);
    }
  }
  // a borda da frente do chão: a da esquerda (ao longo de x) e a da direita (ao longo de y)
  for (let ex = 0; ex < WALL_R; ex += 1) px(ctx, CX - WALL_L + ex, OY + NY * HH + (ex >> 1) + 1, dark(floorB, 0.45), 1, 3);
  for (let ex = 0; ex < WALL_L; ex += 1) px(ctx, CX + WALL_R - 1 - ex, OY + NX * HH + (ex >> 1) + 1, dark(floorB, 0.3), 1, 3);

  // ---- parede direita: a estante das nove prateleiras (3 × 3, na ordem das letras) ----
  wallRect(ctx, 'R', 5, 3, 62, 48, '#3A2A4A');
  LETTERS.forEach((letter, m) => {
    const { u: u0, v: v0 } = shelfCell(m);
    const c = moodColor(letter);
    const inTrio = st.hasTrio && st.trio.includes(letter);
    wallRect(ctx, 'R', u0, v0, 19, 14, inTrio ? mix(c, NIGHT, 0.72) : '#191128');
    if (inTrio) {
      wallRect(ctx, 'R', u0, v0 + 13, 19, 1, c);
      wallRect(ctx, 'R', u0, v0, 1, 14, c);
      wallRect(ctx, 'R', u0 + 18, v0, 1, 14, c);
    }
    wallRect(ctx, 'R', u0, v0, 19, 1, '#57406B');
    wallRect(ctx, 'R', u0, v0 + 12, 2, 2, c);
    const n = st.films[letter] ?? 0;
    const hundreds = Math.floor(n / 100);
    const tens = Math.floor((n % 100) / 10);
    const units = n % 10;
    for (let item = 0; item < hundreds + tens + units && item < 18; item += 1) {
      const sx = u0 + 1 + (item % 6) * 3;
      const sv = v0 + 1 + Math.floor(item / 6) * 4;
      if (item < hundreds + tens) {
        // 30/11/2026 (Bruno: "trocar a cor dourada para indicar dezenas e
        // centenas, vamos apenas utilizar a mesma tonalidade da prateleira
        // acentuando com cores claras e escuras"): 10 filmes = o tom CLARO da
        // prateleira; 100 = o tom ESCURO, com a faixa clara no meio. (Eram
        // douradas: 10; douradas com fita creme: 100.) As mesmas cores na
        // legenda do guia (StudioGuide.tsx, filmTones).
        const tones = filmTones(c, item < hundreds ? 'hundred' : 'ten');
        wallRect(ctx, 'R', sx, sv, 2, 3, tones.body);
        wallRect(ctx, 'R', sx, sv, 2, 1, tones.base);
        wallRect(ctx, 'R', sx, sv + 2, 2, 1, tones.lid);
      } else {
        // 01/12/2026 (Bruno: "remova o 'tampa dourada' para notas 9 e 10, as
        // diferenças de cores devem ser apenas quantitativas para representar
        // os filmes nas prateleiras do estúdio e não qualitativas"): saiu a
        // tampa dourada de quem levou 9 ou 10. Todo filme sozinho é igual.
        const one = filmTones(c, 'one');
        wallRect(ctx, 'R', sx, sv, 2, 3, one.body);
        wallRect(ctx, 'R', sx, sv + 2, 2, 1, one.lid);
        wallRect(ctx, 'R', sx, sv, 2, 1, one.base);
      }
    }
  });

  // ---- parede esquerda: a tela, o néon com o código e os pôsteres das notas 10 ----
  const screen = screenRect(st.stage);
  wallRect(ctx, 'L', screen.u - 1, screen.v - 1, screen.w + 2, screen.h + 2, '#0B0716');
  wallRect(ctx, 'L', screen.u, screen.v, screen.w, screen.h, st.hasTrio ? mix(t3, '#0B0716', 0.55) : '#15102A');
  if (st.hasTrio && st.code) {
    if (images.portrait && images.portrait.width === screen.w && images.portrait.height === screen.h) {
      wallImage(ctx, 'L', screen.u, screen.v, images.portrait);
    } else {
      // sem a foto: um vulto nas cores da Persona
      const bust = mix(t1, PAPER, 0.3);
      const face = mix(t1, PAPER, 0.6);
      const bu = screen.u + ((screen.w - 20) >> 1);
      wallRect(ctx, 'L', bu, screen.v + 1, 20, 6, bust);
      wallRect(ctx, 'L', bu + 2, screen.v + 7, 16, 2, bust);
      wallRect(ctx, 'L', bu + 7, screen.v + 9, 6, 2, face);
      wallRect(ctx, 'L', bu + 6, screen.v + 11, 8, 8, face);
      wallRect(ctx, 'L', bu + 7, screen.v + 19, 6, 1, face);
      wallRect(ctx, 'L', bu + 6, screen.v + 17, 8, 3, dark(bust, 0.25));
    }
    // as linhas de varredura da projeção
    for (let sl = screen.v + 2; sl < screen.v + screen.h; sl += 3) wallRect(ctx, 'L', screen.u, sl, screen.w, 1, 'rgba(255,255,255,0.05)');
    // néon com o código, nas letras da pessoa: da prateleira mais forte para
    // a mais fraca (30/11/2026; antes, sempre na ordem fixa das prateleiras)
    const neon = st.order ?? st.code;
    for (let ci = 0; ci < 3; ci += 1) {
      const glyph = FONT5[showLetter(neon[ci])];
      const cc = moodColor(neon[ci]);
      const uL = 38 - ci * 8;
      if (!glyph) continue;
      wallRect(ctx, 'L', uL - 5, 45, 7, 7, `rgba(${rgb(cc).join(',')},0.16)`);
      for (let gy = 0; gy < 5; gy += 1) {
        for (let gx = 0; gx < 5; gx += 1) {
          if (glyph[gy][gx] === 'X') wallRect(ctx, 'L', uL - gx, 46 + (4 - gy), 1, 1, light(cc, 0.25));
        }
      }
    }
  }
  if (st.stage >= STAGE_CURTAIN) {
    // a cortina da tela (nível 8): dois panos de veludo e o bandô
    const velvet = '#8E1F2F';
    wallRect(ctx, 'L', screen.u - 1, screen.v - 1, 4, screen.h + 2, velvet);
    wallRect(ctx, 'L', screen.u + screen.w - 3, screen.v - 1, 4, screen.h + 2, velvet);
    for (let fold = 0; fold < 2; fold += 1) {
      wallRect(ctx, 'L', screen.u + fold * 2, screen.v - 1, 1, screen.h + 2, dark(velvet, 0.3));
      wallRect(ctx, 'L', screen.u + screen.w - 2 + fold * 2 - 1, screen.v - 1, 1, screen.h + 2, dark(velvet, 0.3));
    }
    wallRect(ctx, 'L', screen.u - 2, screen.v + screen.h - 1, screen.w + 4, 2, light(velvet, 0.12));
    wallRect(ctx, 'L', screen.u - 2, screen.v + screen.h - 2, screen.w + 4, 1, GOLD);
  }
  // o pôster grande (11/12/2026): o favorito da vez, com a moldura na cor da
  // raridade; sem favorito, o espaço vazio (só onde o Jackpot existe)
  const frame = posterFrame();
  const favs = world.favPosters;
  if (favs.length > 0) {
    const turn = (((extras.posterTurn ?? 0) % favs.length) + favs.length) % favs.length;
    const poster = favs[turn];
    wallRect(ctx, 'L', frame.u, frame.v, frame.w, frame.h, RARITY_FRAME[poster.rarity] ?? PAPER);
    const image = images.posters[turn];
    if (image) wallImage(ctx, 'L', frame.u + 1, frame.v + 1, image);
    // enquanto a imagem não chega, o fundo numa cor tirada do pôster
    else wallRect(ctx, 'L', frame.u + 1, frame.v + 1, POSTER_SIZE.w, POSTER_SIZE.h, `hsl(${hash(poster.path) % 360},42%,24%)`);
  } else if (extras.jackpot !== 'off') {
    // a moldura tracejada, o fundo um pouco mais escuro e o coração com o "+"
    const { u, v, w, h } = frame;
    wallRect(ctx, 'L', u + 1, v + 1, w - 2, h - 2, 'rgba(0,0,0,0.2)');
    for (let d = 0; d < h; d += 2) {
      const dash = (du: number, dv: number) => wallRect(ctx, 'L', u + du, v + dv, 1, 1, 'rgba(243,234,211,0.4)');
      dash(0, d);
      dash(w - 1, d);
      if (d < w) {
        dash(d, 0);
        dash(d, h - 1);
      }
    }
    HEART.forEach((row, r) => {
      for (let c = 0; c < 13; c += 1) if (row[c] !== '.') wallRect(ctx, 'L', u + 3 + c, v + 20 - r, 1, 1, row[c] === '+' ? PAPER : '#E5484D');
    });
  }
  if (st.stage >= STAGE_MARQUEE) {
    // o letreiro de lâmpadas (nível 11), no alto das duas paredes
    for (let b = 2; b < WALL_R; b += 4) wallRect(ctx, 'R', b, WALL - 4, 1, 1, GOLD);
    for (let b = 2; b < WALL_L; b += 4) wallRect(ctx, 'L', b, WALL - 4, 1, 1, GOLD);
  }
  // o rifle de parede (móvel da Cobra, 17/11/2026)
  if (hasCobraItem(world, COBRA_RIFLE)) drawRifle(ctx);

  // ---- o tapete (nível 5): fica no chão, por baixo de tudo ----
  // 11/12/2026 (Bruno: "900 tapete persa"): no nível 13 ele vira o persa, cor
  // de vinho, com a barra dourada, o campo azul e o medalhão no meio.
  const rug = (inset: number, c: string) => poly(ctx, [iso(1.1 + inset, 1.9 + inset), iso(3.7 - inset, 1.9 + inset), iso(3.7 - inset, 4.6 - inset), iso(1.1 + inset, 4.6 - inset)], c);
  if (st.stage >= STAGE_PERSIAN) {
    rug(0, '#7A1626');
    rug(0.2, GOLD);
    rug(0.3, '#1F2A5C');
    poly(ctx, [iso(2.4, 2.5), iso(3.1, 3.25), iso(2.4, 4), iso(1.7, 3.25)], '#7A1626');
    poly(ctx, [iso(2.4, 2.9), iso(2.75, 3.25), iso(2.4, 3.6), iso(2.05, 3.25)], GOLD);
  } else if (st.stage >= STAGE_RUG) {
    rug(0, mix(t3, NIGHT, 0.5));
    rug(0.3, mix(t3, NIGHT, 0.36));
  }

  // ---- os lugares marcados no chão e os objetos, cada um no seu lugar (studio.ts) ----
  drawLounge(KIT, ctx, studioLayout(KIT, world, st, extras), arranging);
}

// ---------- o que pode ser tocado ----------
// o retângulo (na cena) que cobre um retângulo da parede
const wallBox = (side: Side, u: number, v: number, w: number, h: number): Omit<Spot, 'kind'> => ({
  x: side === 'R' ? CX + u : CX - u - w,
  y: OY + (u >> 1) - v - h,
  w,
  h: h + ((u + w - 1) >> 1) - (u >> 1),
});
// por onde a mariposa voa (paintFrame) e onde ficam o ovo e a lagarta
const MOTH_HOME: [number, number, number] = [2.3, 3.2, 30];
const creatureBox = (st: WorldState, world: PersonaWorld): Omit<Spot, 'kind'> => {
  if (st.hasTrio) {
    const [x, y] = iso(...MOTH_HOME);
    return { x: Math.round(x) - 27, y: Math.round(y) - 23, w: 54, h: 46 };
  }
  const [x, y] = world.rated === 0 ? iso(3, 3, 7) : iso(3, 3.2, 5);
  return world.rated === 0 ? { x: Math.round(x) - 12, y: Math.round(y) - 15, w: 24, h: 30 } : { x: Math.round(x) - 48, y: Math.round(y) - 9, w: 96, h: 22 };
};

// Tudo o que pode ser tocado no estúdio, com o retângulo de cada coisa: os
// objetos da sala de estar (studio.ts) e, do cinema, a estante das latas, a
// tela, os quadros da parede e a mariposa (ou o ovo, ou a lagarta). A ordem é
// a de trás para a frente: onde dois retângulos se cruzam, vale o último.
export function studioSpots(world: PersonaWorld, st: WorldState, extras: StudioExtras = NO_EXTRAS): Spot[] {
  setRoom(st);
  const spots: Spot[] = [{ kind: 'shelves', ...wallBox('R', 5, 3, 61, 46) }];
  const screen = screenRect(st.stage);
  spots.push({ kind: 'screen', ...wallBox('L', screen.u - 1, screen.v - 1, screen.w + 2, screen.h + 2) });
  // o pôster grande (11/12/2026): com favorito ou com o coração vazio
  if (world.favPosters.length > 0 || extras.jackpot !== 'off') {
    const frame = posterFrame();
    spots.push({ kind: 'posters', ...wallBox('L', frame.u - 1, frame.v - 1, frame.w + 2, frame.h + 2) });
  }
  if (hasCobraItem(world, COBRA_RIFLE)) spots.push({ kind: 'rifle', ...wallBox('R', ...rifleBox()) });
  spots.push({ kind: 'moth', ...creatureBox(st, world) });
  return spots.concat(loungeSpots(studioLayout(KIT, world, st, extras)));
}

// O retângulo de um objeto (ou do sapo) na cena; o guia recorta o desenho dele dali.
export function studioItemRect(world: PersonaWorld, st: WorldState, extras: StudioExtras, id: ItemId | 'frog'): Rect | null {
  setRoom(st);
  const layout = studioLayout(KIT, world, st, extras);
  if (id === 'frog') return hasPet(world, 'frog') ? frogHome(KIT, layout) : null;
  return solidRect(layout, id);
}

// Arrumando o estúdio: o objeto ou o lugar do chão que está no ponto tocado (em pixels da cena).
export function studioPick(world: PersonaWorld, st: WorldState, extras: StudioExtras, x: number, y: number): { item: ItemId } | { place: number } | null {
  setRoom(st);
  return pickAt(KIT, studioLayout(KIT, world, st, extras), x, y);
}

// Arrumando o estúdio: os objetos que podem ser pegos, os lugares do chão, o
// lugar de cada objeto e (17/11/2026) o inventário: o que a pessoa tem, o que
// está guardado.
export function studioArrange(
  world: PersonaWorld,
  st: WorldState,
  extras: StudioExtras = NO_EXTRAS,
): ArrangeTargets & { at: Partial<Record<ItemId, number>>; owned: ItemId[]; stored: ItemId[] } {
  setRoom(st);
  const layout = studioLayout(KIT, world, st, extras);
  return { ...arrangeTargets(KIT, layout), at: layout.at, owned: layout.owned, stored: layout.stored };
}

// O desenho de um objeto sozinho (o inventário), em data URL, com o tamanho em pixels da cena.
export interface Portrait {
  src: string;
  w: number;
  h: number;
}
const portraits = new Map<string, Portrait | null>();
export function studioPortrait(world: PersonaWorld, st: WorldState, extras: StudioExtras, id: ItemId, turned: boolean): Portrait | null {
  setRoom(st);
  const layout = studioLayout(KIT, world, st, extras);
  const key = `${id}|${turned ? 1 : 0}|${layout.env.tints.join('')}|${looksKey(world)}`;
  if (!portraits.has(key)) {
    if (portraits.size > 120) portraits.clear();
    const canvas = itemPortrait(KIT, layout, id, turned);
    portraits.set(key, canvas ? { src: canvas.toDataURL(), w: canvas.width, h: canvas.height } : null);
  }
  return portraits.get(key) ?? null;
}

// O desenho de um objeto sozinho, em canvas (17/11/2026: o cartão e o guia
// dos móveis dos humores). Desenha mesmo um objeto que a pessoa ainda não tem.
export function studioItemArt(world: PersonaWorld, st: WorldState, extras: StudioExtras, id: ItemId): HTMLCanvasElement | null {
  setRoom(st);
  return itemPortrait(KIT, studioLayout(KIT, world, st, extras), id, false);
}

// ---------- o brilho do que pode ser tocado (glow.ts) ----------
const screenGlow = (stage: number): Glow =>
  glowOf(`screen:${stage}`, RW, RH, (ctx) => {
    const r = screenRect(stage);
    // com a cortina (nível 7 em diante) o contorno abraça a cortina
    const pad = stage >= STAGE_CURTAIN ? 2 : 1;
    wallRect(ctx, 'L', r.u - pad, r.v - pad, r.w + pad * 2, r.h + pad * 2, '#fff');
  });
const postersGlow = (): Glow =>
  glowOf(`posters:${RW}`, RW, RH, (ctx) => {
    const frame = posterFrame();
    wallRect(ctx, 'L', frame.u, frame.v, frame.w, frame.h, '#fff');
  });
const rifleGlow = (): Glow => glowOf(`rifle:${RW}`, RW, RH, (ctx) => drawRifle(ctx, '#fff'));
const NO_GLOW: ReadonlySet<SpotKind> = new Set();

// o facho do projetor (por cima da mobília, por baixo da mariposa)
const drawBeam = (ctx: Ctx, st: WorldState, tick: number) => {
  if (st.stage < 2) return;
  const screen = screenRect(st.stage);
  const at = (u: number, v: number): Pt => [CX - 1 - u, OY + (u >> 1) - v];
  const lens = iso(...PROJECTOR_LENS);
  const a = at(screen.u + screen.w, screen.v + screen.h);
  const b = at(screen.u, screen.v + screen.h);
  const c = at(screen.u, screen.v);
  const d = at(screen.u + screen.w, screen.v);
  ctx.globalAlpha = 0.1 + (tick % 4 === 0 ? 0.015 : 0);
  poly(ctx, [lens, a, b], PAPER);
  poly(ctx, [lens, b, c], PAPER);
  poly(ctx, [lens, c, d], PAPER);
  poly(ctx, [lens, d, a], PAPER);
  ctx.globalAlpha = 1;
};

// ---------- a mariposa ----------
// A forma da asa vem do humor mais forte do trio: comprimento, quão pontuda,
// recortes na borda (sc, m), tamanho da asa de trás e a cauda.
const WING: Record<string, { len: number; a: number; b: number; sc: number; m: number; hind: number; tail: number }> = {
  M: { len: 0.98, a: 0.9, b: 0.85, sc: 0, m: 0, hind: 0.64, tail: 0 },
  X: { len: 1.0, a: 0.62, b: 1.35, sc: 0.2, m: 4, hind: 0.56, tail: 0 },
  P: { len: 0.92, a: 1.0, b: 0.6, sc: 0.12, m: 2, hind: 0.72, tail: 0 },
  A: { len: 1.0, a: 0.85, b: 1.05, sc: 0, m: 0, hind: 0.6, tail: 0.45 },
  C: { len: 0.94, a: 1.1, b: 0.8, sc: 0, m: 0, hind: 0.74, tail: 0.2 },
  Z: { len: 1.02, a: 1.3, b: 1.7, sc: 0, m: 0, hind: 0.5, tail: 0 },
  R: { len: 0.9, a: 0.95, b: 0.7, sc: 0.2, m: 1, hind: 0.68, tail: 0 },
  F: { len: 0.84, a: 1.0, b: 0.5, sc: 0, m: 0, hind: 0.72, tail: 0 },
  L: { len: 0.94, a: 0.95, b: 0.8, sc: 0.16, m: 3, hind: 0.64, tail: 0 },
};
// o tamanho da mariposa em cada estágio (ela cresce até o nível 11)
// 11/12/2026: com os 14 níveis novos a tabela foi refeita de modo que, com o
// mesmo número de títulos, nenhuma mariposa ficou menor do que era (50 → 0,72;
// 100 → 0,8; 200 → 0,86; 300 → 0,92; 500 → 0,96; 700 → 1).
const SIZE = [0, 0, 0.64, 0.72, 0.76, 0.8, 0.83, 0.86, 0.92, 0.94, 0.96, 0.98, 1, 1, 1, 1];
// 14/11/2026: o Patrono (a mariposa feita de luz, fora da cabine) é desenhado
// sempre do mesmo tamanho, qualquer que seja o nível; ele divide a meia
// envergadura por este fator antes de chamar drawMoth.
export const mothScale = (stage: number): number => SIZE[stage] || 0.64;

export interface MothEye {
  letter: string;
  gold: boolean;
  title: WorldTitle;
}
export interface MothSpec {
  shape: string;
  bands: { letter: string; upTo: number }[];
  eyes: MothEye[];
  third: string;
  stage: number;
}
export interface EyeHit {
  x: number;
  y: number;
  r: number;
  eye: MothEye;
}

// as faixas da asa: a fatia de cada humor (em área), da maior para a menor
const bandsOf = (dist: Record<string, number>): MothSpec['bands'] => {
  const list = LETTERS.filter((l) => dist[l] >= 0.04).sort((a, b) => dist[b] - dist[a]);
  const sum = list.reduce((s, l) => s + dist[l], 0) || 1;
  let acc = 0;
  return list.map((l) => {
    acc += dist[l] / sum;
    return { letter: l, upTo: acc };
  });
};

export function mothSpec(st: WorldState, world: PersonaWorld): MothSpec | null {
  if (!st.hasTrio) return null;
  const bands = bandsOf(st.now);
  return {
    shape: st.trio[0],
    bands: bands.length ? bands : [{ letter: st.trio[0], upTo: 1 }],
    eyes: world.eyes
      .filter((title) => title.letter)
      .slice(0, 6)
      .map((title) => ({ letter: title.letter as string, gold: title.rating >= 10, title })),
    third: st.trio[2],
    stage: st.stage,
  };
}

const DEG = Math.PI / 180;
const FORE = [-78 * DEG, 16 * DEG];
const HIND = [8 * DEG, 88 * DEG];

// Desenha a mariposa centrada em (cx, cy), com meia envergadura `half` em
// pixels. flap: 1 = asas abertas … 0.5 = fechando. Devolve onde ficou cada olho.
// flat (14/11/2026, para o Patrono, que é pequeno): cor chapada, sem o
// pontilhado de escama, e cada olho vira uma pinta dourada lisa.
export function drawMoth(ctx: Ctx, cx: number, cy: number, half: number, spec: MothSpec, flap: number, flat = false): EyeHit[] {
  const W = WING[spec.shape] ?? WING.M;
  const U = half * (SIZE[spec.stage] || 0.64);
  const hits: EyeHit[] = [];
  // as seis cores de cada faixa: asa da frente e de trás × (lisa, escama, borda)
  const palette = spec.bands.map((band) => {
    const base = moodColor(band.letter);
    const hind = dark(base, 0.14);
    return [base, dark(base, 0.1), dark(base, 0.32), hind, dark(hind, 0.1), dark(hind, 0.32)];
  });
  const x0 = Math.floor(cx - U - 2);
  const y0 = Math.floor(cy - U * 0.95);
  const gw = Math.ceil(cx + U + 2) - x0 + 1;
  const gh = Math.ceil(cy + U * 0.9) - y0 + 1;

  const wing = (side: 1 | -1) => {
    const grid: (string | null)[] = new Array(gw * gh).fill(null);
    for (let gy = 0; gy < gh; gy += 1) {
      for (let gx = 0; gx < gw; gx += 1) {
        const x = x0 + gx;
        const y = y0 + gy;
        const ux = ((x + 0.5 - cx) * side) / U / flap;
        const uy = (y + 0.5 - cy) / U;
        const dx = ux - 0.05;
        const dy = uy + 0.1;
        let d = 2;
        let fore = false;
        if (dx > 0) {
          const th = Math.atan2(dy, dx);
          if (th >= FORE[0] && th <= FORE[1]) {
            const t = (th - FORE[0]) / (FORE[1] - FORE[0]);
            let R = W.len * Math.pow(Math.sin(Math.PI * Math.pow(t, W.a)), W.b);
            if (W.sc && spec.stage >= 5) R *= 1 - W.sc * 0.5 * (1 + Math.cos(2 * Math.PI * W.m * t));
            const r = Math.sqrt(dx * dx + dy * dy);
            if (r <= R) {
              d = r / R;
              fore = true;
            }
          }
        }
        if (d > 1) {
          const ex = ux - 0.04;
          const ey = uy - 0.02;
          if (ex > 0) {
            const th2 = Math.atan2(ey, ex);
            if (th2 >= HIND[0] && th2 <= HIND[1]) {
              const t2 = (th2 - HIND[0]) / (HIND[1] - HIND[0]);
              let R2 = W.hind * Math.pow(Math.sin(Math.PI * Math.pow(t2, 0.8)), 0.75);
              if (W.tail && spec.stage >= 7) R2 += W.tail * Math.exp(-Math.pow((t2 - 0.72) / 0.08, 2));
              const r2 = Math.sqrt(ex * ex + ey * ey);
              if (r2 <= R2) d = r2 / R2;
            }
          }
        }
        if (d <= 1) {
          const area = d * d;
          let bi = spec.bands.length - 1;
          for (let k = 0; k < spec.bands.length; k += 1) {
            if (area <= spec.bands[k].upTo) {
              bi = k;
              break;
            }
          }
          const tone = d > 0.9 ? 2 : !flat && (x + y) % 2 === 0 ? 1 : 0;
          grid[gy * gw + gx] = palette[bi][(fore ? 0 : 3) + tone];
        }
      }
    }
    for (let gy = 0; gy < gh; gy += 1) {
      for (let gx = 0; gx < gw; gx += 1) {
        const color = grid[gy * gw + gx];
        if (!color) continue;
        const rim = gx === 0 || gy === 0 || gx === gw - 1 || gy === gh - 1 || !grid[gy * gw + gx + 1] || !grid[gy * gw + gx - 1] || !grid[(gy + 1) * gw + gx] || !grid[(gy - 1) * gw + gx];
        px(ctx, x0 + gx, y0 + gy, rim ? EDGE : color);
      }
    }
    // Os olhos: cada um é um título de nota 9 ou 10.
    //
    // 14/11/2026 (noite), correção do Bruno: os olhos "mais centralizados,
    // para ficarem coerentes em todos os tipos de borboleta". Antes eles
    // ficavam em pontos fixos da asa, que em algumas formas caíam na beirada.
    // Agora cada olho fica no meio da largura da asa, na distância pedida:
    //   • o primeiro par, no meio da asa da frente;
    //   • o segundo par, no meio da asa de trás;
    //   • o terceiro par, na asa da frente, perto do corpo (e o primeiro par
    //     vai um pouco para fora, para os dois caberem em fila no eixo da asa).
    // `level` é a distância do olho à raiz da asa, de 0 a 1 do comprimento
    // dela; o ângulo é o meio do trecho em que a asa chega até lá.
    const foreR = (t: number) => W.len * Math.pow(Math.sin(Math.PI * Math.pow(t, W.a)), W.b);
    const hindR = (t: number) => W.hind * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.75);
    const middle = (radius: (t: number) => number, level: number): [number, number] => {
      let peak = 0;
      for (let i = 0; i <= 48; i += 1) peak = Math.max(peak, radius(i / 48));
      let lo = 1;
      let hi = 0;
      for (let i = 0; i <= 48; i += 1) {
        if (radius(i / 48) >= level * peak) {
          lo = Math.min(lo, i / 48);
          hi = Math.max(hi, i / 48);
        }
      }
      return [(lo + hi) / 2, level * peak];
    };
    const foreAt = (level: number): Pt => {
      const [t, r] = middle(foreR, level);
      const th = FORE[0] + t * (FORE[1] - FORE[0]);
      return [0.05 + r * Math.cos(th), -0.1 + r * Math.sin(th)];
    };
    const hindAt = (level: number): Pt => {
      const [t, r] = middle(hindR, level);
      const th = HIND[0] + t * (HIND[1] - HIND[0]);
      return [0.04 + r * Math.cos(th), 0.02 + r * Math.sin(th)];
    };
    const mine = [0, 1, 2].map((s) => spec.eyes[s * 2 + (side < 0 ? 0 : 1)]);
    const spots = [foreAt(mine[2] ? 0.68 : 0.52), hindAt(0.52), foreAt(0.34)];
    // Pequena (no estúdio, voando, e no Patrono), cada olho é um pixel só:
    // com o tamanho normal os seis olhos cobriam a asa e apagavam a forma dela.
    const dot = flat || U < 18;
    spots.forEach((spot, s) => {
      const eye = mine[s];
      if (!eye) return;
      const ox = Math.round(cx + side * spot[0] * U * flap);
      const oy = Math.round(cy + spot[1] * U);
      if (dot) {
        px(ctx, ox, oy, flat || eye.gold ? GOLD : PAPER);
        hits.push({ x: ox, y: oy, r: 2, eye });
        return;
      }
      const rr = Math.max(1.5, U * 0.085);
      const reach = Math.ceil(rr);
      for (let yy = -reach; yy <= reach; yy += 1) {
        for (let xx = -reach; xx <= reach; xx += 1) {
          const q = Math.sqrt(xx * xx + yy * yy);
          if (q <= rr) px(ctx, ox + xx, oy + yy, q > rr * 0.62 ? (eye.gold ? GOLD : PAPER) : q > rr * 0.3 ? moodColor(eye.letter) : EDGE);
        }
      }
      hits.push({ x: ox, y: oy, r: rr + 2, eye });
    });
  };
  wing(-1);
  wing(1);

  // corpo felpudo, colarinho creme, olhos
  const bw = Math.max(1, Math.round(U * 0.09));
  const top = Math.round(cy - U * 0.3);
  const bot = Math.round(cy + U * 0.42);
  for (let by = top; by <= bot; by += 1) {
    const tt = (by - top) / (bot - top);
    const w = Math.max(1, Math.round(bw * (tt < 0.25 ? 0.9 : tt < 0.5 ? 1.15 : 1.15 - (tt - 0.5) * 1.3)));
    px(ctx, cx - w, by, tt < 0.22 ? '#2B2140' : tt < 0.34 ? PAPER : by % 2 ? '#3B2F57' : '#2B2140', w * 2, 1);
  }
  if (U > 14) {
    const hw = bw + 1;
    px(ctx, cx - hw, top - 2, '#2B2140', hw * 2, 4);
    px(ctx, cx - hw + 1, top - 3, '#2B2140', hw * 2 - 2, 1);
    px(ctx, cx - hw, top - 1, PAPER, 2, 2);
    px(ctx, cx + hw - 2, top - 1, PAPER, 2, 2);
    px(ctx, cx - hw + 1, top, EDGE);
    px(ctx, cx + hw - 2, top, EDGE);
  } else {
    px(ctx, cx - bw, top, EDGE, bw * 2, 1);
  }
  // antenas, com a ponta na cor do terceiro humor
  const tip = moodColor(spec.third);
  const an = Math.max(3, Math.round(U * 0.42));
  for (let ai = 1; ai <= an; ai += 1) {
    const ax = Math.round(ai * 0.62 + (ai * ai) / (an * 2.2));
    const ay = top - ai;
    px(ctx, cx - 1 - ax, ay, ai > an - 2 ? tip : MIST);
    px(ctx, cx + ax, ay, ai > an - 2 ? tip : MIST);
    if (spec.stage >= 5 && ai % 2 === 0 && U > 12) {
      px(ctx, cx - 2 - ax, ay + 1, MIST);
      px(ctx, cx + 1 + ax, ay + 1, MIST);
    }
  }
  return hits;
}

// antes da Persona: o ovo (nada avaliado) ou a lagarta (um gomo por título de prateleira)
export function drawLarva(ctx: Ctx, cx: number, cy: number, unit: number, world: PersonaWorld) {
  if (world.rated === 0) {
    for (let y = -3 * unit; y <= 3 * unit; y += 1) {
      for (let x = -2 * unit; x <= 2 * unit; x += 1) {
        const q = (x * x) / (4.4 * unit * unit) + (y * y) / (9.6 * unit * unit);
        if (q <= 1) px(ctx, cx + x, cy + y, q > 0.72 ? dark(PAPER, 0.3) : (x * 7 + y * 3) % 11 === 0 ? MIST : PAPER);
      }
    }
    return;
  }
  const segs = world.first.slice(0, 12);
  const n = segs.length;
  const s = 3 * unit;
  const x0 = Math.round(cx - ((n + 1) * s) / 2);
  segs.forEach((letter, j) => {
    const c = moodColor(letter);
    const bob = j % 2 ? 0 : -unit;
    px(ctx, x0 + j * s, cy + bob, c, s, s);
    px(ctx, x0 + j * s, cy + bob, light(c, 0.35), s, unit);
    px(ctx, x0 + j * s, cy + bob + s - unit, dark(c, 0.3), s, unit);
    px(ctx, x0 + j * s + unit, cy + bob + s, '#2B2140', unit, unit);
  });
  px(ctx, x0 + n * s, cy - unit, '#2B2140', s, s);
  px(ctx, x0 + n * s + s - unit, cy, PAPER, unit, unit);
  px(ctx, x0 + n * s + unit, cy - 2 * unit, MIST, unit, unit);
}

// o casulo: a forma vizinha, pendurada no alto da parede esquerda, acima dos
// pôsteres (as três cores do próximo código)
const drawCocoon = (ctx: Ctx, x: number, y: number, nextCode: string) => {
  px(ctx, x, y - 3, MIST, 1, 3);
  const silk = '#CBBFA5';
  for (let r = 0; r < 11; r += 1) {
    const w = r < 2 ? 2 : r < 9 ? 3 : 2;
    px(ctx, x - w + 1, y + r, r % 3 === 1 ? moodColor(nextCode[Math.floor(r / 3) % 3]) : r % 2 ? silk : dark(silk, 0.18), w * 2 - 1, 1);
  }
  ctx.fillStyle = 'rgba(243,234,211,0.14)';
  ctx.fillRect(x - 5, y - 2, 11, 15);
};
const COCOON_AT: Pt = [CX - 1 - 60, OY + 30 - WALL + 4];

// ---------- o brilho da mariposa e da lagarta (glow.ts) ----------
// a mariposa muda de desenho a cada batida de asa: um contorno por batida, guardado por mariposa
const MOTH_BOX = 52;
const mothGlows = new WeakMap<MothSpec, Map<number, Glow>>();
const mothGlow = (spec: MothSpec, flap: number): Glow => {
  let byFlap = mothGlows.get(spec);
  if (!byFlap) {
    byFlap = new Map();
    mothGlows.set(spec, byFlap);
  }
  let glow = byFlap.get(flap);
  if (!glow) {
    glow = glowOf(null, MOTH_BOX, MOTH_BOX, (ctx) => drawMoth(ctx, MOTH_BOX / 2, MOTH_BOX / 2, 15, spec, flap));
    byFlap.set(flap, glow);
  }
  return glow;
};
const LARVA_BOX: [number, number] = [108, 40];
const larvaGlows = new WeakMap<PersonaWorld, Glow>();
const larvaGlow = (world: PersonaWorld): Glow => {
  let glow = larvaGlows.get(world);
  if (!glow) {
    glow = glowOf(null, LARVA_BOX[0], LARVA_BOX[1], (ctx) => drawLarva(ctx, LARVA_BOX[0] / 2, LARVA_BOX[1] / 2, 2, world));
    larvaGlows.set(world, glow);
  }
  return glow;
};

// ---------- um quadro da cena ----------
// `room` é a cabine já desenhada (drawRoom) num canvas à parte; aqui entram só
// as partes que se mexem. Devolve onde a criatura ficou (para o toque).
export function paintFrame(
  ctx: Ctx,
  room: HTMLCanvasElement,
  st: WorldState,
  world: PersonaWorld,
  spec: MothSpec | null,
  tick: number,
  still: boolean,
  extras: StudioExtras = NO_EXTRAS,
  // o que pode ser tocado nesta cena (e por isso brilha)
  glow: ReadonlySet<SpotKind> = NO_GLOW,
  // a pessoa está arrumando o estúdio: brilha o que pode mudar de lugar
  arranging: Arranging | null = null,
): Pt {
  setRoom(st);
  ctx.clearRect(0, 0, RW, RH);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(room, 0, 0);
  // 11/12/2026, tarde (Bruno: "a transição está muito abrupta"): na troca de
  // favorito, o pôster de antes some aos poucos por cima do novo; e o
  // holográfico e o dourado ganham a passada de luz na diagonal, como no Jackpot
  const frame = posterFrame();
  const fade = extras.posterFade;
  if (fade) {
    const box = wallBox('L', frame.u, frame.v, frame.w, frame.h);
    ctx.globalAlpha = fade.alpha;
    ctx.drawImage(fade.from, box.x, box.y, box.w, box.h, box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 1;
  }
  const favs = world.favPosters;
  const shown = favs.length > 0 ? favs[(((extras.posterTurn ?? 0) % favs.length) + favs.length) % favs.length] : null;
  if (shown && !still && !fade && (shown.effect === 'holo' || shown.effect === 'gold')) {
    // uma passada a cada 6 s (48 quadros): 22 quadros atravessando, o resto em pausa
    const pass = ((tick % 48) * 2) - 2;
    for (let r = 0; r < POSTER_SIZE.h; r += 1) {
      for (let c = 0; c < POSTER_SIZE.w; c += 1) {
        const k = c + r - pass;
        if (k >= -1 && k <= 1) wallRect(ctx, 'L', frame.u + 1 + c, frame.v + 1 + r, 1, 1, shown.effect === 'gold' ? `rgba(255,236,170,${k ? 0.35 : 0.8})` : `rgba(255,255,255,${k ? 0.25 : 0.6})`);
      }
    }
  }
  if (st.hasTrio && st.neighbor === 'cocoon' && st.nextCode) drawCocoon(ctx, COCOON_AT[0], COCOON_AT[1], st.nextCode);
  if (st.stage >= STAGE_MARQUEE && !still) {
    // as lâmpadas do letreiro piscam alternadas
    for (let b = 2; b < WALL_R; b += 4) {
      if ((b / 4 + (tick >> 2)) % 2 < 1) {
        wallRect(ctx, 'R', b, WALL - 4, 1, 1, PAPER);
        if (b < WALL_L) wallRect(ctx, 'L', b, WALL - 4, 1, 1, PAPER);
      }
    }
  }
  // o brilho da tela e dos quadros (na parede, por baixo de tudo o que se mexe)
  const soft = glowAlphas(tick, still, false);
  if (!arranging && glow.has('screen')) paintGlow(ctx, screenGlow(st.stage), 0, 0, GLOW_SOFT, soft);
  if (!arranging && glow.has('posters')) paintGlow(ctx, postersGlow(), 0, 0, GLOW_SOFT, soft);
  // o rifle de parede: o brilho de tocável e o disparo ao toque
  if (hasCobraItem(world, COBRA_RIFLE)) {
    if (!arranging && glow.has('rifle')) paintGlow(ctx, rifleGlow(), 0, 0, GLOW_SOFT, soft);
    const shot = still ? -1 : pokeFrame('rifle');
    if (shot >= 0) paintRifle(ctx, shot);
  }
  const layout = studioLayout(KIT, world, st, extras);
  paintLounge(KIT, ctx, layout, tick, still, glow, arranging);
  paintFrog(KIT, ctx, layout, tick, still);
  drawBeam(ctx, st, still ? 1 : tick);
  if (spec) {
    const a = tick / 10;
    const p = still ? iso(MOTH_HOME[0], MOTH_HOME[1] + 0.1, MOTH_HOME[2]) : iso(MOTH_HOME[0] + Math.sin(a) * 0.5, MOTH_HOME[1] - 0.1 + Math.cos(a * 1.3) * 0.35, MOTH_HOME[2] + Math.sin(a * 2.1) * 3);
    const at: Pt = [Math.round(p[0]), Math.round(p[1])];
    const flap = still ? 1 : [1, 0.78, 0.5, 0.78][tick % 4];
    if (!arranging && glow.has('moth')) paintGlow(ctx, mothGlow(spec, flap), at[0] - MOTH_BOX / 2, at[1] - MOTH_BOX / 2, GLOW_SOFT, soft);
    drawMoth(ctx, at[0], at[1], 15, spec, flap);
    return at;
  }
  const q = world.rated === 0 ? iso(3, 3, 7) : iso(3 + (still ? 0 : Math.sin(tick / 14) * 0.5), 3.2, 5);
  const at: Pt = [Math.round(q[0]), Math.round(q[1])];
  if (!arranging && glow.has('moth')) paintGlow(ctx, larvaGlow(world), at[0] - LARVA_BOX[0] / 2, at[1] - LARVA_BOX[1] / 2, GLOW_SOFT, soft);
  drawLarva(ctx, at[0], at[1], 2, world);
  return at;
}
