import { Grid, INK } from './pixel';
import type { Sky } from '../../lib/popcorn';
import type { Zone } from './species';

// Os desenhos de pixel do modal da Pipoqueira e do Aquário (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "a cobra, que agora está com bigode no estilo
// rubber hose cuphead misturado com habbo, é a nova estética desse modal" e,
// vendo a primeira versão (21h09): "Me arrependi de não usar visualmente o
// mesmo estilo habbo dos peixes. Mas pode manter o conceito, apenas quero a
// textura da arte coerente com o todo".
//
// O conceito é o de desenho animado dos anos 30 (olho de fatia de torta, braço
// de mangueira, luva branca, o bigodão e o chapéu-coco da Cobra); a textura é
// a de pixel dos peixes e do estúdio. Cada personagem tem dois quadros (o
// "de dois em dois" dos desenhos antigos), trocados pelo CSS.
// Tudo original: nenhum personagem de filme ou de jogo é copiado.

const CREAM = '#f3e7c9';
const RED = '#c8202f';
const BUTTER = '#f4c454';
const WHITE = '#fffdf4';
const KERNEL = '#fff8e0';
const TIN = '#c9cdd6';
const TIN_DARK = '#7b8090';
const PINK = '#e9a6a0';
const GREEN = '#3fa35c';
const BELLY = '#ddefc0';
const HAT = '#2b2333';
const SHADOW = 'rgba(27,20,32,0.22)';

// a luva branca de quatro dedos (x, y = o meio da palma)
function glove(g: Grid, x: number, y: number) {
  g.ball(x - 2, y - 3, 0.6, 0.6, WHITE);
  g.ball(x, y - 4, 0.6, 0.6, WHITE);
  g.ball(x + 2, y - 3, 0.6, 0.6, WHITE);
  g.ball(x, y, 2, 2, WHITE);
  g.dots(INK, x - 1, y + 1, x + 1, y + 1);
}
// o olho de fatia de torta: a pupila preta com um talho claro
function pieEye(g: Grid, x: number, y: number, white: string) {
  g.rect(x, y, 2, 4, INK);
  g.set(x + 1, y, white);
}

// As pipocas no vidro, de baixo para cima.
const PILE: [number, number][] = [
  [16, 47],
  [22, 47],
  [28, 47],
  [34, 47],
  [40, 47],
  [46, 47],
  [51, 47],
  [19, 42],
  [25, 42],
  [31, 42],
  [37, 42],
  [43, 42],
  [49, 42],
  [22, 37],
  [28, 37],
  [34, 37],
  [40, 37],
  [46, 37],
  [27, 33],
  [34, 33],
  [41, 33],
];

// A pipoqueira (66 × 74). `level` = saquinhos prontos; `cooking` = ainda estourando.
export function cartGrid(level: number, cap: number, cooking: boolean, happy: boolean, frame: number): Grid {
  const g = new Grid(66, 74);
  const b = frame ? -1 : 0;
  g.disc(33, 72, 26, 1, SHADOW);
  // os braços de mangueira e as luvas (a esquerda acena)
  g.hose(12, 42 + b, 4, 43 + b, 5, 33 + b - frame, INK, 2);
  glove(g, 5, 30 + b - frame * 2);
  g.hose(54, 42 + b, 62, 43 + b, 61, 34 + b, INK, 2);
  glove(g, 61, 31 + b);
  // as rodas (não balançam)
  g.ball(19, 66, 5, 5, CREAM);
  g.line(19, 62, 19, 70, INK);
  g.line(15, 66, 23, 66, INK);
  g.ball(19, 66, 1, 1, RED);
  g.ball(48, 68, 3, 3, CREAM);
  g.ball(48, 68, 0.6, 0.6, RED);
  // o carrinho de listras e a cara
  g.box(9, 51 + b, 48, 13, RED);
  g.rect(12, 51 + b, 3, 13, CREAM);
  g.rect(51, 51 + b, 3, 13, CREAM);
  g.box(21, 53 + b, 24, 9, CREAM);
  pieEye(g, 28, 55 + b, CREAM);
  pieEye(g, 36, 55 + b, CREAM);
  if (happy) {
    g.rect(30, 59 + b, 6, 1, INK);
    g.rect(31, 60 + b, 4, 1, INK);
  } else {
    g.dots(INK, 30, 59 + b, 31, 60 + b, 32, 60 + b, 33, 60 + b, 34, 60 + b, 35, 59 + b);
  }
  g.rect(23, 58 + b, 2, 2, PINK);
  g.rect(41, 58 + b, 2, 2, PINK);
  // o vidro, as pipocas e a panela pendurada
  g.box(12, 29 + b, 42, 21, '#fff6dc', false);
  const shown = Math.round(7 + (PILE.length - 7) * Math.min(1, level / Math.max(1, cap)));
  PILE.slice(0, shown).forEach(([x, y], i) => g.ball(x, y + b, 2, 2, i % 3 === 0 ? BUTTER : KERNEL));
  g.line(33, 29 + b, 33, 31 + b, INK);
  g.ball(33, 32 + b, 4, 3, TIN, 'b');
  if (cooking) {
    // as que estão estourando: pulam de um quadro para o outro
    const jump = frame
      ? [
          [24, 33],
          [44, 31],
          [38, 36],
        ]
      : [
          [27, 31],
          [41, 34],
          [30, 37],
        ];
    jump.forEach(([x, y]) => g.box(x, y + b, 2, 2, KERNEL));
  }
  g.rect(11, 28 + b, 44, 1, INK);
  g.rect(11, 50 + b, 44, 1, INK);
  g.rect(11, 28 + b, 1, 23, INK);
  g.rect(54, 28 + b, 1, 23, INK);
  // o toldo: a cúpula de listras em leque, a barra de meias-luas e a bolinha
  const cy = 22 + b;
  g.rect(14, cy + 1, 1, 6, INK);
  g.rect(51, cy + 1, 1, 6, INK);
  g.disc(33, cy, 29, 16, INK, 't');
  for (let y = cy - 15; y <= cy; y += 1) {
    const half = 28 * Math.sqrt(Math.max(0, 1 - ((y - cy) / 15.35) ** 2));
    for (let x = Math.ceil(33 - half); x <= Math.floor(33 + half); x += 1) {
      const t = (x - 33) / (half || 1);
      g.set(x, y, Math.min(6, Math.floor((t + 1) * 3.5)) % 2 ? CREAM : RED);
    }
  }
  for (let i = 0; i < 9; i += 1) g.ball(7 + i * 6.5, cy + 1, 2.4, 2, i % 2 ? RED : CREAM, 'b');
  g.ball(33, cy - 17, 1.5, 1.5, BUTTER);
  return g;
}

// A Cobra atrás da banca (62 × 60): chapéu-coco, bigodão, a ponta do rabo de luva.
export function cobraGrid(frame: number): Grid {
  const g = new Grid(62, 60);
  // o rabo, com a luva (acena)
  g.hose(44, 59, 58, 54, 52, 40 - frame, INK, 6);
  g.hose(44, 59, 58, 54, 52, 40 - frame, GREEN, 4);
  glove(g, 52, 35 - frame * 2);
  // o pescoço em S: primeiro o nanquim, depois o verde, depois as faixas da barriga
  const path: [number, number][] = [];
  for (let i = 0; i <= 40; i += 1) {
    const u = i / 40;
    path.push([26 + Math.sin(u * Math.PI * 1.6) * 7 - u * 2 + frame * (1 - u), 60 - u * 32]);
  }
  path.forEach(([x, y]) => g.disc(x, y, 7, 7, INK));
  path.forEach(([x, y]) => g.disc(x, y, 6, 6, GREEN));
  path.forEach(([x, y], i) => {
    if (i % 5 === 2 && i < 34) g.rect(Math.round(x) - 2, Math.round(y), 5, 1, BELLY);
  });
  // a cabeça
  const hx = 31 + frame;
  g.ball(hx, 21, 11, 8, GREEN);
  g.disc(hx + 1, 25, 7, 3, BELLY);
  g.ball(hx - 4, 18, 2.4, 3.4, WHITE);
  g.ball(hx + 4, 18, 2.4, 3.4, WHITE);
  pieEye(g, hx - 4, 17, WHITE);
  pieEye(g, hx + 4, 17, WHITE);
  g.dots(INK, hx - 8, 13, hx - 7, 12, hx - 6, 12, hx + 9, 13, hx + 8, 12, hx + 7, 12);
  g.dots(INK, hx - 1, 23, hx + 2, 23);
  // a língua (um quadro sim, um não)
  if (frame) g.dots(RED, hx, 29, hx, 30, hx, 31, hx - 1, 32, hx + 1, 32);
  // o bigodão de guidão
  g.disc(hx - 5, 27, 5, 1.6, INK);
  g.disc(hx + 6, 27, 5, 1.6, INK);
  g.dots(INK, hx - 11, 27, hx - 12, 26, hx - 13, 25, hx - 13, 24, hx - 12, 23, hx - 11, 23, hx - 12, 27);
  g.dots(INK, hx + 12, 27, hx + 13, 26, hx + 14, 25, hx + 14, 24, hx + 13, 23, hx + 12, 23, hx + 13, 27);
  // o chapéu-coco
  g.ball(hx, 12, 8, 8, HAT, 't');
  g.rect(hx - 8, 10, 17, 2, RED);
  g.ball(hx, 13, 12, 0.7, HAT);
  return g;
}

// O robô pipoqueiro (36 × 46): lata, barriga de saquinho, antena de lâmpada.
export function robotGrid(frame: number, off = false): Grid {
  const g = new Grid(36, 46);
  const b = frame && !off ? -1 : 0;
  g.disc(18, 44, 11, 1, SHADOW);
  // os braços de mangueira
  g.hose(9, 27 + b, 3, 27 + b, 4, 19 + b - frame, INK, 2);
  glove(g, 4, 16 + b - frame * 2);
  g.hose(27, 27 + b, 33, 29 + b, 32, 35 + b, INK, 2);
  glove(g, 32, 38 + b);
  // as pernas e os pés
  g.rect(13, 38 + b, 2, 4, INK);
  g.rect(21, 38 + b, 2, 4, INK);
  g.box(11, 42, 5, 1, TIN_DARK);
  g.box(20, 42, 5, 1, TIN_DARK);
  // a barriga: um saquinho de pipoca
  for (let y = 0; y < 16; y += 1) {
    const inset = Math.floor(y / 6);
    g.rect(8 + inset, 22 + b + y, 21 - inset * 2, 1, INK);
    for (let x = 9 + inset; x < 28 - inset; x += 1) g.set(x, 22 + b + y, (x - 9) % 5 < 2 ? RED : CREAM);
  }
  g.rect(9, 21 + b, 19, 1, INK);
  g.rect(11, 38 + b, 15, 1, INK);
  // a cabeça de lata
  g.box(10, 9 + b, 17, 11, TIN);
  pieEye(g, 14, 12 + b, TIN);
  pieEye(g, 21, 12 + b, TIN);
  g.dots(INK, 15, 17 + b, 16, 18 + b, 17, 18 + b, 18, 18 + b, 19, 18 + b, 20, 18 + b, 21, 17 + b);
  // 11/12/2026 (Bruno: o robô "vestido de pipoqueiro", "alterando o mínimo
  // possível do design dele"): o chapéu de papel listrado, de vendedor de
  // pipoca, com a faixa vermelha, e a gravata-borboleta. O resto é o de sempre.
  // o chapéu: a copa listrada afina para cima; a faixa vermelha passa um
  // ponto para fora da cabeça dos dois lados, para ler como chapéu
  const crown: [number, number][] = [
    [13, 23],
    [12, 24],
    [11, 25],
  ];
  g.rect(13, 4 + b, 11, 1, INK);
  crown.forEach(([x0, x1], i) => {
    const y = 5 + b + i;
    g.set(x0 - 1, y, INK);
    g.set(x1 + 1, y, INK);
    for (let x = x0; x <= x1; x += 1) g.set(x, y, x % 3 === 0 ? RED : WHITE);
  });
  g.rect(8, 8 + b, 21, 3, INK);
  g.rect(9, 8 + b, 19, 2, RED);
  g.rect(9, 8 + b, 19, 1, '#e0414e');
  // a gravata-borboleta, entre a cabeça e a barriga
  g.dots(INK, 15, 19 + b, 17, 19 + b, 19, 19 + b, 21, 19 + b, 15, 20 + b, 21, 20 + b, 15, 21 + b, 17, 21 + b, 19, 21 + b, 21, 21 + b);
  g.dots(RED, 16, 19 + b, 20, 19 + b, 16, 20 + b, 17, 20 + b, 18, 20 + b, 19, 20 + b, 20, 20 + b, 16, 21 + b, 20, 21 + b);
  g.set(18, 20 + b, '#8a1520');
  // a antena atravessa o chapéu
  g.rect(18, 3 + b, 1, 1, INK);
  g.ball(18, 1.5 + b, 1.5, 1.5, off ? '#8a6a22' : frame ? '#fff2a8' : BUTTER);
  return g;
}

// O saquinho de pipoca (11 × 14).
export function bagGrid(empty: boolean): Grid {
  const g = new Grid(11, 14);
  if (!empty) {
    g.ball(3, 3, 1, 1, KERNEL);
    g.ball(7, 3, 1, 1, KERNEL);
    g.ball(5, 2, 1, 1, BUTTER);
  }
  for (let y = 0; y < 8; y += 1) {
    const inset = y > 4 ? 1 : 0;
    g.rect(1 + inset, 5 + y, 9 - inset * 2, 1, INK);
    for (let x = 2 + inset; x < 9 - inset; x += 1) g.set(x, 5 + y, (x - 2) % 3 === 1 ? CREAM : RED);
  }
  g.rect(2, 4, 7, 1, INK);
  g.rect(3, 13, 5, 1, INK);
  return g;
}

// A isca: a minhoca no anzol (9 × 12).
export function baitGrid(): Grid {
  const g = new Grid(9, 12);
  g.dots(TIN_DARK, 5, 0, 5, 1, 5, 2, 5, 3, 5, 4, 5, 5, 5, 6, 4, 7, 3, 7, 2, 6);
  g.dots(PINK, 2, 5, 1, 6, 1, 7, 2, 8, 3, 8, 4, 9, 5, 10, 6, 10);
  g.outline();
  return g;
}

// O céu do boletim (13 × 13).
export function skyGrid(sky: Sky, night: boolean): Grid {
  const g = new Grid(13, 13);
  const cloud = (y: number) => {
    g.disc(4, y + 2, 2, 2, WHITE);
    g.disc(8, y + 1, 3, 3, WHITE);
    g.rect(2, y + 2, 10, 3, WHITE);
  };
  if (sky === 'clear') {
    if (night) {
      g.disc(6, 6, 4, 4, '#f4e9b0');
      g.disc(8, 5, 3, 3, null);
    } else {
      g.disc(6, 6, 3, 3, BUTTER);
      g.dots(BUTTER, 6, 0, 6, 12, 0, 6, 12, 6, 2, 2, 10, 10, 10, 2, 2, 10);
    }
  } else if (sky === 'wind') {
    g.rect(1, 3, 8, 1, WHITE);
    g.dots(WHITE, 9, 2, 9, 1, 8, 1);
    g.rect(2, 6, 10, 1, WHITE);
    g.rect(1, 9, 6, 1, WHITE);
    g.dots(WHITE, 7, 10, 7, 11, 6, 11);
  } else if (sky === 'fog') {
    g.rect(1, 2, 9, 1, '#b9b4c4');
    g.rect(3, 5, 9, 1, '#b9b4c4');
    g.rect(1, 8, 10, 1, '#b9b4c4');
    g.rect(4, 11, 7, 1, '#b9b4c4');
  } else {
    cloud(sky === 'cloudy' ? 3 : 1);
    if (sky === 'drizzle') g.dots('#2f86c8', 3, 8, 3, 9, 6, 9, 6, 10, 9, 8, 9, 9);
    if (sky === 'storm') g.dots(BUTTER, 7, 6, 6, 7, 5, 8, 6, 8, 7, 8, 6, 9, 5, 10);
  }
  g.outline();
  return g;
}

// O que distingue cada região do lago (26 × 15, encostado embaixo).
export function zoneGrid(zone: Zone): Grid {
  const g = new Grid(26, 15);
  const sand = '#e8d5a0';
  const rock = '#8c97a3';
  if (zone === 'reeds') {
    [4, 8, 17, 21].forEach((x, i) => {
      g.rect(x, 4 + (i % 2) * 2, 1, 11, '#2c5a3a');
      g.rect(x - 0, 2 + (i % 2) * 2, 1, 3, '#6b4420');
      g.set(x + 1, 3 + (i % 2) * 2, '#6b4420');
    });
  } else if (zone === 'spring') {
    g.rect(8, 5, 10, 10, rock);
    g.rect(6, 9, 14, 6, rock);
    g.rect(10, 5, 1, 10, WHITE);
    g.rect(13, 5, 1, 10, WHITE);
    g.rect(15, 5, 1, 10, WHITE);
    g.dots(WHITE, 4, 14, 5, 13, 20, 13, 21, 14);
  } else if (zone === 'rocks') {
    g.disc(7, 13, 5, 5, rock, 't');
    g.disc(17, 12, 6, 8, '#a9b4bf', 't');
    g.rect(2, 13, 22, 2, rock);
    g.dots(WHITE, 15, 6, 16, 6);
  } else if (zone === 'shallow') {
    g.disc(13, 15, 13, 5, sand, 't');
    g.dots(PINK, 8, 12, 7, 13, 8, 13, 9, 13, 8, 14);
    g.dots('#c9b176', 14, 12, 18, 13, 11, 13);
  } else if (zone === 'open') {
    for (const [x, y] of [
      [2, 6],
      [10, 6],
      [18, 6],
      [6, 11],
      [14, 11],
    ] as [number, number][])
      g.dots(WHITE, x, y + 1, x + 1, y, x + 2, y, x + 3, y + 1, x + 4, y + 1);
    return g;
  } else if (zone === 'pier') {
    g.rect(5, 8, 2, 7, '#3a2616');
    g.rect(19, 8, 2, 7, '#3a2616');
    g.rect(2, 4, 22, 4, '#9a6a3a');
    g.rect(2, 4, 22, 1, '#b98550');
    g.dots('#3a2616', 8, 5, 8, 6, 8, 7, 14, 5, 14, 6, 14, 7, 20, 5, 20, 6, 20, 7);
  } else if (zone === 'cove') {
    g.disc(2, 15, 14, 9, sand, 't');
    g.dots('#c9b176', 4, 10, 8, 12, 3, 13);
  } else if (zone === 'deep') {
    g.disc(13, 9, 10, 5, '#0e2a40');
    g.disc(13, 9, 7, 3, '#1c5f96');
    g.disc(13, 9, 4, 1.5, '#0e2a40');
    return g;
  } else {
    g.disc(13, 15, 11, 5, sand, 't');
    g.line(13, 11, 15, 3, '#6b4420', 2);
    g.dots('#2c7a43', 15, 2, 14, 1, 13, 1, 12, 2, 11, 3, 16, 1, 17, 1, 18, 2, 19, 3, 20, 4, 15, 1, 16, 3, 17, 4, 13, 3, 12, 4);
  }
  g.outline();
  return g;
}

// O lixo do lago (11 × 10): a bota, a latinha e a alga.
export function junkGrid(kind: 'boot' | 'weeds' | 'can'): Grid {
  const g = new Grid(11, 10);
  if (kind === 'boot') {
    g.rect(3, 1, 3, 5, '#6b4420');
    g.rect(3, 6, 6, 2, '#6b4420');
    g.rect(3, 8, 6, 1, '#3a2616');
  } else if (kind === 'can') {
    g.rect(3, 1, 5, 8, '#a9b4bf');
    g.rect(3, 3, 5, 1, RED);
    g.rect(3, 6, 5, 1, '#7b8090');
  } else {
    g.dots('#2c7a43', 2, 8, 2, 7, 3, 6, 3, 5, 2, 4, 5, 8, 5, 7, 5, 6, 6, 5, 6, 4, 5, 3, 5, 2, 8, 8, 8, 7, 7, 6, 8, 5, 8, 4);
  }
  g.outline();
  return g;
}

// Os sinais da superfície (dois quadros): as ondinhas, o brilho e a sombra.
export function signGrid(kind: 'ripple' | 'glint' | 'shadow', frame: number): Grid {
  const g = new Grid(17, 9);
  if (kind === 'ripple') {
    const rx = frame ? 7 : 4;
    const ry = frame ? 3 : 2;
    g.disc(8, 4, rx, ry, WHITE);
    g.disc(8, 4, rx - 1, ry - 1, null);
    if (frame) {
      g.disc(8, 4, 3, 1, WHITE);
      g.disc(8, 4, 2, 0.2, null);
    }
  } else if (kind === 'glint') {
    const c = '#fff6a0';
    if (frame) g.dots(c, 8, 1, 8, 2, 8, 3, 8, 4, 8, 5, 8, 6, 8, 7, 5, 4, 6, 4, 7, 4, 9, 4, 10, 4, 11, 4, 7, 3, 9, 3, 7, 5, 9, 5);
    else g.dots(c, 8, 3, 8, 4, 8, 5, 7, 4, 9, 4, 13, 1, 13, 2, 13, 3, 12, 2, 14, 2);
  } else {
    g.disc(frame ? 10 : 7, 4, 6, 2.4, 'rgba(8,24,44,0.6)');
    g.rect(frame ? 2 : 14, 3, 2, 3, 'rgba(8,24,44,0.6)');
  }
  return g;
}

// A boia (7 × 8) e uma mancha de limo (15 × 13).
export function bobberGrid(): Grid {
  const g = new Grid(7, 8);
  g.rect(3, 0, 1, 2, INK);
  g.disc(3, 4, 2, 2, WHITE);
  g.disc(3, 4, 2, 2, RED, 't');
  g.outline();
  return g;
}
export function algaeGrid(): Grid {
  const g = new Grid(15, 13);
  g.disc(7, 6, 5, 4, '#4f8a44');
  g.disc(4, 5, 2, 2, '#4f8a44');
  g.disc(10, 8, 2, 2, '#4f8a44');
  g.dots('#3f7a2c', 5, 4, 8, 6, 6, 8, 10, 5, 4, 7, 9, 9);
  g.dots('#7fb86a', 6, 3, 9, 4, 7, 7);
  g.outline('#1f4a1c');
  return g;
}

// O cartão de título atrás da pipoqueira: os raios, em pixel (60 × 56).
export function burstCanvas(): HTMLCanvasElement {
  const w = 60;
  const h = 56;
  const g = new Grid(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const angle = Math.atan2(y - h * 0.46, x - w / 2);
      g.set(x, y, Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 18) % 2 ? '#fbe6a8' : '#f8d57e');
    }
  }
  return g.toCanvas();
}

// O que cai (ou passa) sobre o lago, num ladrilho de 16 × 16 que se repete.
export function weatherGrid(sky: Sky): Grid | null {
  const g = new Grid(16, 16);
  const drop = 'rgba(255,253,244,0.7)';
  if (sky === 'drizzle') {
    for (const [x, y] of [
      [2, 1],
      [10, 9],
      [6, 13],
    ] as [number, number][])
      g.rect(x, y, 1, 3, drop);
  } else if (sky === 'storm') {
    for (const [x, y] of [
      [1, 0],
      [5, 6],
      [9, 2],
      [13, 9],
      [3, 11],
      [11, 13],
      [7, 9],
    ] as [number, number][])
      g.rect(x, y, 1, 4, drop);
  } else if (sky === 'wind') {
    g.rect(1, 3, 6, 1, drop);
    g.rect(9, 10, 5, 1, drop);
    g.rect(4, 14, 3, 1, drop);
  } else if (sky === 'fog') {
    g.rect(0, 2, 16, 3, 'rgba(255,253,244,0.5)');
    g.rect(0, 9, 16, 2, 'rgba(255,253,244,0.38)');
    g.rect(3, 13, 9, 2, 'rgba(255,253,244,0.5)');
  } else {
    return null;
  }
  return g;
}

// ---------------------------------------------------------------------------
// 11/12/2026: os ajustes do Bruno (10/12/2026, 22h35)
// ---------------------------------------------------------------------------

// Uma pipoca estourada (11 × 11): o símbolo do balão em cima da pipoqueira do
// estúdio. "O símbolo na pipoqueira deve ser parecido com o da ficha do jackpot
// em estilo de origem, porém com o símbolo de uma duas ou três pipocas".
export function kernelGrid(): Grid {
  const g = new Grid(11, 11);
  g.disc(3.5, 4, 2, 2, KERNEL);
  g.disc(7, 3.5, 2, 2, KERNEL);
  g.disc(5.5, 6.5, 2.5, 2, KERNEL);
  g.dots(BUTTER, 5, 8, 6, 8, 4, 5, 8, 5);
  g.dots(WHITE, 3, 3, 7, 2);
  g.outline();
  return g;
}

// O Guia de Pesca na vitrine (14 × 16): um livro azul com um peixe dourado na capa.
export function guideGrid(): Grid {
  const g = new Grid(14, 16);
  g.box(2, 1, 10, 13, '#2f63c8');
  g.rect(2, 1, 2, 13, '#1f3f8a');
  g.rect(11, 2, 1, 12, CREAM);
  g.rect(5, 12, 6, 1, CREAM);
  g.dots(BUTTER, 6, 5, 7, 5, 8, 5, 5, 6, 7, 6, 8, 6, 9, 6, 6, 7, 7, 7, 8, 7, 10, 5, 10, 7);
  g.set(6, 6, INK);
  return g;
}

// A Passagem (20 × 13, 11/12/2026): o bilhete de papel da Banca da Cobra para
// pescar em outra cidade. O canhoto picotado à direita e um aviãozinho no corpo.
export function ticketGrid(): Grid {
  const g = new Grid(20, 13);
  g.box(1, 2, 18, 9, CREAM);
  g.rect(1, 2, 18, 2, RED);
  // o picote do canhoto
  g.dots(INK, 14, 4, 14, 6, 14, 8, 14, 10);
  g.rect(15, 5, 3, 1, BUTTER);
  g.rect(15, 7, 3, 1, BUTTER);
  // o aviãozinho (de lado, bico para a direita, asas para trás)
  g.rect(4, 7, 8, 1, INK);
  g.dots(INK, 9, 6, 8, 6, 8, 5, 7, 5, 9, 8, 8, 8, 8, 9, 7, 9, 4, 6, 5, 6);
  return g;
}

// O Zima Blue (34 × 30): o limpador do aquário de quem trouxe um amigo. "Um
// limpador automático do aquário inspirado em love death and robots". É um
// robozinho de limpeza original (uma caixa azul baixa, de esteira, com uma
// lente só e a escova no braço de mangueira): o azul e o ofício vêm do conto;
// o desenho não copia o personagem.
const ZIMA = '#4fb4e8';
export function zimaGrid(frame: number, off = false): Grid {
  const g = new Grid(34, 30);
  const b = frame && !off ? -1 : 0;
  g.disc(16, 28, 11, 1, SHADOW);
  // a esteira
  g.box(7, 24, 18, 3, TIN_DARK);
  g.dots(INK, 9 + frame, 25, 13 + frame, 25, 17 + frame, 25, 21 + frame, 25);
  // o corpo
  g.box(6, 12 + b, 20, 11, off ? '#8fa3b0' : ZIMA);
  g.rect(6, 12 + b, 20, 2, off ? '#b7c6cf' : '#a8def7');
  g.rect(6, 21 + b, 20, 2, off ? '#64798a' : '#2a7fb5');
  // a lente
  g.ball(13, 17 + b, 2, 2, WHITE);
  g.rect(13, 16 + b, 2, 3, INK);
  g.set(14, 16 + b, WHITE);
  // a antena
  g.rect(20, 8 + b, 1, 3, INK);
  g.ball(20, 6 + b, 1.5, 1.5, off ? '#64798a' : frame ? '#e9fbff' : '#a8def7');
  // o braço de mangueira e a escova
  g.hose(26, 16 + b, 31, 15 + b, 30, 21 - frame, INK, 2);
  g.box(28, 23 - frame, 5, 2, CREAM);
  g.dots(INK, 28, 26 - frame, 30, 26 - frame, 32, 26 - frame);
  return g;
}
