import type { ItemEnv, Kit } from './studio';
import { pokeFrame, type Ctx, type Pt } from './pixel';
import { TREE_TAG, clampFestLevel, festLevel, type FestLevel } from './festLevel';
import { drawableLevel, festArt } from './festArtSlot';

// A árvore de latinha (28/11/2026): o objeto de Natal do estúdio.
//
// Pedido do Bruno (16/11): "uma tag de Natal deve dar o item árvore de Natal
// com latas de refri como efeito (que deve evoluir para uma árvore de Natal
// cada vez mais glamurosa por 3 anos)". E em 25/11: "O modal de Natal deve dar
// aquela arvorezinha de Natal de energético na tag 2".
//
// Quem dá: a 2ª tag do Natal, 🎄 Spark of Grace (avaliar um filme da Lista de
// Natal). A árvore fica no estúdio para sempre, como a tag.
//
// O desenho é o nível I do plano da festa (claude/festa-sazonal.md): um
// pinheirinho torto numa lata de tinta, enfeitado com latinhas e anéis de
// lata; a estrela recortada de uma lata. O brilho que passa de lata em lata
// faz as vezes do pisca-pisca que não havia.
//
// 01/12/2026, os três níveis (pedido do Bruno: "verifique também se a evolução
// dos itens Arvore de Natal e Portal do Terror estão confirmadas com 3 níveis
// em que cada ano que são ganhos novamente o item fica mais legal"). Os
// desenhos II e III são os do protótipo da festa (16/11; artefato "A festa no
// estúdio"), e moram em festArt.ts (chegam sob demanda: festArtSlot.ts):
//   I   (Spark of Grace, 2026)     a árvore de latinha;
//   II  (Spark of Grace II, 2027)  a árvore de pisca-pisca: as latinhas viram
//       bolas de ouro e vermelho, chegam o festão, as lâmpadas em três fases e
//       o vaso embrulhado;
//   III (Spark of Grace III, 2028) a árvore de gala: latas de filme douradas,
//       uma película dando a volta, as luzes trocando de cor, a saia de veludo
//       e a estrela de quatro pontas nas cores da lua da marca.
// O nível é o da tag mais alta (festLevel.ts). Cada nível ocupa um pouco mais
// de chão (TREE_SIZE).
//
// O mesmo desenho aparece em dois lugares: no chão do estúdio (drawStudioTree)
// e na cena do painel de Natal da home (blitTree, com o canto em pixels).
//
// 28/11/2026 (tarde), outro pedido dele: "A árvore de Natal no estúdio deve dar
// um presente de Natal todo dia 25 de todo mês, uma raspadinha. Dia 26 ela
// some." Com um presente esperando (env.extras.treeGift, que vem de
// lib/treeGift.ts), um embrulho vermelho de fita dourada aparece ao pé da
// árvore, com um brilho piscando no laço, e a árvore acende mesmo fora da
// época. Tocar nela abre a raspadinha (useStudioDoors). Raspou, o embrulho some.

const WHITE = '#FFFFFF';

const ROWS = [
  '.......H.......',
  '......HxH......',
  '.......H.......',
  '.......G.......',
  '......GgG......',
  '.....DGgGG.....',
  '....DGG.GGG....',
  '......DWG.HH...',
  '.....DGgGGRR...',
  '....DGGgGGRRG..',
  '...DGH.GgH.GGH.',
  '..HH.GGgGGGG...',
  '..VVDGGgG.GGG..',
  '..VVGG.gGGGHH..',
  '.DGGGGGgGGGSSG.',
  'DGG.GGgGGG.SSGG',
  '....D..W..D....',
  '.......W.......',
  '...aHHHHHHHa...',
  '...aAAAAAAAH...',
  '...aPPPPPPPH...',
  '...aPPPPPPPH...',
  '...aAAAAAAAH...',
  '...aAAAAAAAH...',
  '....aaaaaaa....',
];
const PALETTE: Record<string, string> = {
  H: '#D8DCE6', x: '#E5484D', G: '#3C8A4E', g: '#5DA86A', D: '#275F38', W: '#6A4630',
  R: '#E5484D', V: '#2FB36B', S: '#C9CFDB', A: '#9AA3B5', a: '#6B7285', P: '#F3EAD3',
};
// fora da época a árvore descansa: as mesmas cores, mais apagadas
const RESTING: Record<string, string> = {
  H: '#9EA3B0', x: '#9C3B40', G: '#2F6B3E', g: '#427F50', D: '#1F4A2D', W: '#523728',
  R: '#9C3B40', V: '#2A7F52', S: '#9096A3', A: '#747B8B', a: '#525869', P: '#B5AE9D',
};

interface TreeArt {
  rows: string[];
  w: number;
  h: number;
  lit: Record<string, string>;
  rest: Record<string, string>;
}
const ART_1: TreeArt = { rows: ROWS, w: ROWS[0].length, h: ROWS.length, lit: PALETTE, rest: RESTING };
// O desenho de um nível. O II e o III chegam sob demanda (festArtSlot.ts):
// enquanto não chegam, vale o I.
export const treeArt = (level: number | null | undefined): TreeArt => {
  const lv = drawableLevel(clampFestLevel(level));
  const extra = festArt();
  return lv > 1 && extra ? extra.tree[lv as 2 | 3] : ART_1;
};

export const TREE_W = ROWS[0].length;
export const TREE_H = ROWS.length;
// o chão que ela ocupa no estúdio (ladrilhos) e a altura (pixels), por nível
export const TREE_SIZE: Record<FestLevel, { w: number; d: number; h: number }> = {
  1: { w: 0.8, d: 0.8, h: 26 },
  2: { w: 1, d: 1, h: 30 },
  3: { w: 1.2, d: 1.2, h: 35 },
};
export const CHRISTMAS_TREE = TREE_SIZE[1];
// o nível que a árvore desta pessoa mostra agora (o I enquanto o II ou o III não chegaram)
export const treeLevelOf = (env: ItemEnv): FestLevel => drawableLevel(clampFestLevel(festLevel(env.world, TREE_TAG))) as FestLevel;

// o canto de cima à esquerda de cada latinha (grupo de uma letra)
const corners = (letter: string): Pt[] => {
  const out: Pt[] = [];
  ROWS.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== letter) continue;
      if (row[x - 1] === letter || ROWS[y - 1]?.[x] === letter) continue;
      out.push([x, y]);
    }
  });
  return out;
};
// a ordem do brilho: vermelha → prata → verde → vermelha
const CANS: Pt[] = [corners('R')[0], corners('S')[0], corners('V')[0], corners('R')[0]];
const STAR: Pt[] = [[7, 0], [6, 1], [8, 1], [7, 2]];

// A época da árvore: de 1º/12 ao Dia de Reis (6/1), no calendário de Brasília.
export function treeSeason(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return month === 12 || (month === 1 && day <= 6);
}

// O desenho parado, com o canto de cima à esquerda em (px, py).
export function blitTree(ctx: Ctx, px: number, py: number, lit = true, level: number = 1): void {
  const art = treeArt(level);
  const palette = lit ? art.lit : art.rest;
  const x0 = Math.round(px);
  const y0 = Math.round(py);
  art.rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = palette[row[rx]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + rx, y0 + ry, 1, 1);
    }
  });
}

// O que se mexe. `burst` (0 a 7, ou -1) é o toque: as luzes e a estrela
// piscam juntas por um instante. Parada ou fora da época, nada se mexe.
// No I, a luz passando de latinha em latinha e, de vez em quando, a estrela;
// no II e no III, o que festArt.ts desenha.
export function paintTreeFx(ctx: Ctx, px: number, py: number, tick: number, still: boolean, lit = true, burst = -1, level: number = 1): void {
  const x0 = Math.round(px);
  const y0 = Math.round(py);
  const dot = (p: Pt, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x0 + p[0], y0 + p[1], 1, 1);
  };
  const lv = drawableLevel(clampFestLevel(level));
  const extra = lv > 1 ? festArt() : null;
  const tapped = !still && burst >= 0 && burst < 8;
  if (extra) {
    if (tapped) {
      if (burst % 2 === 0) extra.paintTree(ctx, x0, y0, tick, lv as 2 | 3, true);
      return;
    }
    if (!still && lit) extra.paintTree(ctx, x0, y0, tick, lv as 2 | 3, false);
    return;
  }
  if (tapped) {
    if (burst % 2 === 0) {
      CANS.forEach((p) => dot(p, WHITE));
      STAR.forEach((p) => dot(p, WHITE));
    }
    return;
  }
  if (still || !lit) return;
  dot(CANS[(tick >> 1) % 4], WHITE);
  if (tick % 32 < 2) STAR.forEach((p) => dot(p, WHITE));
}

// ---------------------------------------------------------------------------
// O presente do dia 25
// ---------------------------------------------------------------------------
// o embrulho, encostado no lado direito da lata (o canto dele dentro do desenho da árvore)
const GIFT = ['.Y.Y..', '..Y...', 'RRYRRR', 'RRYRRR', 'YYYYYY', 'RRYRRR', 'rrYrrr'];
const GIFT_COLORS: Record<string, string> = { R: '#E5484D', r: '#B4343C', Y: '#F5C451' };
// I: encostado no lado direito da lata; II e III: no pé da árvore, à direita
// (o laço cobre a ponta de um galho)
const giftAt = (level: FestLevel): Pt => {
  const art = treeArt(level);
  return level === 1 ? [12, TREE_H - GIFT.length] : [art.w - 2, art.h - GIFT.length];
};

function blitGift(ctx: Ctx, px: number, py: number, level: FestLevel): void {
  const at = giftAt(level);
  const x0 = Math.round(px) + at[0];
  const y0 = Math.round(py) + at[1];
  // a sombra no chão
  ctx.fillStyle = 'rgba(8,5,18,0.35)';
  ctx.fillRect(x0, y0 + GIFT.length, 7, 1);
  GIFT.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = GIFT_COLORS[row[rx]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + rx, y0 + ry, 1, 1);
    }
  });
}
// o brilho no laço: uma estrelinha de 3 pixels que acende e apaga
function paintGiftFx(ctx: Ctx, px: number, py: number, tick: number, level: FestLevel): void {
  const beat = tick % 16;
  if (beat >= 6) return;
  const at = giftAt(level);
  const x = Math.round(px) + at[0] + 2;
  const y = Math.round(py) + at[1] - 2;
  ctx.fillStyle = WHITE;
  ctx.fillRect(x, y, 1, 1);
  if (beat >= 2 && beat < 4) {
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
  }
}

// ---------------------------------------------------------------------------
// No estúdio
// ---------------------------------------------------------------------------
const cornerOf = (k: Kit, x: number, y: number, level: FestLevel): { at: Pt; foot: Pt } => {
  const size = TREE_SIZE[level];
  const art = treeArt(level);
  const foot = k.iso(x + size.w / 2, y + size.d / 2, 0);
  return { foot, at: [Math.round(foot[0] - (art.w - 1) / 2), Math.round(foot[1]) + 2 - art.h] };
};

// com um presente esperando a árvore acende, mesmo fora da época
const litNow = (env: ItemEnv): boolean => treeSeason() || Boolean(env.extras.treeGift);

export function drawStudioTree(k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv): void {
  const level = treeLevelOf(env);
  const { at, foot } = cornerOf(k, x, y, level);
  // a sombra no chão (cresce com a árvore; no nível I, a de sempre)
  const half = level === 1 ? 6 : Math.round(treeArt(level).w * 0.4);
  ctx.fillStyle = 'rgba(8,5,18,0.35)';
  ctx.fillRect(Math.round(foot[0] - half), Math.round(foot[1]), half * 2, 2);
  ctx.fillRect(Math.round(foot[0] - half + 2), Math.round(foot[1]) + 2, half * 2 - 4, 1);
  blitTree(ctx, at[0], at[1], litNow(env), level);
  if (env.extras.treeGift) blitGift(ctx, at[0], at[1], level);
}

export function paintStudioTree(k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv, tick: number, still: boolean): void {
  const level = treeLevelOf(env);
  const { at } = cornerOf(k, x, y, level);
  paintTreeFx(ctx, at[0], at[1], tick, still, litNow(env), still ? -1 : pokeFrame('tree'), level);
  if (env.extras.treeGift && !still) paintGiftFx(ctx, at[0], at[1], tick, level);
}
