import { sprite, type Ctx, type Pt } from './pixel';
import { paintVortex, portalOval } from './terrorPortal';
import { registerFestArt } from './festArtSlot';

// Os desenhos II e III da árvore de Natal e do portal do Clube do Terror
// (01/12/2026). Chegam sob demanda (festArtSlot.ts): só quem tem a tag II ou
// III, ou o painel de uma edição II ou III, baixa este pedaço.
//
// Pedido do Bruno (01/12/2026, 11h14): "verifique também se a evolução dos
// itens Arvore de Natal e Portal do Terror estão confirmadas com 3 níveis em
// que cada ano que são ganhos novamente o item fica mais legal".
//
// A árvore (o nível I, a de latinha, está em christmasTree.ts):
//   II  (Spark of Grace II, 2027)  a árvore de pisca-pisca: as latinhas viram
//       bolas de ouro e vermelho, chegam o festão, as lâmpadas em três fases e
//       o vaso embrulhado;
//   III (Spark of Grace III, 2028) a árvore de gala: latas de filme douradas,
//       uma película dando a volta, as luzes trocando de cor, a saia de veludo
//       e a estrela de quatro pontas nas cores da lua da marca.
// O portal (o nível I, o vórtice, está em terrorPortal.ts):
//   II  (Deadly Sleeping II, 2027)  o duende porteiro: o portal afunda e vira
//       um poço no chão, e sai dele um duende com o resto da caixa na cabeça,
//       de lanterna na mão. A luz de vela sobe do poço;
//   III (Deadly Sleeping III, 2028) o portal guardado: o poço com o porteiro
//       embaixo, o vórtice aberto de novo por cima, comendo a luz que sobe do
//       poço, e duas velas acesas dos lados.
// Os desenhos II da árvore e do duende são os do protótipo da festa (16/11;
// artefato "A festa no estúdio"), trazidos como estavam; o III do portal é
// novo.

const WHITE = '#FFFFFF';
const GOLD = '#F4C454';
const CREAM = '#FFF3C4';
const CANDLE = '#FFB547';
const BLOOD = '#8E1B2B';
const CRYPT = '#0F0811';
const VIOLET = '#351B4B';
const VIOLET_MID = '#63328F';
const CARD = '#94704A';
const CARD_DARK = '#785B40';
const TAPE = '#D9C9A0';
const ASH = '#A8A3C0';
const ASH_DARK = '#807C95';

const darker = (color: string, t: number): string => {
  const v = parseInt(color.slice(1), 16);
  const ch = (shift: number) => Math.round(((v >> shift) & 255) * (1 - t));
  return `#${[16, 8, 0].map((shift) => ch(shift).toString(16).padStart(2, '0')).join('')}`;
};
// fora da época a árvore descansa como a I: cada cor mais escura
const resting = (palette: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(palette).map(([key, color]) => [key, darker(color, 0.28)]));
// os pixels de um grupo de letras, e o canto de cima à esquerda de cada mancha
const cells = (rows: string[], letters: string): Pt[] => {
  const out: Pt[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) if (letters.includes(row[x])) out.push([x, y]);
  });
  return out;
};
const cornersOf = (rows: string[], letters: string): Pt[] =>
  cells(rows, letters).filter(([x, y]) => !letters.includes(rows[y][x - 1] ?? '.') && !letters.includes(rows[y - 1]?.[x] ?? '.'));
const toned = (palette: Record<string, string>, tone: (color: string) => string): Record<string, string> =>
  Object.fromEntries(Object.entries(palette).map(([key, color]) => [key, tone(color)]));

// ===========================================================================
// A árvore
// ===========================================================================

// II, a árvore de pisca-pisca (19 × 29): 1 a 4 são as lâmpadas, H o festão,
// O e o as bolas de ouro e a estrela, B o presente azul.
const ROWS_2 = [
  '.........O.........',
  '........OoO........',
  '.......O.O.O.......',
  '.........G.........',
  '........GtG........',
  '.......GGgGG.......',
  '......DGGgG1G......',
  '.....DGOOOGGGG.....',
  '.......DGgGGG......',
  '......DGGgGGHH.....',
  '.....2GGGgGGRRG....',
  '....DGGOGgGORRGG...',
  '...DGGG.OOOGGGGG...',
  '.....DGGGgGGGG.....',
  '....HHGGGgGGGGG....',
  '...DOOGGGgGGGGGG...',
  '..DGOOG4GgGGOOOGG..',
  '..DGGGGGOgOOGGHHGG.',
  '......DGGgGGGGOO...',
  '.....1GGGgGGGGGG...',
  '....DGGGGgGGGGGG2..',
  '...HHGGGOgOGGGGGGG.',
  '..DRRGOOGgGOOOGGGGG',
  '.DGRRGGGGgGGGG3GGG.',
  '........WWW........',
  '......rROOOrr.BBB..',
  '......rRRORrr.BOB..',
  '......kRRORrk.bOb..',
  '.......kkkkk.......',
];
const PALETTE_2: Record<string, string> = {
  O: GOLD, o: CREAM, G: '#2E8B57', g: '#4DB37A', D: '#1D5E3B', t: '#7BD08A', H: '#D8DCE6', R: '#E5484D', W: '#6A4630',
  r: '#C2333A', k: '#8E1F2F', B: '#5EB1EF', b: '#3B7FB8', 1: '#E5484D', 2: '#F5C451', 3: '#2FB36B', 4: '#5EB1EF',
};

// III, a árvore de gala (25 × 34): 1 a 4 a estrela e as luzes nas cores da
// lua, L as luzes quentes, O e h as latas de filme, F e f a película, V e v a
// saia de veludo, n a neve nas pontas.
const ROWS_3 = [
  '............1............',
  '............2............',
  '..........34w12..........',
  '............4............',
  '............3............',
  '............n............',
  '...........nGn...........',
  '..........DGgGG..........',
  '.........DGGgLGG.........',
  '..........DGgGG..........',
  '.........DGGgGGOG........',
  '........nGGOgGGGn........',
  '.........DGOhOGGG........',
  '........DGGgOGGGG........',
  '.........DGgGGLG.........',
  '.......nGGLgGGGGGn.......',
  '......nGGGgGGGOGLGn......',
  '........DGGgGGOhOG.......',
  '.......DFfFfFGGGOGG......',
  '......DGGgGFfFfFGGGG.....',
  '.....nGGOGgGGGGFfFfFn....',
  '....nGGOhOgGLGGGGGGGGn...',
  '......DGGOgGGGGGGLGG.....',
  '.....DGGGgGGGGGGGGOGG....',
  '....DGLGGgGGGOGGGGOhOG...',
  '...DGGGGGgGGOhOGGGGOGGG..',
  '..nGGGGFfFfFGOGGGGLGGGGn.',
  '.DGGGGGGGgGFfFfFfGGGGGGG.',
  'nGGLGGGGGgGGGGGGFfFfGLGGn',
  '........VVVOOOVVV........',
  '..OOO.VVVVVOhOVVVVBBB....',
  '..OhO.VvVVVVOVVVVvBOB.RR.',
  '..OOO..VVVVVVVVVV.BBB.RR.',
  '........vvvvvvvvv........',
];
const MOON = ['#B9A6FF', '#E2A9F3', '#A6CFF5', '#86E3CC'];
const PALETTE_3: Record<string, string> = {
  1: MOON[0], 2: MOON[1], 3: MOON[2], 4: MOON[3], w: WHITE, n: '#F3EAD3', G: '#2A7F52', g: '#47AD73', D: '#185636', O: GOLD,
  h: '#B8862B', L: CREAM, F: '#2A2140', f: '#F3EAD3', V: '#8E1F2F', v: '#B83A4C', B: '#5EB1EF', R: '#E5484D',
};

// II: as lâmpadas, as pontas do festão e a estrela (as três primeiras linhas)
const BULBS_2 = cells(ROWS_2, '1234');
const TINSEL_2 = cornersOf(ROWS_2, 'H');
const STAR_2 = cells(ROWS_2, 'Oo').filter(([, y]) => y <= 2);
// III: as luzes coloridas, a película, as luzes quentes e as bordas das latas
const BULBS_3 = cells(ROWS_3, '1234');
const FILM_3 = cells(ROWS_3, 'Ff');
const WARM_3 = cells(ROWS_3, 'L');
const RIMS_3 = cells(ROWS_3, 'h').filter(([, y]) => y < 29);

// O que se mexe. burst = o toque: as luzes piscam juntas.
//   II  as lâmpadas em três fases (um terço apaga de cada vez), um brilho
//       correndo pelo festão e a estrela que acende;
//   III as luzes trocando de cor, a película andando, as luzes quentes
//       piscando uma a uma, um brilho nas latas e os raios da estrela.
function paintTree(ctx: Ctx, x0: number, y0: number, tick: number, level: 2 | 3, burst: boolean): void {
  const dot = (p: Pt, color: string, dx = 0, dy = 0) => {
    ctx.fillStyle = color;
    ctx.fillRect(x0 + p[0] + dx, y0 + p[1] + dy, 1, 1);
  };
  if (burst) {
    (level === 2 ? [...BULBS_2, ...STAR_2] : [...BULBS_3, ...WARM_3]).forEach((p) => dot(p, WHITE));
    return;
  }
  if (level === 2) {
    BULBS_2.forEach((p, i) => {
      if ((i + (tick >> 1)) % 3 === 0) dot(p, darker(PALETTE_2[ROWS_2[p[1]][p[0]]], 0.55));
    });
    dot(TINSEL_2[(tick >> 1) % TINSEL_2.length], WHITE);
    if (tick % 24 < 2) STAR_2.forEach((p) => dot(p, CREAM));
    return;
  }
  const phase = tick >> 2;
  BULBS_3.forEach((p) => {
    const own = Number(ROWS_3[p[1]][p[0]]) - 1;
    dot(p, MOON[(own + phase) % 4]);
  });
  if (tick % 32 < 2) {
    dot([12, 0], WHITE, 0, -1);
    dot([10, 2], WHITE, -1, 0);
    dot([14, 2], WHITE, 1, 0);
  }
  FILM_3.forEach((p) => dot(p, (p[0] + (tick >> 1)) % 2 === 0 ? '#F3EAD3' : '#2A2140'));
  WARM_3.forEach((p, i) => {
    if (tick % 24 === (i * 7) % 24) dot(p, WHITE);
  });
  dot(RIMS_3[(tick >> 1) % RIMS_3.length], WHITE, 0, -1);
}

// ===========================================================================
// O portal
// ===========================================================================

// o poço no chão (23 × 11): a borda de pedra, o anel de sangue e a espiral
const PIT = [
  '.......QQqQQqQQ........',
  '....QqQBBBBBBBBQqQ.....',
  '..QqBBBvvvvvvvvBBBqQ...',
  '.QBBvvvCvvvvvmvvvvBBQ..',
  'qBvvvvvvCCvvvvmvvvvBQq.',
  'QBvvmvvvvKKKvvvCvvvvBQ.',
  'qBvvvmvvKKKKKvvvCvvvBQq',
  '.QBvvvCCvvKvvvvvCvvBBQ.',
  '..QqBBvvvvvvmmmvvBBqQ..',
  '....QqQBBBBBBBBBQqQ....',
  '.......QQqQQqQQ........',
];
const PIT_PAL: Record<string, string> = { Q: '#4A4058', q: '#2E2638', B: BLOOD, v: VIOLET, m: VIOLET_MID, K: CRYPT, C: CANDLE };
const SWIRL: Pt[] = cells(PIT, 'vmCK');
// o duende (12 × 15): o resto da caixa na cabeça, os olhos de vela, a capa de
// sangue seco e a lanterna na mão (Y e y trocam para a chama tremer)
const DUENDE = [
  '....pPPPp...',
  '....BBTBb...',
  '....BBTBb...',
  '....bBTbb...',
  'Ss..SSSSS..S',
  '.SSSSESESSS.',
  '....SSsSS...',
  '...RRRRRRR..',
  '..sRRRRRRRR.',
  '.LLsRrRRRrR.',
  '.LYLRrRRRrR.',
  '.LyL.rRRRrR.',
  '..L..RRRRRR.',
  '......F..F..',
  '.....FF..FF.',
];
const DUENDE_PAL: Record<string, string> = {
  P: '#B08A60', p: CARD, B: CARD, b: CARD_DARK, T: TAPE, S: ASH, s: ASH_DARK, E: CANDLE,
  R: BLOOD, r: '#601424', L: '#3B3054', Y: CANDLE, y: CREAM, F: '#2A1A14',
};
// as velas dos lados do poço, no III (3 × 6): a chama, a cera e o castiçal
const STICK = ['.f.', '.W.', '.W.', '.W.', 'HWH', 'HHH'];
const STICK_PAL: Record<string, string> = { f: CANDLE, W: '#F3EAD3', H: '#3B3054' };

// onde as coisas ficam, a partir do meio do chão (fx, fy)
const pitAt = (fx: number, fy: number): Pt => [fx - 11, fy - 5];
const duendeAt = (fx: number, fy: number): Pt => [fx, fy - 5 - DUENDE.length + 3];
const sticksAt = (fx: number, fy: number): Pt[] => [
  [fx - 16, fy - 7],
  [fx + 13, fy - 7],
];
// o vórtice do III, aberto bem em cima do poço (a luz que sobe some nele)
const vortexAt = (fx: number, fy: number): Pt => [fx, fy - 25];

// a espiral do poço girando, a luz de vela que sobe e as brasas
function paintPit(ctx: Ctx, fx: number, fy: number, tick: number, still: boolean) {
  const [i, c] = pitAt(fx, fy);
  const beat = still ? 0 : tick % 64;
  const flare = beat >= 44 && beat <= 47;
  const rot = still ? 0 : ((tick >> 1) % 4) * (Math.PI / 2);
  SWIRL.forEach(([x, y]) => {
    const a = (x - 11) / 8.5;
    const b = (y - 5) / 3.6;
    const r = Math.max(0.05, Math.sqrt(a * a + b * b));
    let color: string;
    if (r < 0.32) color = flare && beat === 45 ? WHITE : CRYPT;
    else {
      const arm = Math.cos(2 * (Math.atan2(b, a) - 2 * Math.log(r) + rot));
      color = arm > 0.8 ? CANDLE : arm > 0.35 ? VIOLET_MID : VIOLET;
    }
    ctx.fillStyle = color;
    ctx.fillRect(i + x, c + y, 1, 1);
  });
  const heights = [12, 16, 10];
  const shift = still ? 0 : (tick >> 2) % 3;
  ctx.fillStyle = 'rgba(255,181,71,0.2)';
  [-3, 0, 3].forEach((dx, n) => {
    const h = heights[(n + shift) % 3] + (flare ? 4 : 0);
    ctx.fillRect(i + 11 + dx, c + 5 - h, 1, h);
  });
  if (!still) {
    const up = tick % 8;
    ctx.fillStyle = 'rgba(255,181,71,0.85)';
    ctx.fillRect(i + 9 + (tick % 3), c + 3 - up, 1, 1);
    ctx.fillStyle = 'rgba(255,243,196,0.7)';
    ctx.fillRect(i + 13 - (tick % 2), c + 4 - ((up + 4) % 8), 1, 1);
  }
}

// o duende vivo: a lanterna que treme, a piscada e o sopro de fumaça
function paintDuende(ctx: Ctx, fx: number, fy: number, tick: number, still: boolean) {
  const [x, y] = duendeAt(fx, fy);
  const beat = still ? 0 : tick % 64;
  const flame = still || Math.floor(tick / 3) % 2 === 0;
  const blink = beat === 12 || beat === 13;
  sprite(ctx, x, y, DUENDE, { ...DUENDE_PAL, Y: flame ? CANDLE : CREAM, y: flame ? CREAM : CANDLE, E: blink ? ASH_DARK : CANDLE });
  if (beat >= 52 && beat <= 55) {
    const even = beat % 2 === 0;
    ctx.fillStyle = ASH;
    ctx.fillRect(x + 11, y + 7, 1, 1);
    ctx.fillRect(x + (even ? 11 : 12), y + 6, 1, 1);
    ctx.fillRect(x + (even ? 11 : 12), y + 5, 1, 1);
  }
}

// as chamas das velas e o halo delas na parede
function paintSticks(ctx: Ctx, fx: number, fy: number, tick: number, still: boolean) {
  sticksAt(fx, fy).forEach(([x, y], n) => {
    const tall = !still && (tick + n * 5) % 10 < 5;
    ctx.fillStyle = tall ? CREAM : CANDLE;
    ctx.fillRect(x + 1, y, 1, 1);
    if (tall) {
      ctx.fillStyle = CANDLE;
      ctx.fillRect(x + 1, y - 1, 1, 1);
    }
    ctx.fillStyle = 'rgba(255,181,71,0.16)';
    ctx.fillRect(x - 1, y - 2, 5, 4);
  });
}

// O de baixo: o objeto inteiro, parado (o brilho e o toque enxergam tudo).
function drawPortal(ctx: Ctx, fx: number, fy: number, level: 2 | 3, tone: (color: string) => string) {
  const [px, py] = pitAt(fx, fy);
  sprite(ctx, px, py, PIT, toned(PIT_PAL, tone));
  if (level === 3) {
    sticksAt(fx, fy).forEach(([x, y]) => sprite(ctx, x, y, STICK, toned(STICK_PAL, tone)));
    const [vx, vy] = vortexAt(fx, fy);
    portalOval(ctx, vx, vy, 0, tone);
  }
  const [dx, dy] = duendeAt(fx, fy);
  sprite(ctx, dx, dy, DUENDE, toned(DUENDE_PAL, tone));
}

// O de cima: o que se mexe, por cima do de baixo.
function paintPortal(ctx: Ctx, fx: number, fy: number, level: 2 | 3, tick: number, still: boolean) {
  paintPit(ctx, fx, fy, tick, still);
  if (level === 3) {
    paintSticks(ctx, fx, fy, tick, still);
    const [vx, vy] = vortexAt(fx, fy);
    paintVortex(ctx, vx, vy, tick, still, false);
  }
  paintDuende(ctx, fx, fy, tick, still);
}

registerFestArt({
  tree: {
    2: { rows: ROWS_2, w: ROWS_2[0].length, h: ROWS_2.length, lit: PALETTE_2, rest: resting(PALETTE_2) },
    3: { rows: ROWS_3, w: ROWS_3[0].length, h: ROWS_3.length, lit: PALETTE_3, rest: resting(PALETTE_3) },
  },
  paintTree,
  drawPortal,
  paintPortal,
});
