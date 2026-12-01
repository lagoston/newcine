import { drawPortalAt, paintPortalAt } from '../personaWorld/terrorPortal';
import { clampFestLevel } from '../personaWorld/festLevel';
import type { PixelCtx } from './christmasArt';

// A sala de Halloween em pixels (01/12/2026): a cena do painel de Halloween da
// home, no mesmo molde da sala de Natal (christmasArt.ts).
//
// Pedido do Bruno (01/12/2026, 11h14): "Atualize o modal de halloween seguindo
// o novo padrão que você consolidou para o evento de natal e todos os nossos
// futuros eventos". O padrão: em cima, uma sala em pixel que conta o progresso
// sem texto; embaixo, as três missões e o botão do que fazer agora; a lista de
// filmes numa prateleira própria da home.
//
// A cena:
//   • três abóboras na prateleira, uma por missão (🤡 Scary Clown, ⚰️ Deadly
//     Sleeping, 🎃 Headless Horseman): apagada = ainda não; a da vez com a cor
//     dela e um ponto de vela; conquistada = o rosto entalhado aceso;
//   • o portal do Clube do Terror no nível da edição (o mesmo do estúdio,
//     terrorPortal.ts): apagado até a 2ª missão, aceso e girando depois;
//   • o caldeirão borbulhando no fogo, a lua com morcegos na janela, a teia
//     com a aranha no canto e as bandeirinhas no alto.
// Só retângulos de 1 pixel (fillStyle, globalAlpha, fillRect), como a de Natal.

export const ROOM_H = 64;
const FLOOR_Y = ROOM_H - 10;

const WALL = '#1C1030';
const WALL_LINE = '#170C29';
const PANEL = '#24163C';
const RAIL = '#34224F';
const FLOOR = '#1F1416';
const FLOOR_LINE = '#170E10';
const FLOOR_EDGE = '#33202A';
const WOOD = '#5A3A2A';
const WOOD_DARK = '#3E271C';
const NIGHT = '#0A0820';
const MOON = '#F3EAD3';
const MOON_SHADE = '#D9C9A0';
const CANDLE = '#FFB547';
const CREAM = '#FFF3C4';
const IRON = '#2A2433';
const IRON_LIT = '#4A4058';
const BREW = '#7BD95A';
const BREW_LIGHT = '#B8F59A';
const WEB = '#8C84A8';

// as cores das três missões (as das abóboras e das linhas do painel)
export const PUMPKIN_COLORS = ['#FF8A1F', '#A855F7', '#5FB84A'];
const PUMPKIN_RIBS = ['#C2560F', '#7A33C2', '#3E8A2E'];
const FLAGS = ['#FF8A1F', '#7B3FB0', '#0E0A18'];

const mix = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${[16, 8, 0].map((shift) => ch(shift).toString(16).padStart(2, '0')).join('')}`;
};

const rect = (ctx: PixelCtx, x: number, y: number, w: number, h: number, color: string) => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

const rows = (ctx: PixelCtx, x: number, y: number, art: string[], palette: Record<string, string>) => {
  art.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = palette[row[rx]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x) + rx, Math.round(y) + ry, 1, 1);
    }
  });
};

// a abóbora (9 × 7): S o cabinho, O a casca, o os gomos
const PUMPKIN = ['....S....', '..OOSOO..', '.OoOOOoO.', 'OOoOOOoOO', 'OOoOOOoOO', '.OoOOOoO.', '..OOOOO..'];
// o rosto entalhado: os olhos, o nariz e a boca com um dente no meio
const FACE: [number, number][] = [[2, 2], [6, 2], [2, 3], [3, 3], [5, 3], [6, 3], [4, 4], [2, 5], [3, 5], [5, 5], [6, 5]];
// o caldeirão (15 × 10): K o ferro, k o reflexo, g a poção
const CAULDRON = [
  '.KKKKKKKKKKKKK.',
  'KgggggggggggggK',
  '.KKKKKKKKKKKKK.',
  'KKKKKKKKKKKKKKK',
  'KKKkKKKKKKKKKKK',
  'KKkKKKKKKKKKKKK',
  'KKKKKKKKKKKKKKK',
  '.KKKKKKKKKKKKK.',
  '..KKKKKKKKKKK..',
  '..K.........K..',
];
// o morcego, de asas abertas e fechadas
const BAT_UP = ['B...B', 'BBBBB', '.B.B.'];
const BAT_DOWN = ['.BBB.', 'BBBBB', 'B...B'];

export interface HalloweenRoomState {
  // as três missões, na ordem: conquistada?
  done: [boolean, boolean, boolean];
  // a missão em andamento (0, 1, 2) ou -1 (tudo feito)
  current: number;
  // o nível da edição (I, II, III): o desenho do portal
  level: number;
  // o relógio da cena (anda 1 por quadro); 0 = parada
  tick: number;
}

// onde ficam as coisas numa cena de `width` pixels (quem desenha a mariposa precisa saber)
export function roomLayout(width: number) {
  const center = Math.round(width / 2);
  const shelfY = FLOOR_Y - 27;
  return {
    center,
    shelfY,
    // o meio do chão do portal
    portalX: Math.max(17, Math.round(width * 0.15)),
    portalY: FLOOR_Y + 3,
    windowX: Math.min(width - 28, Math.round(width * 0.84) - 12),
    // onde a mariposa paira: acima da prateleira, à direita das abóboras
    mothX: center + 20,
    mothY: shelfY - 9,
  };
}

export function drawHalloweenRoom(ctx: PixelCtx, width: number, state: HalloweenRoomState): void {
  const { tick } = state;
  const moving = tick > 0;
  const at = roomLayout(width);
  const level = clampFestLevel(state.level);
  ctx.globalAlpha = 1;

  // ---- a parede, o lambri e o chão ----
  rect(ctx, 0, 0, width, FLOOR_Y, WALL);
  for (let x = 9; x < width; x += 14) rect(ctx, x, 2, 1, 38, WALL_LINE);
  rect(ctx, 0, 40, width, FLOOR_Y - 40, PANEL);
  rect(ctx, 0, 40, width, 1, RAIL);
  rect(ctx, 0, 0, width, 2, RAIL);
  rect(ctx, 0, FLOOR_Y, width, ROOM_H - FLOOR_Y, FLOOR);
  rect(ctx, 0, FLOOR_Y, width, 1, FLOOR_EDGE);
  for (let y = FLOOR_Y + 3; y < ROOM_H; y += 3) rect(ctx, 0, y, width, 1, FLOOR_LINE);

  // ---- a teia no canto e a aranha ----
  for (let i = 0; i < 12; i += 1) {
    rect(ctx, i, 2 + i, 1, 1, WEB);
    rect(ctx, 2 + Math.floor(i * 0.5), 2 + i, 1, 1, WEB);
    rect(ctx, i, 2 + Math.floor(i * 0.5), 1, 1, WEB);
  }
  [4, 8].forEach((r) => {
    for (let i = 0; i <= r; i += 1) rect(ctx, i, 2 + r - Math.floor(i * 0.7), 1, 1, WEB);
  });
  const drop = 13 + (moving ? Math.round(Math.sin(tick / 9) * 3) : 0);
  rect(ctx, 14, 2, 1, drop, WEB);
  rect(ctx, 13, 2 + drop, 3, 2, '#120A1E');
  rect(ctx, 12, 2 + drop, 1, 1, '#120A1E');
  rect(ctx, 16, 2 + drop + 1, 1, 1, '#120A1E');
  rect(ctx, 14, 2 + drop, 1, 1, '#E5484D');

  // ---- a janela, com a lua e os morcegos ----
  const wx = at.windowX;
  const wy = 12;
  rect(ctx, wx, wy, 24, 21, WOOD);
  rect(ctx, wx + 1, wy + 1, 22, 18, NIGHT);
  // a lua cheia, com as manchas
  for (let dy = -5; dy <= 5; dy += 1) {
    const half = Math.round(Math.sqrt(Math.max(0, 30 - dy * dy)));
    rect(ctx, wx + 16 - half, wy + 7 + dy, half * 2 + 1, 1, MOON);
  }
  rect(ctx, wx + 14, wy + 5, 2, 2, MOON_SHADE);
  rect(ctx, wx + 18, wy + 8, 2, 1, MOON_SHADE);
  rect(ctx, wx + 15, wy + 10, 1, 1, MOON_SHADE);
  // dois morcegos atravessando (parados: um na frente da lua)
  [0, 11].forEach((offset, n) => {
    const travel = moving ? (Math.floor(tick / 2) + offset * 3) % 30 : 8 + n * 6;
    const bx = wx + 1 + ((travel + n * 13) % 22) - 2;
    const by = wy + 3 + n * 6 + (moving && tick % 6 < 3 ? 1 : 0);
    if (bx < wx + 1 || bx > wx + 18) return;
    rows(ctx, bx, by, moving && (tick + n * 2) % 4 < 2 ? BAT_DOWN : BAT_UP, { B: '#0E0A18' });
  });
  rect(ctx, wx + 12, wy + 1, 1, 18, WOOD);
  rect(ctx, wx + 1, wy + 9, 22, 1, WOOD);
  rect(ctx, wx - 1, wy + 20, 26, 2, WOOD_DARK);
  // uma vela no parapeito
  rect(ctx, wx + 3, wy + 16, 2, 4, '#F3EAD3');
  rect(ctx, wx + 3, wy + 15, 2, 1, moving && tick % 6 < 3 ? CREAM : CANDLE);

  // ---- a prateleira com as três abóboras (as três missões) ----
  const cx = at.center;
  const sy = at.shelfY;
  rect(ctx, cx - 26, sy, 52, 3, WOOD);
  rect(ctx, cx - 26, sy + 2, 52, 1, WOOD_DARK);
  // as mãos-francesas
  [-22, 21].forEach((dx) => {
    rect(ctx, cx + dx, sy + 3, 1, 5, WOOD_DARK);
    rect(ctx, cx + dx + (dx < 0 ? 1 : -1), sy + 3, 1, 3, WOOD_DARK);
  });
  [-15, 0, 15].forEach((dx, index) => {
    const done = state.done[index];
    const current = state.current === index;
    const base = PUMPKIN_COLORS[index];
    const rib = PUMPKIN_RIBS[index];
    const awake = done || current;
    const px = cx + dx - 4;
    const py = sy - PUMPKIN.length;
    if (done) {
      // a luz da vela vazando em volta (um oval em degraus, não um quadrado)
      ctx.globalAlpha = moving && (tick + index * 3) % 10 < 5 ? 0.24 : 0.17;
      [5, 9, 11, 13, 13, 11, 9].forEach((w, r) => rect(ctx, px + 4 - (w - 1) / 2, py - 1 + r, w, 1, CANDLE));
      ctx.globalAlpha = 1;
    }
    rows(ctx, px, py, PUMPKIN, {
      O: awake ? base : mix(base, PANEL, 0.72),
      o: awake ? rib : mix(rib, PANEL, 0.72),
      S: awake ? '#3C8A4E' : mix('#3C8A4E', PANEL, 0.7),
    });
    if (done) {
      const flick = moving && (tick + index * 4) % 7 < 3;
      FACE.forEach(([fx, fy], n) => rect(ctx, px + fx, py + fy, 1, 1, (n + (flick ? 1 : 0)) % 3 === 0 ? CREAM : CANDLE));
    } else if (current && moving && tick % 12 < 6) {
      // a da vez chama com um ponto de luz
      rect(ctx, px + 4, py - 2, 1, 1, CANDLE);
    }
  });

  // ---- o caldeirão no fogo, embaixo da prateleira ----
  const kx = cx - 7;
  const ky = FLOOR_Y - CAULDRON.length;
  // o fogo entre os pés
  for (let dx = 3; dx <= 11; dx += 1) {
    const flick = moving && (tick + dx * 3) % 4 < 2 ? 1 : 0;
    const h = 2 + ((dx * 5) % 3) + flick;
    rect(ctx, kx + dx, FLOOR_Y - h, 1, h, '#E5622A');
    rect(ctx, kx + dx, FLOOR_Y - 1, 1, 1, CANDLE);
  }
  ctx.globalAlpha = moving && tick % 8 < 4 ? 0.2 : 0.14;
  rect(ctx, cx - 16, FLOOR_Y + 1, 32, 4, '#F5A14A');
  ctx.globalAlpha = 1;
  rows(ctx, kx, ky, CAULDRON, { K: IRON, k: IRON_LIT, g: BREW });
  // as bolhas subindo da poção
  [3, 7, 11].forEach((bx, n) => {
    const rise = moving ? (tick + n * 5) % 9 : 2 + n;
    if (rise > 6) return;
    rect(ctx, kx + bx, ky - rise, 1, 1, rise > 4 ? BREW : BREW_LIGHT);
  });
  if (!moving || tick % 18 < 9) rect(ctx, kx + 5, ky + 1, 2, 1, BREW_LIGHT);

  // ---- o portal do Clube, no nível da edição ----
  const lit = state.done[1];
  const c = ctx as unknown as CanvasRenderingContext2D;
  if (lit) {
    drawPortalAt(c, at.portalX, at.portalY, level);
    paintPortalAt(c, at.portalX, at.portalY, level, tick, !moving);
  } else {
    drawPortalAt(c, at.portalX, at.portalY, level, (color) => mix(color, PANEL, 0.68));
  }

  // ---- as bandeirinhas, por cima de tudo ----
  for (let x = 0; x < width; x += 1) {
    const sag = Math.round(3 * Math.sin((Math.PI * (x % 28)) / 28));
    rect(ctx, x, 4 + sag, 1, 1, '#0A0612');
    if (x % 7 === 2) {
      // um triângulo de ponta para baixo; de vez em quando a ponta balança
      const color = FLAGS[Math.floor(x / 7) % 3];
      const sway = moving && (Math.floor(x / 7) + Math.floor(tick / 6)) % 5 === 0 ? 1 : 0;
      rect(ctx, x, 5 + sag, 5, 1, color);
      rect(ctx, x + 1, 6 + sag, 3, 1, color);
      rect(ctx, x + 2 + sway, 7 + sag, 1, 1, color);
    }
  }
}
