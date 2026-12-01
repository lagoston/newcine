import type { ItemEnv, Kit } from './studio';
import { sprite, type Ctx } from './pixel';
import { TERROR_TAG, clampFestLevel, festLevel, type FestLevel } from './festLevel';
import { drawableLevel, festArt } from './festArtSlot';

// O portal do Clube do Terror (17/11/2026, noite): o vórtice.
//
// Pedido do Bruno: "Lembro-me que pedi para você fazer versões da caixa do
// clube do terror, troque essa caixa atual pela do nível 2, não estou
// gostando do design da atual." As versões são as do plano da festa sazonal
// (claude/festa-sazonal.md; protótipo em src/__preview_festa__/festaArt.ts):
// I a caixa velha de papelão, II o vórtice, III o duende porteiro. A caixa
// saiu e o vórtice entrou no lugar dela (o desenho dela está no histórico do
// git, em studio.ts, antes deste dia).
//
// O vórtice: o portal não coube mais na caixa. Ela estourou e ficou aberta no
// chão, em cruz; o portal fica em pé, flutuando acima dela, com o aro de luz
// de vela, o anel de sangue seco e três braços em espiral girando para dentro
// do miolo escuro. Um halo violeta respira atrás, dois retalhos de papelão
// giram em volta e brasas são sugadas para o centro.
//
// Diferença do protótipo: lá o portal se abria uma vez (a fenda virava oval)
// ao aparecer. Aqui o portal aberto, parado, vai também no desenho de baixo
// (drawTerrorPortal), porque o brilho de "tocável" e o toque pelo desenho só
// enxergam o desenho de baixo: sem isso, o brilho abraçaria só a caixa no
// chão. Com o portal sempre inteiro embaixo, a abertura não tem como aparecer.
//
// 01/12/2026, os três níveis (pedido do Bruno: "verifique também se a evolução
// dos itens Arvore de Natal e Portal do Terror estão confirmadas com 3 níveis
// em que cada ano que são ganhos novamente o item fica mais legal"). Como o
// vórtice já é o portal de todo mundo desde 17/11, a escada ficou:
//   I   (Deadly Sleeping, 2026)     o vórtice (o de cima);
//   II  (Deadly Sleeping II, 2027)  o duende porteiro, do protótipo: o portal
//       afunda e vira um poço no chão, e sai dele um duende com o resto da
//       caixa na cabeça, de lanterna na mão. A luz de vela sobe do poço;
//   III (Deadly Sleeping III, 2028) o portal guardado, desenho novo: o poço
//       com o porteiro embaixo, o vórtice aberto de novo por cima, comendo a
//       luz que sobe do poço, e duas velas acesas dos lados.
// O II e o III moram em festArt.ts e chegam sob demanda (festArtSlot.ts):
// enquanto não chegam, vale o I.
// O nível é o da tag mais alta (festLevel.ts). Como no vórtice, cada nível vai
// inteiro (parado) no desenho de baixo, para o brilho e o toque enxergarem o
// objeto todo; o de cima só redesenha o que se mexe por cima.
//
// drawPortalAt / paintPortalAt desenham a partir do meio do chão do objeto:
// servem ao estúdio e à sala do painel de Halloween da home (halloweenArt.ts).

const WHITE = '#FFFFFF';
const CANDLE = '#FFB547';
const CREAM = '#FFF3C4';
const BLOOD = '#8E1B2B';
const CRYPT = '#0F0811';
const VIOLET = '#351B4B';
const VIOLET_MID = '#63328F';
const CARD = '#94704A';
const CARD_DARK = '#785B40';
const TAPE = '#D9C9A0';

// o chão que cada nível ocupa no estúdio (ladrilhos) e a altura (pixels)
export const TERROR_SIZE: Record<FestLevel, { w: number; d: number; h: number }> = {
  1: { w: 1.2, d: 1.2, h: 34 },
  2: { w: 1.2, d: 1.2, h: 30 },
  3: { w: 1.2, d: 1.2, h: 42 },
};
export const TERROR_PORTAL = TERROR_SIZE[1];
// o nível que o portal desta pessoa mostra agora (o I enquanto o II ou o III não chegaram)
export const terrorLevelOf = (env: ItemEnv): FestLevel => drawableLevel(clampFestLevel(festLevel(env.world, TERROR_TAG))) as FestLevel;

// Um tom para todas as cores: na sala do painel de Halloween o portal fica
// apagado até a 2ª missão (a mesma ideia da árvore que só acende depois).
type Tone = (color: string) => string;
const same: Tone = (color) => color;
const toned = (palette: Record<string, string>, tone: Tone): Record<string, string> =>
  tone === same ? palette : Object.fromEntries(Object.entries(palette).map(([key, color]) => [key, tone(color)]));

// ---------------------------------------------------------------------------
// I. O vórtice
// ---------------------------------------------------------------------------
// a caixa estourada, aberta em cruz no chão
const CROSS = [
  '.............PPPP............',
  '........PPPPPkkkkPPPPP.......',
  '.....pPPPPPPkkkkkkPPPPPPp....',
  '...pPPPPPPPPPkkkkPPPPPPPPPp..',
  '.....pPPPTTPPPPPPPPTTPPPp....',
  '........pPPPPPPPPPPPPp.......',
  '.............pPPPp...........',
];
const CROSS_PAL: Record<string, string> = { P: CARD, p: CARD_DARK, k: '#1A0D14', T: TAPE };
// a largura do portal aberto (pixels)
const OPEN = 17;

// o portal oval, em pé: aro de vela, anel de sangue seco, fundo violeta, três
// braços em espiral para dentro e o miolo escuro. rot = quanto os braços giraram.
export function portalOval(ctx: Ctx, cx: number, cy: number, rot: number, tone: Tone = same) {
  const rx = OPEN / 2;
  const ry = 10;
  for (let dy = -ry; dy <= ry; dy += 1) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
      const nx = dx / (rx + 0.35);
      const ny = dy / (ry + 0.35);
      const r = Math.sqrt(nx * nx + ny * ny);
      if (r > 1) continue;
      let c: string;
      if (r > 0.86) c = CANDLE;
      else if (r > 0.7) c = BLOOD;
      else if (r < 0.26) c = CRYPT;
      else {
        const phase = Math.atan2(ny, nx) - 2.3 * Math.log(r) + rot;
        const arm = Math.cos(3 * phase);
        c = arm > 0.82 ? (r > 0.55 ? CREAM : CANDLE) : arm > 0.45 ? VIOLET_MID : VIOLET;
      }
      ctx.fillStyle = tone(c);
      ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
    }
  }
}

// o halo que respira, o portal girando e as brasas sugadas (o vórtice vivo)
export function paintVortex(ctx: Ctx, cx: number, cy: number, tick: number, still: boolean, shreds: boolean) {
  // o halo violeta atrás
  ctx.fillStyle = `rgba(168,85,247,${still || (tick >> 3) % 2 === 0 ? 0.14 : 0.22})`;
  for (let dy = -13; dy <= 13; dy += 1) {
    const half = Math.round(11.5 * Math.sqrt(Math.max(0, 1 - (dy * dy) / 169)));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
  const bits: [number, number, boolean][] = [];
  if (!still && shreds) {
    for (let j = 0; j < 2; j += 1) {
      const a = ((tick % 24) / 24) * Math.PI * 2 + j * Math.PI;
      bits.push([cx + Math.round(Math.cos(a) * 13), cy + 3 + Math.round(Math.sin(a) * 4), Math.sin(a) > 0]);
    }
  }
  const shred = ([sx, sy]: [number, number, boolean]) => {
    ctx.fillStyle = CARD;
    ctx.fillRect(sx, sy, 2, 1);
    ctx.fillStyle = CARD_DARK;
    ctx.fillRect(sx + 1, sy, 1, 1);
  };
  bits.filter((s) => !s[2]).forEach(shred);
  // o portal de novo por cima do halo (os braços na volta deste quadro)
  const pose = still ? 0 : (tick >> 1) % 6;
  portalOval(ctx, cx, cy, -(pose * Math.PI) / 9);
  if (!still) {
    // as brasas sugadas: três pixels de vela correm do aro até o miolo
    for (let j = 0; j < 3; j += 1) {
      const t = ((tick + j * 2) % 6) / 6;
      const a = (j * 2 * Math.PI) / 3 + t * 1.6 - (pose * Math.PI) / 9;
      ctx.fillStyle = t < 0.5 ? CANDLE : CREAM;
      ctx.fillRect(Math.round(cx + Math.cos(a) * 7 * (1 - t)), Math.round(cy + Math.sin(a) * 9 * (1 - t)), 1, 1);
    }
  }
  bits.filter((s) => s[2]).forEach(shred);
  // um brilho no miolo, de vez em quando
  if (!still && tick % 40 === 0) {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx, cy, 1, 1);
  }
}

// ---------------------------------------------------------------------------
// O desenho, a partir do meio do chão (fx, fy)
// ---------------------------------------------------------------------------
// O de baixo: o objeto inteiro, parado. `tone` apaga as cores (a sala do painel
// de Halloween antes da 2ª missão).
export function drawPortalAt(ctx: Ctx, fx: number, fy: number, level: FestLevel, tone: Tone = same) {
  const lv = drawableLevel(level);
  const extra = lv > 1 ? festArt() : null;
  if (extra) {
    extra.drawPortal(ctx, fx, fy, lv as 2 | 3, tone);
    return;
  }
  sprite(ctx, fx - 14, fy - 3, CROSS, toned(CROSS_PAL, tone));
  // a luz do portal no fundo da caixa
  if (tone === same) {
    ctx.fillStyle = 'rgba(255,181,71,0.22)';
    ctx.fillRect(fx - 3, fy - 2, 6, 2);
  }
  portalOval(ctx, fx, fy - 15, 0, tone);
}

// O de cima: o que se mexe. Parado ("reduzir movimento", o guia, o
// inventário): os halos acesos e só.
export function paintPortalAt(ctx: Ctx, fx: number, fy: number, level: FestLevel, tick: number, still: boolean) {
  const lv = drawableLevel(level);
  const extra = lv > 1 ? festArt() : null;
  if (extra) extra.paintPortal(ctx, fx, fy, lv as 2 | 3, tick, still);
  else paintVortex(ctx, fx, fy - 15, tick, still, true);
}

// ---------------------------------------------------------------------------
// No estúdio
// ---------------------------------------------------------------------------
// o meio do chão do objeto
const footOf = (k: Kit, x: number, y: number, level: FestLevel): [number, number] => {
  const size = TERROR_SIZE[level];
  const foot = k.iso(x + size.w / 2, y + size.d / 2, 0);
  return [Math.round(foot[0]), Math.round(foot[1])];
};

export function drawTerrorPortal(k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv) {
  const level = terrorLevelOf(env);
  const [fx, fy] = footOf(k, x, y, level);
  drawPortalAt(ctx, fx, fy, level);
}

export function paintTerrorPortal(k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv, tick: number, still: boolean) {
  const level = terrorLevelOf(env);
  const [fx, fy] = footOf(k, x, y, level);
  paintPortalAt(ctx, fx, fy, level, tick, still);
}
