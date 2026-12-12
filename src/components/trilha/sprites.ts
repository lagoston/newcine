import { Grid, INK } from '../popcorn/pixel';
import type { CharId, EnemyId, ItemId, RegionId, TileKind, TrapId } from '../../lib/trilha';

// Os desenhos de pixel da Trilha do Brejo (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// "Habbo de sempre" = a mesma grade pequena da Pipoqueira (popcorn/pixel.ts),
// ampliada por um número inteiro, com o contorno de nanquim de um ponto e três
// tons por material (sombra, base, luz). "Dark Fantasy" = o pântano à noite:
// musgo fundo, violeta, petróleo, osso, ferrugem. "Frutiger Aero" = o brilho
// vítreo: um reflexo branco-azulado em arco no canto de cima do que é liso,
// bolhas e gotas, e a bioluminescência água-viva com halo.
//
// Tudo aqui é ORIGINAL e genérico: um burro de carga, um vaga-lume, um ogro
// eremita cor de pedra... Nenhuma figura copia a silhueta, a roupa ou as cores
// do personagem de um filme (o catálogo só aponta para um filme com pântano).
// Cada personagem tem dois quadros que mudam pouco: um balanço de um ponto, um
// piscar, a luz que pulsa. Parado no primeiro quadro, continua legível.

// ---------------------------------------------------------------------------
// A paleta
// ---------------------------------------------------------------------------
const PETROL = '#143642';
const TEAL = '#1f5a66';
const TEAL_L = '#2a8f96';
const MOSS = '#2f5d3a';
const MOSS_D = '#1d3f2a';
const MOSS_L = '#6fae5a';
const MUD = '#4a3b2a';
const MUD_D = '#2e2419';
const MUD_L = '#6b563c';
const BONE = '#e9e2c8';
const BONE_D = '#b9ae8c';
const AQUA = '#5ef2e0';
const AQUA_D = '#2fb9ad';
const GLOW = '#c9fff4';
const MINT = '#9bffcb';
const VIOLET = '#5b3f8c';
const VIOLET_D = '#3a2860';
const VIOLET_L = '#8a68c4';
const FUNGUS = '#c05ad6';
const EMBER = '#ff9a3c';
const EMBER_D = '#d8551f';
const GOLD = '#f4c454';
const GOLD_D = '#b8862e';
const RUST = '#a4532c';
const RUST_D = '#6e3319';
const RUST_L = '#c9773f';
const WOOD = '#7d5230';
const WOOD_D = '#55361f';
const WOOD_L = '#a87a48';
const TIN = '#c9cdd6';
const TIN_D = '#7b8090';
const WHITE = '#fffdf4';
// o reflexo vítreo (branco puxado para o azul)
const GLASS = '#eaf8ff';
const RED = '#e0303a';
const PINK = '#e58aa0';
const SHADOW = 'rgba(8,12,18,0.4)';

// três tons de um material: [sombra, base, luz]
type Tones = [string, string, string];
const T_WOOD: Tones = [WOOD_D, WOOD, WOOD_L];
const T_MUD: Tones = [MUD_D, MUD, MUD_L];
const T_LEATHER: Tones = [RUST_D, RUST, RUST_L];
const T_BONE: Tones = ['#978c6c', BONE_D, BONE];

// ---------------------------------------------------------------------------
// As ferramentas (em cima da Grid da Pipoqueira; nenhuma grade nova)
// ---------------------------------------------------------------------------
const hexRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
const mix = (under: string, over: string, a: number) => {
  const u = hexRgb(under);
  const o = hexRgb(over);
  return `#${u.map((v, i) => Math.round(v * (1 - a) + o[i] * a).toString(16).padStart(2, '0')).join('')}`;
};

const inDisc = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => {
  const dx = (x - cx) / (rx + 0.35);
  const dy = (y - cy) / (ry + 0.35);
  return dx * dx + dy * dy <= 1;
};

// uma bola de três tons: a luz vem de cima e da esquerda, a sombra fica embaixo
// e à direita (é o que dá o volume "Habbo" sem degradê)
function orb(g: Grid, cx: number, cy: number, rx: number, ry: number, t: Tones, ink = true) {
  if (ink) g.disc(cx, cy, rx + 1, ry + 1, INK);
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      if (!inDisc(x, y, cx, cy, rx, ry)) continue;
      let c = t[1];
      if (!inDisc(x + 1, y + 1.4, cx, cy, rx, ry)) c = t[0];
      else if (rx >= 2.5 && !inDisc(x - 1, y - 1.4, cx, cy, rx, ry)) c = t[2];
      g.set(x, y, c);
    }
  }
}

// uma caixa de três tons com o contorno de nanquim
function slab(g: Grid, x: number, y: number, w: number, h: number, t: Tones, round = true) {
  g.box(x, y, w, h, t[1], round);
  g.rect(x, y + h - 1, w, 1, t[0]);
  g.rect(x + w - 1, y, 1, h, t[0]);
  g.rect(x, y, w - 1, 1, t[2]);
}

// um traço com nanquim em volta (perna, braço, cabo)
function limb(g: Grid, x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
  g.line(x0, y0, x1, y1, INK, t + 2);
  g.line(x0, y0, x1, y1, c, t);
}

// um polígono cheio (pontos [x, y] em sequência)
function poly(g: Grid, c: string, ...pts: number[]) {
  const n = pts.length / 2;
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < n; i += 1) {
    top = Math.min(top, pts[i * 2 + 1]);
    bottom = Math.max(bottom, pts[i * 2 + 1]);
  }
  for (let y = Math.floor(top); y <= Math.ceil(bottom); y += 1) {
    const xs: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const ax = pts[i * 2];
      const ay = pts[i * 2 + 1];
      const bx = pts[((i + 1) % n) * 2];
      const by = pts[((i + 1) % n) * 2 + 1];
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]); x += 1) g.set(x, y, c);
  }
  for (let i = 0; i < n; i += 1) g.line(pts[i * 2], pts[i * 2 + 1], pts[((i + 1) % n) * 2], pts[((i + 1) % n) * 2 + 1], c);
}

// desenha uma peça numa folha à parte, passa o nanquim em volta e cola na grade
// (assim cada peça tem o seu contorno, mesmo em cima de outra)
function inked(g: Grid, draw: (p: Grid) => void, ink: string = INK) {
  const p = new Grid(g.w, g.h);
  draw(p);
  p.outline(ink);
  p.cells.forEach((c, i) => {
    if (c) g.cells[i] = c;
  });
}

// o halo de luz: dois anéis translúcidos. Só pinta onde não há desenho, a não
// ser com `over` (nos cenários, que são cheios, a luz se mistura ao fundo)
function halo(g: Grid, cx: number, cy: number, r: number, hex: string, a = 0.3, over = false) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r + 0.35) continue;
      const k = d <= r * 0.6 ? a : a * 0.45;
      const cur = g.get(x, y);
      if (!cur) g.set(x, y, rgba(hex, k));
      else if (over && cur[0] === '#') g.set(x, y, mix(cur, hex, k));
    }
  }
}

// o reflexo vítreo: um arquinho branco-azulado no canto de cima à esquerda
function gloss(g: Grid, x: number, y: number, big = false) {
  g.dots(GLASS, x, y + 1, x + 1, y);
  if (big) g.dots(GLASS, x, y + 2, x + 2, y, x + 3, y);
}

const shadow = (g: Grid, cx: number, y: number, rx: number) => g.disc(cx, y, rx, 1, SHADOW);

// o olho grande, de fatia de torta (como os da Pipoqueira): `dir` = para onde olha
function eye(g: Grid, x: number, y: number, dir: 1 | -1, lid: string | null = null, white: string = WHITE) {
  g.rect(x, y, 3, 3, white);
  if (lid) {
    // piscando: a pálpebra da cor da pele e um risco
    g.rect(x, y, 3, 3, lid);
    g.rect(x, y + 1, 3, 1, INK);
    return;
  }
  const px = dir > 0 ? x + 1 : x;
  g.rect(px, y, 2, 3, INK);
  g.set(dir > 0 ? px + 1 : px, y, white);
}

// um cogumelo luminoso (o pé em x, y; o chapéu em cima)
function mushroom(g: Grid, x: number, y: number, cap: string, lit: string) {
  g.box(x, y - 1, 1, 2, BONE);
  g.ball(x, y - 2, 2, 1.5, cap, 't');
  g.dots(lit, x - 1, y - 3, x + 1, y - 2);
}

// um cristal de luz (a base em x, y; a ponta em tx, ty)
function crystal(g: Grid, x: number, y: number, tx: number, ty: number, w = 2) {
  inked(g, (p) => {
    poly(p, AQUA, x - w, y, tx, ty, x + w, y);
    p.line(x - w + 1, y - 1, tx, ty + 1, GLOW);
    p.line(x + w, y, tx + 1, ty + 2, AQUA_D);
  });
}

// um sorteio que se repete (os cenários saem sempre iguais)
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Os companheiros (virados para a direita)
// ---------------------------------------------------------------------------

// O Burro de Carga (38 × 34): cinza-azulado, alforjes e uma lanterninha no peito.
function donkey(f: number): Grid {
  const g = new Grid(38, 34);
  const coat: Tones = ['#56687f', '#8195ab', '#b3c4d4'];
  const dark = '#36414f';
  shadow(g, 18, 32, 13);
  // o rabo (balança)
  limb(g, 7, 17, 4, 22 + f, coat[0], 1);
  g.ball(4, 24 + f, 1, 1.5, dark);
  // as pernas de trás (mais escuras) e o corpo
  g.box(11, 24, 2, 6, coat[0]);
  g.box(23, 24, 2, 6, coat[0]);
  g.rect(11, 29, 2, 1, dark);
  g.rect(23, 29, 2, 1, dark);
  orb(g, 17, 19, 9.5, 5.5, coat);
  g.disc(17, 22, 6, 1.5, '#a9b6c2');
  // as pernas da frente
  g.box(8, 23, 3, 8, coat[1]);
  g.box(20, 23, 3, 8, coat[1]);
  g.rect(8, 29, 3, 2, dark);
  g.rect(20, 29, 3, 2, dark);
  g.rect(8, 23, 1, 6, coat[2]);
  g.rect(20, 23, 1, 6, coat[2]);
  // o pescoço, a crina e a cabeça
  orb(g, 26, 14, 3, 4.5, coat);
  // as orelhas compridas (uma mexe)
  g.box(26, 2 + f, 2, 6, coat[1]);
  g.rect(27, 3 + f, 1, 4, PINK);
  g.box(30, 3, 2, 5, coat[1]);
  g.rect(30, 4, 1, 3, PINK);
  orb(g, 29, 10.5, 4, 3.5, coat);
  g.rect(24, 8, 2, 2, dark);
  g.rect(23, 10, 2, 3, dark);
  g.rect(27, 6, 3, 1, dark);
  // o focinho claro
  g.ball(33, 13, 2.5, 2.2, '#e6dcc6');
  g.dots(INK, 35, 12, 33, 15, 34, 15);
  eye(g, 29, 9, 1);
  // a manta, os alforjes e o rolo de dormir
  g.box(12, 13, 10, 3, VIOLET);
  g.rect(12, 13, 10, 1, VIOLET_L);
  g.dots(GOLD, 13, 15, 15, 15, 17, 15, 19, 15, 21, 15);
  slab(g, 13, 16, 8, 7, T_LEATHER);
  g.rect(13, 16, 8, 2, RUST_L);
  g.rect(13, 18, 8, 1, RUST_D);
  g.box(16, 18, 2, 2, GOLD, false);
  g.ball(16.5, 11.5, 4, 1.2, BONE_D);
  g.dots('#978c6c', 13, 12, 20, 12);
  // a lanterninha pendurada no peito (balança um ponto)
  g.line(25, 18, 25 + f, 20, INK);
  g.box(24 + f, 21, 3, 4, AQUA, false);
  g.rect(23 + f, 20, 5, 1, INK);
  g.rect(24 + f, 21, 3, 1, RUST);
  g.set(25 + f, 23, GLOW);
  g.set(24 + f, 22, GLASS);
  halo(g, 25 + f, 23, 5 + f, AQUA, 0.3);
  return g;
}

// O Vaga-lume (32 × 30): gordinho, o abdome aceso, asinhas de vidro.
function firefly(f: number): Grid {
  const g = new Grid(32, 30);
  const shell: Tones = ['#2a2030', '#4a3558', '#7a5c96'];
  const belly: Tones = [AQUA_D, AQUA, GLOW];
  shadow(g, 16, 28, 7);
  // as asas de vidro (batem)
  g.ball(12, 9 - f, 6, 3, 'rgba(201,240,255,0.55)');
  g.ball(17, 7 - f * 2, 5, 2.5, 'rgba(201,240,255,0.7)');
  g.dots(GLASS, 8, 8 - f, 9, 7 - f, 10, 7 - f, 14, 6 - f * 2, 15, 5 - f * 2, 16, 5 - f * 2);
  g.dots('rgba(126,190,214,0.9)', 12, 10 - f, 14, 10 - f, 18, 8 - f * 2, 20, 8 - f * 2);
  // as patinhas
  g.line(18, 20, 17, 24, INK);
  g.line(21, 20, 22, 24, INK);
  g.line(15, 21, 13, 24, INK);
  // o abdome aceso, em gomos
  orb(g, 10, 18, 6.5, 5.5, belly);
  g.disc(9, 17, 2.5 + f, 2 + f, GLOW);
  g.line(13, 14, 14, 22, AQUA_D);
  gloss(g, 6, 14, true);
  // o tórax e a cabeça
  orb(g, 18, 16, 4.5, 4.5, shell);
  orb(g, 24, 13, 4, 4, shell);
  gloss(g, 16, 12);
  // as antenas com a ponta acesa
  g.line(24, 9, 26, 4, INK);
  g.line(22, 9, 22, 4, INK);
  g.set(26, 3, AQUA);
  g.set(22, 3, AQUA);
  eye(g, 24, 11, 1);
  g.dots(PINK, 23, 15, 24, 15);
  g.dots(INK, 26, 15, 27, 15);
  halo(g, 10, 18, 10 + f, AQUA, 0.3);
  return g;
}

// O Carregador Leal (34 × 37): baixinho e robusto, mochila enorme, panela pendurada, capuz.
function porter(f: number): Grid {
  const g = new Grid(34, 37);
  const tunic: Tones = [RUST_D, RUST, RUST_L];
  const hood: Tones = ['#1f5560', '#2a7a80', '#58b3ad'];
  const skin = '#e3b189';
  const b = f;
  shadow(g, 16, 35, 12);
  // a mochila enorme, com o rolo de dormir em cima
  orb(g, 9, 8 + b, 5.5, 2.5, [VIOLET_D, VIOLET, VIOLET_L]);
  g.dots(VIOLET_D, 5, 8 + b, 9, 8 + b, 13, 8 + b);
  slab(g, 3, 11 + b, 11, 16, T_LEATHER);
  g.rect(3, 15 + b, 11, 1, RUST_D);
  g.box(5, 19 + b, 6, 5, RUST_L);
  g.rect(5, 19 + b, 6, 1, GOLD);
  g.set(8, 21 + b, GOLD_D);
  g.rect(6, 11 + b, 1, 4, BONE_D);
  g.rect(11, 11 + b, 1, 4, BONE_D);
  // a panela pendurada (balança)
  g.line(3, 24 + b, 2 + f, 27 + b, INK);
  orb(g, 3 + f, 29 + b, 2.2, 2, ['#5a5f6e', TIN_D, TIN]);
  g.set(2 + f, 28 + b, GLASS);
  g.line(5 + f, 31 + b, 7 + f, 33 + b, INK);
  // as pernas curtas e as botas
  g.box(14, 29, 3, 4, '#3d3a4a');
  g.box(19, 29, 3, 4, '#3d3a4a');
  g.box(13, 32, 5, 2, MUD);
  g.box(19, 32, 6, 2, MUD);
  g.rect(13, 32, 5, 1, MUD_L);
  g.rect(19, 32, 6, 1, MUD_L);
  // o corpo, o cinto e o cajado
  orb(g, 18, 24 + b, 5.5, 5, tunic);
  g.rect(13, 26 + b, 11, 1, MUD_D);
  g.set(19, 26 + b, GOLD);
  limb(g, 27, 13, 27, 34, WOOD, 1);
  g.set(27, 13, WOOD_L);
  limb(g, 20, 22 + b, 25, 24 + b, tunic[1], 2);
  g.ball(26.5, 24 + b, 1.2, 1.2, skin);
  // o capuz (a ponta cai para trás) e o rosto simples
  inked(g, (p) => poly(p, hood[0], 13, 8 + b, 9, 13 + b, 15, 14 + b));
  orb(g, 19, 12 + b, 6, 5.5, hood);
  g.disc(21, 13 + b, 3.5, 3.5, skin);
  g.rect(18, 10 + b, 2, 6, hood[0]);
  eye(g, 21, 11 + b, 1);
  g.set(25, 14 + b, '#c98e66');
  g.dots(PINK, 20, 15 + b, 21, 15 + b);
  g.dots(INK, 23, 16 + b, 24, 16 + b);
  // a capa do capuz no pescoço
  g.rect(15, 18 + b, 8, 1, hood[0]);
  return g;
}

// O Duende Resmungão (32 × 32): pele ocre-esverdeada, narigão, colete e um molho de chaves.
function goblin(f: number): Grid {
  const g = new Grid(32, 33);
  const skin: Tones = ['#7a742a', '#aaa244', '#cfca6a'];
  shadow(g, 15, 31, 10);
  // as pernas e as botas
  g.box(11, 26, 3, 3, skin[0]);
  g.box(17, 26, 3, 3, skin[0]);
  g.box(10, 29, 5, 2, MUD);
  g.box(17, 29, 6, 2, MUD);
  g.rect(17, 29, 6, 1, MUD_L);
  g.rect(10, 29, 5, 1, MUD_L);
  // o corpo e o colete de couro aberto, com botões
  orb(g, 15, 22, 5.5, 5, skin);
  g.rect(10, 19, 4, 7, RUST);
  g.rect(17, 19, 4, 7, RUST);
  g.rect(10, 19, 1, 7, RUST_D);
  g.rect(20, 19, 1, 7, RUST_D);
  g.rect(13, 19, 1, 7, RUST_L);
  g.rect(17, 19, 1, 7, RUST_L);
  g.dots(GOLD, 18, 21, 18, 24);
  g.rect(10, 26, 11, 1, MUD_D);
  g.set(15, 26, GOLD);
  // o braço fechado, de punho cerrado
  limb(g, 19, 20, 21, 23, skin[1], 2);
  g.ball(22, 24, 1.3, 1.3, skin[2]);
  // o molho de chaves no cinto (balança)
  g.line(23, 25, 25, 25, INK);
  g.ball(26, 24 + f, 2, 2, GOLD);
  g.rect(26, 24 + f, 1, 1, INK);
  g.set(25, 23 + f, '#fff3b0');
  limb(g, 25 - f, 27 + f, 24 - f, 30, GOLD, 1);
  g.set(23 - f, 30, GOLD);
  limb(g, 28, 27 + f, 29 + f, 30, GOLD_D, 1);
  g.set(30 + f, 29, GOLD_D);
  // as orelhas pontudas e gordas
  inked(g, (p) => {
    poly(p, skin[1], 10, 7, 1, 4, 3, 9, 9, 14);
    p.line(4, 7, 9, 11, skin[0]);
    p.line(3, 5, 8, 7, skin[2]);
    poly(p, skin[0], 17, 7, 24, 0, 24, 9);
  });
  // a cabeça grande, o tufo e o narigão
  orb(g, 15, 11, 7, 5.5, skin);
  g.dots(MUD_D, 12, 5, 13, 4, 15, 5, 16, 4, 14, 5, 14, 3);
  orb(g, 24, 13.5, 3, 2.5, ['#7d6a22', '#9c8a30', '#c8b758']);
  // a cara fechada: o olho amarelo sob a sobrancelha grossa que cai para o
  // nariz, e a boca para baixo com um dente de fora
  g.rect(16, 10, 4, 3, '#ffe27a');
  g.rect(18, 11, 2, 2, INK);
  g.dots(INK, 13, 7 + f, 14, 7 + f, 14, 8, 15, 8, 16, 8, 16, 9, 17, 9, 18, 9, 19, 9, 19, 10, 20, 10);
  g.dots(INK, 15, 16, 16, 15, 17, 15, 18, 15, 19, 15, 20, 16);
  g.set(17, 16, BONE);
  g.dots(skin[0], 12, 13, 11, 12, 12, 15);
  return g;
}

// O Jacaré Manso (36 × 38): em pé, sorridente, de lenço no pescoço.
function gator(f: number): Grid {
  const g = new Grid(36, 38);
  const skin: Tones = ['#2c5f3a', '#4f8f4a', '#86bf62'];
  const belly = '#e2e7a8';
  shadow(g, 16, 36, 12);
  // o rabo (abana)
  g.hose(11, 29, 1, 33, 3, 23 - f, INK, 5);
  g.hose(11, 29, 1, 33, 3, 23 - f, skin[1], 3);
  g.dots(skin[2], 4, 30, 2, 27, 2 + f, 24);
  // as pernas e os pés
  g.box(11, 31, 4, 3, skin[0]);
  g.box(18, 31, 4, 3, skin[0]);
  g.box(10, 34, 6, 2, skin[1]);
  g.box(18, 34, 7, 2, skin[1]);
  g.dots(BONE, 15, 35, 24, 35, 22, 35);
  // o corpo e a barriga clara
  orb(g, 15, 25, 6, 7.5, skin);
  g.disc(17, 26, 3.5, 5.5, belly);
  g.dots('#bcc27c', 15, 24, 16, 24, 17, 24, 18, 24, 19, 24, 15, 27, 16, 27, 17, 27, 18, 27, 19, 27, 16, 30, 17, 30, 18, 30);
  g.dots(skin[2], 10, 21, 10, 24, 11, 27);
  // os bracinhos
  limb(g, 20, 23, 24, 25, skin[1], 2);
  g.dots(BONE, 25, 26, 26, 25);
  // a cabeça: o calombo do olho, o focinho comprido e o sorriso
  orb(g, 14, 10, 5, 5, skin);
  orb(g, 23, 12.5, 9, 3, skin);
  g.ball(31, 9, 1, 1, skin[2]);
  g.ball(15, 6, 2.6, 2.6, skin[1]);
  eye(g, 14, 5, 1, f ? skin[2] : null);
  g.rect(15, 14, 16, 2, belly);
  g.line(15, 13, 31, 13, INK);
  g.dots(INK, 14, 12, 13, 11);
  g.dots(WHITE, 18, 14, 21, 14, 24, 14, 27, 14, 30, 14);
  g.dots(PINK, 12, 13, 12, 14);
  gloss(g, 17, 10);
  // o lenço no pescoço (a ponta balança)
  g.box(10, 16, 11, 2, EMBER);
  g.rect(10, 17, 11, 1, EMBER_D);
  inked(g, (p) => poly(p, EMBER, 11, 18, 7 - f, 22, 12, 21));
  g.dots(GOLD, 13, 16, 16, 16, 19, 16);
  return g;
}

// A Guerreira da Lua (36 × 38): armadura leve escura, capa violeta, a lâmina em crescente.
function moonblade(f: number): Grid {
  const g = new Grid(36, 38);
  const armor: Tones = ['#1e2a38', '#34495f', '#5d7f9c'];
  const skin = '#b9774e';
  const hair = '#dfe7f2';
  shadow(g, 17, 36, 11);
  // a capa (a barra balança)
  inked(g, (p) => {
    poly(p, VIOLET, 14, 15, 6 - f, 30, 9, 33, 17, 31, 19, 15);
    p.line(12, 18, 8 - f, 30, VIOLET_D);
    p.line(15, 18, 13, 31, VIOLET_D);
    p.line(8 - f, 31, 16, 31, VIOLET_L);
  });
  // as pernas e as botas
  g.box(14, 27, 3, 6, armor[0]);
  g.box(19, 27, 3, 6, armor[1]);
  g.rect(19, 27, 1, 6, armor[2]);
  g.box(13, 33, 5, 2, '#141c26');
  g.box(19, 33, 6, 2, '#141c26');
  g.rect(19, 33, 6, 1, armor[0]);
  // o tronco, o cinto e a ombreira
  slab(g, 14, 17, 8, 10, armor);
  g.rect(14, 24, 8, 1, GOLD_D);
  g.set(18, 24, GOLD);
  g.dots(AQUA, 18, 19, 17, 20, 17, 21, 18, 22);
  orb(g, 14.5, 17.5, 2, 1.8, [armor[1], armor[2], GLASS]);
  // a cabeça: o cabelo de prata preso num coque alto
  g.ball(17, 3, 1.5, 1.5, hair);
  g.ball(18, 10, 4.5, 4.5, skin);
  g.disc(17, 8, 4.5, 2.5, hair);
  g.rect(13, 8, 3, 6, hair);
  g.rect(14, 14, 2, 1, '#aab6c8');
  g.rect(14, 9, 9, 1, AQUA);
  eye(g, 19, 10, 1);
  g.set(21, 14, '#8a4f30');
  // o braço erguido e a lâmina curva, que brilha como a lua crescente
  limb(g, 21, 19, 26, 16, armor[1], 2);
  g.ball(27, 15.5, 1.2, 1.2, skin);
  inked(g, (p) => {
    for (let y = 1; y <= 14; y += 1) {
      for (let x = 20; x <= 35; x += 1) {
        if (inDisc(x, y, 26, 8, 7, 7) && !inDisc(x, y, 22.5, 7.5, 7, 7)) p.set(x, y, inDisc(x, y, 25, 8, 7, 7) ? GLOW : AQUA);
      }
    }
  });
  g.box(26, 14, 3, 1, GOLD, false);
  halo(g, 30, 8, 7 + f, AQUA, 0.26);
  return g;
}

// O Ogro Eremita (44 × 43): enorme, cor de pedra e lodo, musgo e cogumelos nos
// ombros, barba de raízes, cajado de galho. Orelha pequena e redonda, presas
// de baixo para cima: nada de verde vivo nem de orelha de trombeta.
function ogre(f: number): Grid {
  const g = new Grid(44, 43);
  const stone: Tones = ['#5b5549', '#8a8474', '#b0aa98'];
  const b = f;
  shadow(g, 21, 41, 17);
  // o cajado de galho, com uma forquilha e um cogumelo aceso
  limb(g, 37, 6, 37, 40, WOOD, 2);
  limb(g, 37, 10, 41, 5, WOOD, 1);
  limb(g, 37, 8, 34, 3, WOOD_D, 1);
  g.dots(WOOD_L, 37, 12, 37, 20, 37, 28, 37, 35);
  mushroom(g, 41, 5, AQUA, GLOW);
  // as pernas e os pés
  g.box(13, 33, 6, 5, stone[0]);
  g.box(24, 33, 6, 5, stone[0]);
  g.box(12, 38, 8, 2, stone[1]);
  g.box(24, 38, 9, 2, stone[1]);
  g.rect(12, 38, 8, 1, stone[2]);
  g.rect(24, 38, 9, 1, stone[2]);
  // o corpo e o saiote de trapos
  orb(g, 21, 24 + b, 12, 9.5, stone);
  slab(g, 11, 29 + b, 21, 5 - b, T_MUD, false);
  g.dots(MUD_D, 13, 34, 17, 34, 22, 34, 27, 34, 30, 34);
  g.rect(11, 29 + b, 21, 1, WOOD_D);
  g.set(21, 29 + b, BONE);
  // os braços: o de trás cai, o da frente segura o cajado
  orb(g, 8, 26 + b, 3.5, 6.5, stone);
  g.ball(8, 33 + b, 2.5, 2, stone[1]);
  limb(g, 30, 21 + b, 36, 24 + b, stone[1], 4);
  g.ball(37, 24 + b, 2.5, 2.5, stone[2]);
  g.dots(stone[0], 36, 26 + b, 38, 26 + b);
  // a cabeça afundada nos ombros
  g.ball(18, 11 + b, 1.5, 2, stone[1]);
  orb(g, 25, 12 + b, 7, 6.5, stone);
  // a sobrancelha de pedra, os olhos fundos e o nariz
  g.rect(21, 8 + b, 11, 1, stone[0]);
  g.rect(21, 9 + b, 11, 1, INK);
  [22, 28].forEach((x) => {
    g.rect(x, 10 + b, 3, 3, '#ffe9a8');
    g.rect(x + 1, 11 + b, 2, 2, INK);
  });
  g.rect(26, 12 + b, 1, 3, stone[2]);
  g.rect(25, 14 + b, 3, 1, stone[2]);
  g.set(27, 15 + b, stone[0]);
  // a barba de raízes e as presas
  const beard: [number, number, string][] = [
    [20, 23, WOOD_D],
    [21, 26, WOOD],
    [22, 24, WOOD_D],
    [23, 28, WOOD],
    [24, 25, WOOD_L],
    [25, 29, WOOD],
    [26, 26, WOOD_D],
    [27, 28, WOOD],
    [28, 24, WOOD_L],
    [29, 26, WOOD_D],
    [30, 22, WOOD],
  ];
  beard.forEach(([x, y, c], i) => {
    g.line(x, 18 + b, x + ((i + f) % 3 === 0 ? 1 : 0), y + b, c);
    g.set(x, y + b + 1, INK);
  });
  g.rect(20, 17 + b, 11, 1, WOOD_D);
  g.rect(23, 16 + b, 6, 1, INK);
  g.box(21, 15 + b, 1, 2, BONE, false);
  g.box(30, 15 + b, 1, 2, BONE, false);
  // o musgo e os cogumelos dos ombros
  g.disc(12, 16 + b, 5, 2, MOSS);
  g.disc(16, 14 + b, 3, 1.5, MOSS);
  g.dots(MOSS_L, 9, 15 + b, 11, 14 + b, 13, 15 + b, 15, 13 + b, 17, 14 + b, 12, 17 + b);
  g.disc(25, 6 + b, 4, 1, MOSS);
  g.dots(MOSS_L, 23, 5 + b, 26, 5 + b, 28, 6 + b);
  g.disc(8, 21 + b, 2, 1.5, MOSS);
  g.set(8, 20 + b, MOSS_L);
  mushroom(g, 11, 14 + b, FUNGUS, '#f3c4ff');
  mushroom(g, 15, 12 + b, FUNGUS, '#f3c4ff');
  mushroom(g, 6, 20 + b, AQUA, GLOW);
  halo(g, 13, 11 + b, 5, FUNGUS, 0.22 + f * 0.08);
  halo(g, 41, 3, 4, AQUA, 0.26);
  return g;
}

// A Tartaruga Sábia (38 × 35): anciã, o casco com cristais água-viva, bengala
// torta e sobrancelhas longas.
function turtle(f: number): Grid {
  const g = new Grid(38, 35);
  const shell: Tones = ['#15352f', '#1f5a50', '#3f9478'];
  const skin: Tones = ['#7a7a3c', '#a8a85c', '#d0cf86'];
  shadow(g, 17, 33, 13);
  // os cristais do casco (atrás e em cima)
  crystal(g, 7, 15, 3, 7, 2);
  crystal(g, 13, 11, 13, 2, 2);
  crystal(g, 19, 12, 22, 5, 2);
  // as pernas e os pés
  g.box(10, 28, 4, 3, skin[0]);
  g.box(18, 28, 4, 3, skin[0]);
  g.box(9, 31, 6, 1, skin[1]);
  g.box(18, 31, 7, 1, skin[1]);
  // o casco: as placas e a borda
  orb(g, 13, 20, 9, 8.5, shell);
  g.line(6, 17, 20, 17, shell[0]);
  g.line(5, 23, 21, 23, shell[0]);
  g.line(10, 12, 9, 28, shell[0]);
  g.line(16, 12, 17, 28, shell[0]);
  g.dots(AQUA, 13, 20, 7, 20, 13, 14, 13, 26);
  g.dots(GLOW, 13, 19);
  gloss(g, 7, 13, true);
  // o peito (o plastrão cor de osso)
  orb(g, 20, 22, 3, 6.5, T_BONE);
  g.dots('#978c6c', 19, 20, 20, 20, 21, 20, 19, 24, 20, 24, 21, 24);
  // o pescoço enrugado e a cabeça
  limb(g, 22, 16, 26, 11, skin[1], 3);
  g.dots(skin[0], 23, 15, 25, 13);
  orb(g, 28, 9, 4.5, 3.5, skin);
  g.dots(INK, 30, 11, 31, 11, 32, 10);
  // o olho calmo e as sobrancelhas longas, que caem
  g.rect(28, 8, 2, 2, INK);
  g.set(29, 8, WHITE);
  limb(g, 27, 6, 31, 6, WHITE, 1);
  limb(g, 32, 6, 34, 10 + f, WHITE, 1);
  g.set(26, 7, INK);
  // o braço e a bengala torta
  limb(g, 31, 17, 30, 23, WOOD, 1);
  limb(g, 30, 23, 32, 32, WOOD, 1);
  limb(g, 31, 17, 29, 15, WOOD, 1);
  g.set(31, 20, WOOD_L);
  limb(g, 22, 20, 29, 20, skin[1], 2);
  g.ball(30, 20, 1.2, 1.2, skin[2]);
  halo(g, 12, 7, 8 + f, AQUA, 0.26);
  return g;
}

const CHAR: Record<CharId, (f: number) => Grid> = { donkey, firefly, porter, goblin, gator, moonblade, ogre, turtle };
export function charGrid(id: CharId, frame: number): Grid {
  return CHAR[id](frame ? 1 : 0);
}

// A lagarta (24 × 18): o líder de quem ainda não tem mariposa.
export function larvaGrid(frame: number): Grid {
  const f = frame ? 1 : 0;
  const g = new Grid(24, 18);
  const a: Tones = ['#3f9a6a', '#7fd88a', '#c8f7b4'];
  const b: Tones = ['#2f8a7a', '#5fcfa8', '#b0f5d6'];
  shadow(g, 11, 16, 9);
  // as patinhas
  g.dots(INK, 4, 15, 8, 15, 12, 15, 16, 15);
  // os gomos ondulam: um sobe quando o outro desce
  orb(g, 4, 12, 2.5, 2.5, b);
  orb(g, 8, 11 - f, 3, 3, a);
  orb(g, 12, 11 + f - 1, 3, 3, b);
  g.dots(GOLD, 8, 9 - f, 12, 9 + f - 1);
  // a cabeça, as antenas de ponta acesa e a carinha
  g.line(16, 5, 15, 2, INK);
  g.line(19, 5, 21, 2, INK);
  g.set(15, 1, AQUA);
  g.set(21, 1, AQUA);
  orb(g, 17, 9, 4.5, 4.5, a);
  eye(g, 17, 7, 1);
  g.dots(PINK, 16, 11, 15, 11);
  g.dots(INK, 19, 12, 20, 11);
  gloss(g, 14, 6);
  return g;
}

// ---------------------------------------------------------------------------
// Os inimigos (virados para a esquerda)
// ---------------------------------------------------------------------------

// um rato gigante: (x, y) = o meio da cabeça
function rat(g: Grid, x: number, y: number, f: number, fur: Tones) {
  // o rabo cor-de-rosa
  g.hose(x + 16, y + 2, x + 23, y + 1, x + 20, y - 6 + f, INK, 3);
  g.hose(x + 16, y + 2, x + 23, y + 1, x + 20, y - 6 + f, PINK, 1);
  // as patas
  g.box(x + 6, y + 5, 3, 1, PINK);
  g.box(x + 13, y + 5, 3, 1, PINK);
  // o corpo arqueado e a cabeça
  orb(g, x + 11, y, 6.5, 4.5, fur);
  g.dots(fur[0], x + 9, y - 4, x + 12, y - 5, x + 15, y - 4);
  g.ball(x + 6, y - 4, 1.6, 2, PINK);
  orb(g, x + 3, y + 0.5, 3.5, 3, fur);
  inked(g, (p) => poly(p, fur[1], x + 1, y - 1, x - 3, y + 2, x + 1, y + 3));
  g.set(x - 3, y + 2, PINK);
  // os dentes e o olho vermelho, aceso
  g.box(x, y + 4, 1, 1, BONE, false);
  g.rect(x + 2, y - 1, 2, 2, RED);
  g.set(x + 2, y - 1, '#ffb0a0');
}

// Os Ratos Gigantes (48 × 32): três, um atrás do outro.
function rats(f: number): Grid {
  const g = new Grid(48, 32);
  shadow(g, 26, 30, 18);
  rat(g, 22, 9, f, ['#33293a', '#54455e', '#7a6886']);
  rat(g, 5, 15 - f, 1 - f, ['#3d3340', '#665670', '#8f7c98']);
  rat(g, 19, 23, f, ['#473a44', '#77646e', '#a08c94']);
  halo(g, 25, 9, 3, RED, 0.3);
  halo(g, 8, 15 - f, 3, RED, 0.3);
  halo(g, 22, 23, 3, RED, 0.3);
  return g;
}

// A Salamandra Ladra (40 × 30): pálida, guelras de fungo, máscara de ladra,
// olhos enormes, agarrada a uma pedrinha que brilha.
function thief(f: number): Grid {
  const g = new Grid(40, 30);
  const pale: Tones = ['#9a98a6', '#d9d6d2', '#f6f3ec'];
  shadow(g, 20, 28, 15);
  // o rabo enrolado (mexe)
  g.hose(28, 21, 39, 25, 34, 12 + f, INK, 5);
  g.hose(28, 21, 39, 25, 34, 12 + f, pale[1], 3);
  g.hose(28, 22, 39, 26, 35, 13 + f, pale[0], 1);
  // as patas de trás e o corpo baixo
  g.ball(27, 25, 3, 1.5, pale[1]);
  g.dots(INK, 25, 26, 27, 26);
  orb(g, 22, 20, 8, 4.5, pale);
  g.dots(VIOLET_L, 20, 17, 24, 17, 27, 19, 22, 19);
  // as guelras de fungo (três hastes atrás da cabeça)
  limb(g, 15, 9, 19, 3, FUNGUS, 1);
  limb(g, 17, 11, 23, 7, FUNGUS, 1);
  limb(g, 17, 14, 23, 12, FUNGUS, 1);
  g.dots('#f3c4ff', 19, 3, 23, 7, 23, 12);
  // a cabeça grande
  orb(g, 11, 13, 6.5, 5.5, pale);
  // a máscara e os olhos enormes
  g.rect(5, 10, 12, 4, VIOLET_D);
  g.ball(8, 11.5, 2.6, 2.6, '#ffe27a');
  g.ball(14, 11, 2, 2, '#ffe27a');
  g.rect(7, 10 + f, 1, 4 - f * 2, INK);
  g.rect(13, 10 + f, 1, 3 - f, INK);
  g.dots(WHITE, 9, 10, 15, 10);
  g.dots(INK, 6, 17, 7, 18, 8, 18, 9, 18, 10, 17);
  // a pedrinha brilhante entre as mãos
  limb(g, 16, 20, 9, 23, pale[1], 2);
  inked(g, (p) => {
    poly(p, GOLD, 6, 19, 3, 22, 6, 26, 9, 22);
    p.dots(GLASS, 5, 21, 6, 20);
    p.dots(GOLD_D, 7, 23, 6, 24, 6, 25);
  });
  g.box(8, 23, 2, 1, pale[2], false);
  g.box(4, 25, 2, 1, pale[2], false);
  halo(g, 6, 22, 6 + f, GOLD, 0.3);
  return g;
}

// um crocodilo à tona: (x, y) = a ponta do focinho na linha da água
function croc(g: Grid, x: number, y: number, skin: Tones) {
  // as costas, mais atrás
  g.ball(x + 33, y - 1, 3, 1.5, skin[0]);
  g.dots(skin[1], x + 32, y - 2, x + 34, y - 2);
  // o focinho comprido e a narina
  orb(g, x + 11, y - 2, 11, 3, skin);
  g.ball(x + 1, y - 5, 1.5, 1.2, skin[2]);
  g.set(x + 1, y - 5, INK);
  g.dots(skin[2], x + 6, y - 5, x + 10, y - 5, x + 14, y - 5);
  // os dois calombos dos olhos, amarelos e de pupila em fenda
  g.ball(x + 26, y - 6, 2.5, 2.5, skin[0]);
  g.rect(x + 25, y - 7, 3, 2, '#ffd23a');
  g.set(x + 26, y - 7, INK);
  g.ball(x + 20, y - 6, 3.5, 3.5, skin[1]);
  g.rect(x + 18, y - 8, 5, 3, '#ffd23a');
  g.rect(x + 20, y - 8, 1, 3, INK);
  g.set(x + 18, y - 8, WHITE);
  g.line(x + 17, y - 10, x + 22, y - 9, INK);
  // os dentes na linha da água
  g.dots(BONE, x + 2, y - 1, x + 5, y - 1, x + 8, y - 1, x + 11, y - 1, x + 14, y - 1);
}

// Os Crocodilos Gêmeos (52 × 30): só olhos e focinhos saindo da água escura.
function twins(f: number): Grid {
  const g = new Grid(54, 34);
  const water = '#0b2430';
  const skin: Tones = ['#27482f', '#47774a', '#7fae62'];
  g.ball(27, 22, 25, 10, water);
  // o de trás e a água que o cobre
  croc(g, 15, 15 + f, skin);
  g.rect(8, 15 + f, 42, 3, water);
  // o da frente
  croc(g, 3, 25 - f, ['#2e5636', '#55894f', '#93c26c']);
  for (let y = 25 - f; y < 33; y += 1) for (let x = 0; x < 54; x += 1) if (inDisc(x, y, 27, 22, 25, 10)) g.set(x, y, water);
  // as ondinhas, com um fio de luz
  const ripple = (x: number, y: number, w: number) => {
    g.rect(x, y, w, 1, TEAL);
    g.set(x + 1, y, AQUA);
  };
  ripple(12 + f, 15 + f, 10);
  ripple(27 - f, 15 + f, 8);
  ripple(40, 16 + f, 7);
  ripple(1 + f, 25 - f, 9);
  ripple(13 - f, 25 - f, 10);
  ripple(27 + f, 25 - f, 7);
  ripple(12, 28, 12);
  ripple(32 - f, 29, 9);
  ripple(40 - f, 21, 7);
  ripple(18, 31, 8);
  // as bolhas vítreas
  g.ball(8, 14 - f, 1.4, 1.4, 'rgba(201,255,244,0.5)');
  g.set(7, 13 - f, GLASS);
  g.ball(47, 25 + f, 1, 1, 'rgba(201,255,244,0.5)');
  return g;
}

// uma sombra: (x, base) = o pé, h = a altura
function shade(p: Grid, x: number, base: number, h: number, sway: number) {
  const top = base - h;
  const dark = '#1d1532';
  // o corpo fino, que afina para cima e ondula
  for (let y = top + 5; y <= base; y += 1) {
    const u = (y - top) / h;
    const half = 1.5 + u * 2.4;
    const cx = x + Math.sin(y * 0.45) * 1.1 + sway * (1 - u);
    p.rect(Math.round(cx - half), y, Math.round(half * 2), 1, dark);
  }
  p.disc(x + sway, top + 3, 2.6, 3.4, dark);
  // a poça de onde sai
  p.disc(x, base, 6, 1.2, dark);
  if (h < 20) return;
  // um braço estendido para a frente, de três dedos compridos
  const sx = x + sway - 2;
  const sy = top + 9;
  p.line(sx, sy, sx - 8, sy + 4, dark, 2);
  p.line(sx - 8, sy + 4, sx - 12, sy + 1, dark);
  p.line(sx - 8, sy + 4, sx - 13, sy + 4, dark);
  p.line(sx - 8, sy + 5, sx - 12, sy + 8, dark);
  // o outro cai ao longo do corpo, com a mão quase no chão
  const ex = x + sway + 3;
  p.line(ex, sy, ex + 3, sy + 12, dark, 2);
  p.line(ex + 3, sy + 12, ex + 2, sy + 17, dark);
  p.line(ex + 4, sy + 12, ex + 4, sy + 18, dark);
  p.line(ex + 4, sy + 12, ex + 6, sy + 16, dark);
}

// As Sombras do Brejo (44 × 46): altas e finas, olhos ciano, mãos compridas,
// saindo do chão. O contorno é violeta (uma sombra de nanquim sumiria na noite).
function shadows(f: number): Grid {
  const g = new Grid(44, 46);
  const figs: [number, number, number][] = [
    [31, 43, 40],
    [17, 44, 30],
    [38, 44, 14],
  ];
  figs.forEach(([x, base, h], i) => {
    const sway = i % 2 ? -f : f;
    inked(g, (p) => shade(p, x, base, h, sway), i === 0 ? VIOLET : VIOLET_L);
    const top = base - h;
    // o miolo um pouco mais claro e os olhos acesos
    g.rect(x + sway - 1, top + 8, 2, Math.max(2, h - 14), '#2c2148');
    g.dots(AQUA, x + sway - 2, top + 2, x + sway + 1, top + 2, x + sway - 2, top + 3);
    g.dots(GLOW, x + sway - 1, top + 3, x + sway + 1, top + 3);
    g.dots(AQUA_D, x + sway - 1, top + 5, x + sway, top + 5);
  });
  halo(g, 31 + f, 6, 4, AQUA, 0.22);
  halo(g, 17 - f, 17, 4, AQUA, 0.22);
  return g;
}

// O Jacaré da Enchente (52 × 40): a bocarra aberta numa onda.
function flood(f: number): Grid {
  const g = new Grid(52, 40);
  const skin: Tones = ['#1f4a34', '#3b7a48', '#74b060'];
  const wave: Tones = ['#0e3a4a', TEAL, TEAL_L];
  // a onda que o traz (atrás)
  orb(g, 40, 23, 11, 14, wave, false);
  g.disc(33, 9 + f, 4, 2.5, wave[2]);
  g.disc(42, 8, 5, 2.5, wave[2]);
  g.dots(GLOW, 30, 8 + f, 33, 6 + f, 37, 7, 41, 5, 45, 6, 48, 9, 31, 11 + f);
  g.dots(AQUA, 35, 9, 39, 7, 44, 8, 47, 12, 49, 16, 46, 20);
  // a mandíbula de baixo e o fundo da boca
  poly(g, '#6e1626', 12, 17 - f, 36, 14, 38, 25, 14, 25);
  poly(g, '#b83a50', 18, 22, 32, 19, 34, 24, 18, 25);
  g.dots('#e58aa0', 22, 22, 26, 21, 30, 21);
  poly(g, skin[1], 8, 26, 22, 24, 38, 24, 40, 31, 22, 32, 10, 30);
  g.line(9, 29, 38, 31, skin[0]);
  g.line(9, 30, 22, 32, skin[0]);
  g.rect(10, 25, 26, 1, '#e2e7a8');
  // a de cima, erguida
  poly(g, skin[1], 5, 14 - f, 20, 7 - f, 32, 5, 40, 9, 40, 17, 28, 15, 10, 18 - f);
  g.line(8, 12 - f, 21, 7 - f, skin[2]);
  g.line(21, 7 - f, 32, 5, skin[2]);
  g.line(28, 15, 40, 17, skin[0]);
  g.dots(INK, 7, 13 - f, 9, 12 - f);
  // os dentes
  for (let i = 0; i < 6; i += 1) {
    const x = 9 + i * 4;
    const y = 17 - f + Math.round(i * -0.5);
    g.rect(x, y, 2, 2, BONE);
    g.set(x, y + 2, BONE);
    g.rect(11 + i * 4, 24, 2, 1, BONE);
    g.set(12 + i * 4, 23, BONE);
  }
  // o olho bravo
  g.disc(31, 5, 4.5, 4, skin[1]);
  g.rect(28, 4, 6, 4, '#ffd23a');
  g.rect(30, 4, 2, 4, INK);
  g.set(33, 4, WHITE);
  g.line(26, 2, 34, 4, INK, 2);
  // a água da frente, com a crista de espuma
  for (let x = 0; x < 52; x += 1) {
    const top = Math.round(32 + Math.sin((x + f * 3) / 3.2) * 1.6 - (x > 34 ? (x - 34) * 0.25 : 0));
    for (let y = top; y < 39; y += 1) g.set(x, y, y === top ? GLOW : y === top + 1 ? wave[2] : y > 36 ? wave[0] : wave[1]);
  }
  g.dots(AQUA, 6, 35, 7, 35, 8, 35, 20, 36, 21, 36, 22, 36, 34, 35, 35, 35, 44, 36, 45, 36);
  g.outline();
  // as gotas que saltam
  g.ball(3, 22 + f, 1, 1, AQUA);
  g.ball(16, 2 + f, 1, 1, AQUA);
  g.ball(47, 2 - f, 1, 1, GLOW);
  return g;
}

// O Rei do Lodo (58 × 58): um colosso de lama e raízes, coroa de ossos e
// galhos, olhos de brasa, gotas de lodo. O maior de todos.
function boss(f: number): Grid {
  const g = new Grid(58, 58);
  const b = f;
  // a poça e o corpo: um monte de lama
  g.ball(29, 54, 27, 2.5, MUD_D);
  orb(g, 30, 41 + b, 21, 14, T_MUD);
  // os ombros e os braços caídos (o da frente é maior)
  orb(g, 47, 39 + b, 6, 11, T_MUD);
  orb(g, 10, 38 + b, 7.5, 12, T_MUD);
  // as mãos de raiz
  [5, 8, 11, 14].forEach((x, i) => limb(g, x, 49 + b, x - 2 + i, 54, WOOD, 1));
  [44, 47, 50].forEach((x, i) => limb(g, x, 49 + b, x + i, 54, WOOD_D, 1));
  // a cabeça
  orb(g, 27, 21 + b, 12, 10, T_MUD);
  // as raízes que amarram o corpo
  inked(g, (p) => {
    p.hose(17, 30 + b, 28, 38 + b, 22, 52, WOOD, 2);
    p.hose(38, 30 + b, 36, 42 + b, 42, 52, WOOD, 2);
    p.hose(22, 36 + b, 32, 34 + b, 40, 38 + b, WOOD_D, 1);
    p.dots(WOOD_L, 19, 33 + b, 26, 42 + b, 38, 36 + b, 39, 46 + b);
  });
  // a bocarra: escura, com dentes de osso
  g.box(18, 27 + b, 17, 4 + f, '#190d14');
  for (let i = 0; i < 5; i += 1) {
    g.rect(19 + i * 3 + (i > 2 ? 1 : 0), 27 + b, 2, 2, BONE);
    g.set(20 + i * 3, 30 + b + f, BONE_D);
  }
  // os olhos de brasa sob a sobrancelha de lama
  g.box(16, 19 + b, 6, 3, EMBER);
  g.box(27, 19 + b, 6, 3, EMBER);
  g.rect(17, 20 + b, 3, 2, '#ffe27a');
  g.rect(28, 20 + b, 3, 2, '#ffe27a');
  g.dots(WHITE, 17, 20 + b, 28, 20 + b);
  g.dots(RED, 21, 21 + b, 32, 21 + b);
  g.line(14, 15 + b, 22, 18 + b, INK, 2);
  g.line(35, 15 + b, 27, 18 + b, INK, 2);
  g.dots(MUD_D, 24, 23 + b, 25, 24 + b, 24, 25 + b);
  // a coroa de ossos e galhos
  inked(g, (p) => {
    p.rect(16, 11 + b, 23, 2, BONE_D);
    p.rect(16, 11 + b, 23, 1, BONE);
    // os ossos (com a cabeça do osso em cima) e os galhos, alternados
    [17, 25, 33].forEach((x, i) => {
      const top = (i === 1 ? 4 : 6) + b;
      p.rect(x, top + 1, 2, 11 - top + b, BONE);
      p.dots(BONE, x - 1, top, x + 2, top, x, top + 1, x + 1, top + 1);
      p.set(x + 1, top + 4, BONE_D);
    });
    [21, 29, 37].forEach((x, i) => {
      p.line(x, 10 + b, x + (i - 1), 5 + b, WOOD);
      p.line(x + (i - 1), 7 + b, x + (i - 1) + 2, 4 + b, WOOD_D);
      p.line(x, 8 + b, x - 2, 6 + b, WOOD_D);
    });
  });
  g.dots(MOSS_L, 20, 11 + b, 28, 11 + b, 36, 11 + b);
  // o musgo, os cogumelos e o brilho molhado
  g.disc(46, 30 + b, 5, 1.5, MOSS);
  g.dots(MOSS_L, 43, 29 + b, 46, 29 + b, 49, 30 + b);
  g.disc(8, 28 + b, 5, 1.5, MOSS);
  g.dots(MOSS_L, 5, 27 + b, 8, 27 + b, 11, 28 + b);
  mushroom(g, 48, 29 + b, AQUA, GLOW);
  mushroom(g, 6, 27 + b, FUNGUS, '#f3c4ff');
  g.dots('#a8c6bc', 17, 14 + b, 18, 13 + b, 16, 15 + b, 5, 32 + b, 6, 31 + b, 12, 31 + b, 13, 31 + b, 14, 32 + b);
  // as gotas de lodo (escorrem de um quadro para o outro)
  const drip = (x: number, y: number, n: number) => {
    g.box(x, y, 1, n, MUD_L, false);
    g.box(x, y + n + 1, 1, 1, MUD_L, false);
  };
  drip(3, 46 + b, 2 + f * 2);
  drip(52, 47 + b, 3 - f);
  drip(36, 31 + b, 1 + f);
  drip(22, 51, 1 + f);
  halo(g, 19, 20 + b, 5, EMBER, 0.28);
  halo(g, 30, 20 + b, 5, EMBER, 0.28);
  halo(g, 48, 26 + b, 4, AQUA, 0.24);
  return g;
}

const ENEMY: Record<EnemyId, (f: number) => Grid> = { rats, thief, twins, shadows, flood, boss };
export function enemyGrid(id: EnemyId, frame: number): Grid {
  return ENEMY[id](frame ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Os itens (16 × 16)
// ---------------------------------------------------------------------------
const ITEM: Record<ItemId, (g: Grid) => void> = {
  // a lanterna: a alça, a tampa de ferrugem, o vidro com a luz água-viva
  lantern: (g) => {
    g.dots(INK, 6, 1, 7, 0, 8, 0, 9, 1, 5, 2, 10, 2);
    g.box(5, 3, 6, 1, RUST_L, false);
    g.box(4, 5, 8, 7, AQUA, false);
    g.rect(4, 5, 8, 1, AQUA_D);
    g.rect(11, 5, 1, 7, AQUA_D);
    g.rect(7, 7, 2, 4, GLOW);
    g.dots(WHITE, 7, 8, 8, 9);
    gloss(g, 5, 6);
    g.box(3, 13, 10, 1, RUST, false);
    halo(g, 8, 8, 7, AQUA, 0.26);
  },
  // as botas de lama: um par de canos altos, sujo embaixo
  boots: (g) => {
    const boot = (x: number, t: Tones) => {
      g.box(x, 2, 4, 9, t[1]);
      g.box(x, 9, 7, 4, t[1]);
      g.rect(x, 9, 4, 1, t[1]);
      g.rect(x, 2, 4, 1, t[2]);
      g.rect(x, 3, 1, 8, t[2]);
      g.rect(x, 12, 7, 1, MUD);
      g.rect(x + 3, 3, 1, 6, t[0]);
    };
    boot(2, ['#1f4a34', '#2f6a45', '#5c9a62']);
    boot(8, ['#2c5f3a', '#448a50', '#7abf70']);
    g.set(13, 9, GLASS);
    g.dots(MUD_L, 3, 12, 6, 13, 10, 12, 13, 13, 12, 10);
    g.dots(MUD, 1, 14, 5, 14, 11, 14);
  },
  // o remo: o cabo e a pá com uma faixa
  oar: (g) => {
    limb(g, 2, 14, 9, 7, WOOD, 1);
    g.ball(2, 14, 0.8, 0.8, WOOD_L);
    inked(g, (p) => {
      poly(p, WOOD_L, 8, 6, 11, 1, 14, 2, 14, 5, 10, 8);
      p.line(10, 4, 13, 2, GLASS);
      p.line(9, 7, 13, 5, TEAL_L);
      p.line(10, 8, 14, 5, WOOD);
    });
  },
  // o florete: lâmina fina, guarda em taça dourada
  sword: (g) => {
    limb(g, 6, 9, 14, 1, TIN, 1);
    g.dots(GLASS, 10, 5, 11, 4, 12, 3);
    g.ball(5, 10, 2, 2, GOLD);
    g.dots(GOLD_D, 6, 11, 5, 12, 4, 11);
    g.set(4, 9, WHITE);
    limb(g, 3, 12, 2, 13, RUST, 1);
    g.ball(1, 14, 0.7, 0.7, GOLD);
  },
  // a corda de prata, enrolada
  rope: (g) => {
    const coil: Tones = ['#8d93a6', '#d3d9e6', WHITE];
    orb(g, 8, 11, 5.5, 2.5, coil);
    orb(g, 8, 8, 5.5, 2.5, coil);
    orb(g, 8, 5, 5, 2.2, coil);
    g.disc(8, 5, 2, 0.6, INK);
    g.dots(coil[0], 4, 9, 6, 10, 8, 10, 10, 10, 12, 9, 4, 12, 6, 13, 8, 13, 10, 13);
    limb(g, 12, 12, 14, 14, coil[1], 1);
    g.dots(AQUA, 5, 7, 11, 4);
    gloss(g, 4, 3);
  },
  // o saquinho de pó brilhante
  powder: (g) => {
    orb(g, 8, 11, 4.5, 3.5, [VIOLET_D, VIOLET, VIOLET_L]);
    g.box(6, 6, 4, 2, VIOLET, false);
    g.rect(5, 7, 6, 1, GOLD);
    g.rect(5, 6, 6, 1, INK);
    g.rect(6, 5, 4, 1, MINT);
    g.dots(GOLD, 8, 11, 7, 12, 9, 12);
    g.dots(MINT, 8, 3, 5, 2, 11, 3, 3, 5, 13, 6);
    g.dots(GLOW, 8, 1, 6, 4, 10, 4, 12, 1);
    halo(g, 8, 3, 5, MINT, 0.24);
  },
  // o cajado com o cristal de luz
  staff: (g) => {
    limb(g, 6, 15, 8, 7, WOOD, 1);
    g.dots(WOOD_L, 7, 11, 6, 14);
    limb(g, 6, 7, 6, 5, WOOD_D, 1);
    limb(g, 11, 7, 11, 5, WOOD_D, 1);
    inked(g, (p) => {
      poly(p, AQUA, 8.5, 0, 6, 4, 8.5, 7, 11, 4);
      p.dots(GLOW, 8, 2, 8, 3, 7, 4, 8, 4);
      p.dots(GLASS, 7, 3, 8, 1);
      p.dots(AQUA_D, 10, 5, 9, 6);
    });
    halo(g, 8.5, 4, 6, AQUA, 0.28);
  },
  // o amuleto do brejo: uma pedra-olho verde num aro de raiz
  amulet: (g) => {
    g.dots(BONE_D, 4, 3, 5, 2, 6, 1, 7, 0, 8, 0, 9, 1, 10, 2, 11, 3);
    orb(g, 8, 9, 5, 5, T_WOOD);
    g.dots(WOOD_D, 4, 7, 6, 5, 11, 6, 12, 10, 9, 13, 5, 12);
    g.dots(WOOD_L, 5, 6, 8, 4, 10, 5);
    orb(g, 8, 9, 3, 3, [MOSS, MOSS_L, MINT]);
    g.rect(8, 7, 1, 5, INK);
    g.set(7, 9, INK);
    g.set(9, 9, INK);
    gloss(g, 6, 7);
    halo(g, 8, 9, 7, MINT, 0.2);
  },
};
export function itemGrid(id: ItemId): Grid {
  const g = new Grid(16, 16);
  ITEM[id](g);
  return g;
}

// ---------------------------------------------------------------------------
// As armadilhas (18 × 18)
// ---------------------------------------------------------------------------
const TRAP: Record<TrapId, (g: Grid) => void> = {
  // a poça de lama, com bolhas
  mud: (g) => {
    const mud: Tones = [MUD, '#7a6244', '#a68a64'];
    orb(g, 9, 12, 7.5, 4, mud);
    g.disc(9, 13, 4.5, 1.2, MUD);
    g.rect(4, 10, 4, 1, mud[2]);
    // as bolhas: duas estourando na lama, duas subindo (vítreas)
    g.ball(12, 10, 2, 2, mud[2]);
    g.dots(GLASS, 11, 9, 12, 8);
    g.ball(6, 12, 1, 1, mud[2]);
    g.ball(7, 5, 2, 2, 'rgba(201,255,244,0.4)');
    g.dots(GLASS, 6, 4, 7, 3);
    g.ball(13, 3, 1, 1, 'rgba(201,255,244,0.4)');
    g.set(13, 2, GLASS);
  },
  // o poço do fedor: pedra e uma fumaça verde
  stench: (g) => {
    const stone: Tones = ['#4d5262', TIN_D, '#a9aebb'];
    slab(g, 4, 11, 10, 5, stone);
    g.dots(stone[0], 7, 12, 7, 13, 11, 13, 11, 14, 5, 14);
    g.ball(9, 11, 5, 1.5, '#10210f');
    g.rect(5, 11, 8, 1, '#3f7a2c');
    const smoke = '#a4dc5a';
    inked(g, (p) => {
      p.disc(8, 8, 2, 1.5, smoke);
      p.disc(11, 5, 2, 1.5, smoke);
      p.disc(7, 3, 1.5, 1.2, smoke);
      p.dots(smoke, 9, 7, 10, 6, 9, 4, 8, 4);
      p.dots('#dff5a8', 7, 7, 10, 4, 6, 2);
    }, '#2f5d1f');
    g.dots(smoke, 13, 2, 4, 6);
  },
  // o charco da tristeza: uma lágrima grande e a chuva miúda
  sorrow: (g) => {
    orb(g, 9, 14, 7.5, 2.5, ['#0e3a4a', TEAL, TEAL_L]);
    g.rect(6, 14, 6, 1, TEAL_L);
    g.rect(7, 15, 4, 1, '#0e3a4a');
    inked(g, (p) => {
      poly(p, '#6fb7ff', 9, 1, 6, 7, 12, 7);
      p.disc(9, 7.5, 2.8, 2.5, '#6fb7ff');
      p.dots('#3f7fd0', 11, 8, 10, 9, 9, 10, 11, 7);
      p.dots(GLASS, 7, 7, 8, 5, 7, 8);
    });
    g.dots('#6fb7ff', 2, 3, 2, 4, 15, 5, 15, 6, 4, 8, 4, 9, 14, 10, 14, 11);
  },
  // as luzes do charco: três luzinhas flutuando
  lights: (g) => {
    const wisp = (x: number, y: number, c: string) => {
      g.ball(x, y, 2, 2, c);
      g.dots(GLOW, x, y, x - 1, y, x, y - 1, x + 1, y, x, y + 1);
      g.set(x - 1, y - 1, WHITE);
      g.dots(c, x, y + 5, x + 1, y + 7);
      halo(g, x, y, 4, c, 0.3);
    };
    wisp(4, 6, AQUA);
    wisp(13, 4, MINT);
    wisp(9, 12, FUNGUS);
  },
  // o fogo do brejo: um jato saindo do chão
  fire: (g) => {
    inked(g, (p) => {
      poly(p, EMBER_D, 9, 0, 5, 8, 5, 12, 13, 12, 13, 8);
      p.disc(9, 10, 4, 3.5, EMBER_D);
      poly(p, EMBER, 9, 3, 7, 9, 7, 12, 11, 12, 11, 9);
      p.disc(9, 11, 2.5, 2.5, EMBER);
      p.rect(8, 8, 2, 5, GOLD);
      p.dots('#fff3b0', 8, 11, 9, 11, 8, 12, 9, 12, 9, 10);
    });
    orb(g, 9, 15, 7, 1.5, T_MUD);
    g.rect(6, 14, 7, 1, INK);
    g.rect(7, 14, 5, 1, GOLD);
    g.dots(EMBER, 3, 6, 14, 4, 15, 9);
    halo(g, 9, 8, 8, EMBER, 0.22);
  },
};
export function trapGrid(id: TrapId): Grid {
  const g = new Grid(18, 18);
  TRAP[id](g);
  return g;
}

// ---------------------------------------------------------------------------
// Os ícones das casas do mapa (14 × 14): desenhados linha a linha, grossos,
// para ler de longe. O nanquim entra depois, em volta de tudo.
// ---------------------------------------------------------------------------
const PAL: Record<string, string> = {
  k: INK,
  w: GLASS,
  b: BONE,
  B: BONE_D,
  a: AQUA,
  g: GLOW,
  y: GOLD,
  Y: GOLD_D,
  e: EMBER,
  E: EMBER_D,
  x: RED,
  o: WOOD,
  O: WOOD_D,
  p: WOOD_L,
  n: MOSS_L,
  c: TEAL_L,
  s: TEAL,
  S: PETROL,
  l: VIOLET_L,
  v: VIOLET,
  f: '#fff3b0',
};
type Tile = TileKind | 'hidden' | 'start';
const TILE: Record<Tile, string[]> = {
  // pegadas (uma pata: lê como "rastro" mesmo bem pequena)
  trail: [
    '..............',
    '....bb..bb....',
    '....bB..bB....',
    '.bb........bb.',
    '.bB..bbbb..bB.',
    '....bwbbbb....',
    '...bbbbbbbB...',
    '...bbbbbbbB...',
    '...bbbbbbBB...',
    '....bbBBBB....',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  // baú de madeira
  chest: [
    '..............',
    '..............',
    '...oooooooo...',
    '..oppppppppo..',
    '..opwpppppoo..',
    '..YYYYYYYYYY..',
    '..oooyyyyooo..',
    '..oooyOOyooo..',
    '..ooooyyoooo..',
    '..oooooooooo..',
    '..OOOOOOOOOO..',
    '..............',
    '..............',
    '..............',
  ],
  // estrela (um encontro)
  meet: [
    '..............',
    '......yy......',
    '......yy......',
    '.....ywyy.....',
    '.yyyyywyyyyyy.',
    '..yywyyyyyyY..',
    '...yyyyyyyY...',
    '....yyyyyy....',
    '...yyyyyyyY...',
    '...yyyYYyyY...',
    '..yyyY..YyyY..',
    '..yY......YY..',
    '..............',
    '..............',
  ],
  // caveira (um inimigo)
  enemy: [
    '..............',
    '....bbbbbb....',
    '...bwbbbbbb...',
    '..bwbbbbbbbB..',
    '..bbbbbbbbbB..',
    '..bkkkbbkkkB..',
    '..bkxkbbkxkB..',
    '..bbbbkkbbbB..',
    '...bbbbbbbB...',
    '....bkbkbk....',
    '....bbbbbB....',
    '..............',
    '..............',
    '..............',
  ],
  // ponto de exclamação (uma armadilha)
  trap: [
    '..............',
    '.....eeee.....',
    '.....ewee.....',
    '.....ewee.....',
    '.....eeeE.....',
    '.....eeeE.....',
    '......eE......',
    '......eE......',
    '..............',
    '......ee......',
    '.....eeeE.....',
    '.....eeEE.....',
    '......EE......',
    '..............',
  ],
  // placa de duas setas (a bifurcação)
  fork: [
    '..............',
    '......OO......',
    '...ppppppp....',
    '..pppppppo....',
    '...ooooooo....',
    '......OO......',
    '....ppppppp...',
    '....opppppop..',
    '....ooooooo...',
    '......OO......',
    '......OO......',
    '......OO......',
    '.....nOOn.....',
    '..............',
  ],
  // fogueira (o acampamento)
  camp: [
    '..............',
    '......e.......',
    '.....Ee.......',
    '.....eee......',
    '....Eeyee.....',
    '....eyyee.....',
    '...EeyfyeE....',
    '...eeyfyee....',
    '....eyyye.....',
    '..pp.eee.pp...',
    '...ppooopp....',
    '..ooOOOOOoo...',
    '..OO.....OO...',
    '..............',
  ],
  // coroa (o chefe)
  boss: [
    '..............',
    '..............',
    '..y...yy...y..',
    '.yyy..yy..yyy.',
    '..y..yyyy..y..',
    '..yy.yyyy.yy..',
    '..yyyyyyyyyy..',
    '..ywyyyyyyyY..',
    '..yyxyyayyxY..',
    '..yyyyyyyyyY..',
    '..YYYYYYYYYY..',
    '..............',
    '..............',
    '..............',
  ],
  // onda com olhinhos (a casa alagada)
  flood: [
    '..............',
    '..............',
    '...gggg....g..',
    '..ggccccg.....',
    '..gcccccccg...',
    '...cwkccwkcg..',
    '..ccwkccwkcc..',
    '.gcccccccccc..',
    '.cccccccccccc.',
    '.csccsccscccs.',
    '.ssssssssssss.',
    '.SSsSSSSsSSSS.',
    '..............',
    '..............',
  ],
  // ponto de interrogação (a neblina esconde a casa)
  hidden: [
    '..............',
    '....llll......',
    '...llwlll.....',
    '...ll..llv....',
    '.......llv....',
    '......llv.....',
    '.....llv......',
    '.....llv......',
    '..............',
    '.....ll.......',
    '.....llv......',
    '.....vv.......',
    '..............',
    '..............',
  ],
  // o cais (a partida)
  start: [
    '..............',
    '..O........O..',
    '..O........O..',
    '..p........p..',
    '.pppppppppppp.',
    '.oooooooooooo.',
    '.OOOOOOOOOOOO.',
    '..O...OO...O..',
    '..O...OO...O..',
    '.cOcccOOcccOc.',
    '.sscsssscssss.',
    '.SSSSsSSSSSsS.',
    '..............',
    '..............',
  ],
};
export function tileGrid(kind: TileKind | 'hidden' | 'start'): Grid {
  const g = new Grid(14, 14);
  g.rows(0, 0, TILE[kind], PAL);
  g.outline();
  // a névoa em volta da casa escondida (depois do nanquim, para não ganhar contorno)
  if (kind === 'hidden') {
    const mist = 'rgba(201,255,244,0.28)';
    [
      [2, 11, 3],
      [9, 12, 4],
      [10, 3, 3],
      [1, 5, 2],
    ].forEach(([x, y, w]) => {
      for (let i = 0; i < w; i += 1) if (!g.get(x + i, y)) g.set(x + i, y, mist);
    });
  }
  return g;
}

// ---------------------------------------------------------------------------
// As peças do jogo
// ---------------------------------------------------------------------------

// O baú grande (30 × 26), fechado e aberto com o brilho saindo.
export function chestGrid(open: boolean): Grid {
  const g = new Grid(30, 26);
  shadow(g, 15, 24, 13);
  const bands = (y: number, h: number) => {
    g.rect(6, y, 2, h, GOLD);
    g.rect(22, y, 2, h, GOLD);
    g.rect(7, y, 1, h, GOLD_D);
    g.rect(23, y, 1, h, GOLD_D);
  };
  if (open) {
    // a tampa jogada para trás
    inked(g, (p) => {
      poly(p, WOOD_D, 5, 3, 25, 3, 26, 11, 4, 11);
      p.rect(5, 3, 21, 1, WOOD);
      p.rect(7, 3, 2, 9, GOLD_D);
      p.rect(21, 3, 2, 9, GOLD_D);
      p.dots(WOOD, 11, 6, 12, 6, 16, 8, 17, 8);
    });
    // o que brilha lá dentro
    g.box(4, 11, 22, 3, '#2a1a10', false);
    g.ball(10, 12, 2, 1.5, GOLD);
    g.ball(15, 11, 2.5, 2, GOLD);
    g.ball(20, 12, 2, 1.5, GOLD);
    g.dots(WHITE, 9, 11, 14, 10, 19, 11);
    g.ball(12, 12, 1, 1, AQUA);
    g.set(12, 11, GLOW);
    // os raios e as faíscas
    g.dots(GOLD, 15, 1, 15, 2, 9, 0, 10, 1, 21, 0, 20, 1, 5, 6, 24, 6);
    g.dots(GLOW, 15, 5, 11, 4, 19, 4, 13, 7, 17, 7);
    g.dots(WHITE, 15, 7, 12, 2, 18, 2);
  } else {
    // a tampa abaulada, com as tábuas
    g.ball(15, 13, 11, 8, WOOD, 't');
    g.disc(15, 13, 11, 8, WOOD, 't');
    for (let x = 5; x <= 25; x += 1) if (g.get(x, 6) === WOOD || g.get(x, 7) === WOOD) g.set(x, g.get(x, 6) === WOOD ? 6 : 7, WOOD_L);
    g.rect(5, 9, 21, 1, WOOD_D);
    g.dots(WOOD_D, 11, 6, 11, 7, 11, 8, 18, 6, 18, 7, 18, 8);
    bands(5, 9);
    // o reflexo vítreo em arco no canto de cima
    g.dots(GLASS, 5, 9, 5, 8, 6, 7, 7, 6, 8, 6, 9, 5);
  }
  // o corpo do baú
  slab(g, 4, 14, 22, 9, T_WOOD, false);
  g.rect(4, 18, 22, 1, WOOD_D);
  bands(14, 9);
  g.rect(4, 14, 22, 1, GOLD);
  g.rect(4, 15, 22, 1, GOLD_D);
  // a fechadura
  g.box(13, 14, 4, 5, GOLD, false);
  g.rect(13, 14, 1, 5, '#ffe9a8');
  g.rect(15, 16, 1, 2, INK);
  g.dots(INK, 5, 21, 24, 21);
  if (open) {
    halo(g, 15, 8, 12, GOLD, 0.22);
  }
  return g;
}

// O dado (18 × 18): osso, com o brilho vítreo no canto. Face 0 = girando.
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};
export function dieGrid(face: number): Grid {
  const g = new Grid(18, 18);
  // o corpo de osso, de cantos comidos
  g.box(2, 2, 14, 14, BONE);
  g.rect(2, 2, 1, 1, INK);
  g.rect(15, 2, 1, 1, INK);
  g.rect(2, 15, 1, 1, INK);
  g.rect(15, 15, 1, 1, INK);
  g.rect(3, 15, 12, 1, BONE_D);
  g.rect(15, 3, 1, 12, BONE_D);
  g.rect(3, 14, 12, 1, '#d6cdae');
  g.rect(14, 3, 1, 12, '#d6cdae');
  // o reflexo vítreo: um arco no canto de cima
  g.rect(3, 2, 7, 1, WHITE);
  g.rect(2, 3, 1, 6, WHITE);
  g.dots(GLASS, 3, 3, 4, 3, 3, 4, 5, 3, 3, 5);
  const pips = PIPS[Math.round(face)];
  if (pips) {
    pips.forEach(([c, r]) => {
      const x = 4 + c * 4;
      const y = 4 + r * 4;
      g.rect(x, y, 2, 2, INK);
      g.set(x + 1, y + 2, '#d6cdae');
    });
  } else {
    // girando: uma interrogação violeta e os riscos do giro nos cantos
    g.rows(6, 4, ['.vvvv.', 'vv..vv', '....vv', '...vv.', '..vv..', '..vv..', '......', '..vv..', '..vv..'], { v: VIOLET });
    g.dots(AQUA, 0, 5, 0, 7, 17, 10, 17, 12, 5, 17, 7, 17, 10, 0, 12, 0);
    g.dots(GLOW, 0, 6, 17, 11, 6, 17, 11, 0);
  }
  return g;
}

// A canoa no cais (46 × 36): o desenho da loja e do topo do modal.
export function canoeGrid(lit: boolean, frame: number): Grid {
  const f = frame ? 1 : 0;
  const g = new Grid(46, 36);
  const water = '#0c2a36';
  // a água escura, com a beira de luz
  g.rect(0, 26, 46, 10, water);
  g.rect(0, 26, 46, 1, TEAL);
  g.rect(0, 35, 46, 1, INK);
  g.rect(0, 25, 46, 1, INK);
  // o cais curto: as estacas entram na água
  g.box(3, 17, 2, 12, WOOD_D, false);
  g.box(12, 17, 2, 12, WOOD_D, false);
  slab(g, 0, 15, 16, 3, T_WOOD, false);
  g.dots(WOOD_D, 5, 16, 10, 16, 14, 16);
  // o poste e o braço da lanterna
  g.box(6, 2, 2, 13, WOOD, false);
  g.rect(6, 2, 1, 13, WOOD_L);
  g.box(8, 2, 5, 1, WOOD, false);
  g.line(12, 4, 12, 5, INK);
  // a lanterna
  g.box(11, 7, 3, 4, lit ? GOLD : '#3b4656', false);
  g.rect(10, 6, 5, 1, INK);
  g.rect(11, 6, 3, 1, RUST);
  if (lit) {
    g.rect(12, 8, 1, 2, '#fff3b0');
    g.set(11, 7, GLASS);
  } else {
    g.set(11, 7, TIN_D);
  }
  // a canoa (balança um ponto) e a corda que a prende
  const b = f;
  g.line(13, 19, 18, 21 + b, BONE_D);
  inked(g, (p) => {
    poly(p, WOOD, 16, 21 + b, 19, 19 + b, 21, 22 + b, 39, 22 + b, 42, 18 + b, 44, 20 + b, 41, 27 + b, 20, 27 + b);
    p.rect(19, 22 + b, 22, 1, WOOD_L);
    p.line(17, 21 + b, 19, 20 + b, WOOD_L);
    p.line(41, 21 + b, 43, 19 + b, WOOD_L);
    p.rect(20, 25 + b, 21, 1, WOOD_D);
    p.rect(21, 27 + b, 20, 1, WOOD_D);
    p.dots(WOOD_D, 25, 24 + b, 31, 24 + b, 37, 24 + b);
    p.dots(GLASS, 20, 23 + b, 21, 23 + b, 22, 23 + b);
  });
  // o remo deitado dentro dela
  limb(g, 24, 21 + b, 35, 18 + b, WOOD_L, 1);
  g.box(35, 16 + b, 3, 2, WOOD_L);
  // a água na frente do casco e os reflexos
  g.rect(18, 28 + b, 26, 1, water);
  g.rect(17 + f, 28 + b, 9, 1, TEAL);
  g.rect(30 - f, 28 + b, 11, 1, TEAL);
  g.dots(AQUA, 18 + f, 28 + b, 31 - f, 28 + b);
  g.rect(22, 30, 14, 1, '#3d2a1a');
  g.rect(25 + f, 32, 8, 1, '#3d2a1a');
  g.rect(2 - f + 1, 30, 5, 1, TEAL);
  g.rect(38 + f, 31, 6, 1, TEAL);
  g.rect(5, 33, 7, 1, TEAL);
  if (lit) {
    // o reflexo da lanterna na água e o halo
    g.rect(10, 29, 5, 1, GOLD);
    g.rect(11 - f, 31, 3, 1, GOLD_D);
    g.set(12, 33, GOLD_D);
    halo(g, 12, 9, 7 + f, GOLD, 0.26);
  }
  return g;
}

// A minhoca (12 × 12): a isca.
export function wormGrid(): Grid {
  const g = new Grid(12, 12);
  inked(g, (p) => {
    // o corpo em onda, de gomos
    p.rows(1, 4, ['.ppp...pp.', 'ppppp.pppp', 'pp.ppppp.p', '....ppp...'], { p: PINK });
    p.dots('#c96a84', 3, 5, 5, 6, 7, 7, 9, 5, 1, 6);
    p.dots('#f6b8c6', 2, 4, 3, 4, 8, 4);
  });
  // o olhinho
  g.set(10, 5, INK);
  return g;
}

// A estrelinha (7 × 7): cheia ou vazia.
export function starGrid(on: boolean): Grid {
  const g = new Grid(7, 7);
  const c = on ? GOLD : '#3b4656';
  g.rows(0, 0, ['...c...', '..ccc..', 'ccccccc', '.ccccc.', '.ccccc.', '.cc.cc.', 'cc...cc'], { c });
  if (on) {
    g.dots('#fff3b0', 3, 1, 2, 2, 3, 2);
    g.dots(GOLD_D, 5, 4, 4, 4, 5, 5, 6, 6);
  } else {
    g.dots('#566273', 3, 0, 2, 1, 0, 2, 1, 2);
  }
  return g;
}

// A marca de expedição vencida (9 × 9): uma runa entalhada, acesa.
export function markGrid(): Grid {
  const g = new Grid(9, 9);
  orb(g, 4, 4, 3, 3, ['#10242e', TEAL, TEAL_L]);
  g.dots(AQUA, 4, 2, 4, 3, 4, 4, 4, 5, 4, 6, 3, 3, 2, 2, 5, 3, 6, 2);
  g.dots(GLOW, 4, 3, 4, 4);
  return g;
}

// ---------------------------------------------------------------------------
// As faixas de cenário (96 × 30), uma por região: o fundo do mapa
// ---------------------------------------------------------------------------

// um junco com a espiga (a taboa)
function reed(g: Grid, x: number, top: number, base: number, c: string, head: boolean) {
  g.rect(x, top, 1, base - top, c);
  if (head) g.rect(x, top - 1, 1, 3, '#5a3d24');
}

// 1 · a Margem: juncos, água rasa, vaga-lumes
function shore(g: Grid) {
  const rnd = seeded(7);
  g.rect(0, 0, 96, 30, '#0f1a24');
  g.rect(0, 9, 96, 5, '#11222d');
  g.rect(0, 14, 96, 4, '#132a36');
  // a mata do outro lado
  for (let x = 0; x < 96; x += 1) {
    const h = 3 + Math.round(Math.sin(x / 5) * 1.5 + Math.sin(x / 2.3) + rnd() * 1.5);
    g.rect(x, 18 - h, 1, h, '#0c1a1c');
  }
  // a água rasa: faixas de petróleo e fios de luz
  g.rect(0, 18, 96, 12, PETROL);
  g.rect(0, 18, 96, 1, TEAL);
  g.rect(0, 24, 96, 6, '#102c38');
  for (let i = 0; i < 16; i += 1) {
    const x = Math.floor(rnd() * 90);
    const y = 20 + Math.floor(rnd() * 9);
    g.rect(x, y, 3 + Math.floor(rnd() * 5), 1, i % 4 === 0 ? TEAL_L : TEAL);
  }
  // as vitórias-régias
  [
    [14, 25],
    [41, 22],
    [58, 27],
    [80, 23],
  ].forEach(([x, y]) => {
    g.rect(x, y, 6, 1, MOSS);
    g.rect(x + 1, y - 1, 4, 1, MOSS_L);
    g.set(x + 2, y - 1, GLASS);
    g.set(x + 3, y, PETROL);
  });
  // os juncos, em moitas (os de trás mais escuros)
  [3, 22, 34, 50, 67, 76, 90].forEach((cx, k) => {
    for (let i = 0; i < 6; i += 1) {
      const x = cx + Math.round((rnd() - 0.5) * 8);
      const top = 7 + Math.floor(rnd() * 8);
      reed(g, x, top, 22 + (k % 3) * 3, i % 2 ? MOSS_D : MOSS, i % 3 === 0);
      if (i % 3 === 1) g.set(x + 1, top + 2, MOSS_L);
    }
  });
  // os vaga-lumes
  [
    [10, 6],
    [29, 11],
    [45, 4],
    [62, 9],
    [72, 14],
    [86, 5],
    [54, 16],
  ].forEach(([x, y], i) => {
    halo(g, x, y, 3, i % 2 ? MINT : AQUA, 0.3, true);
    g.set(x, y, GLOW);
  });
}

// 2 · o Brejo Fundo: raízes de mangue, luzes ao longe
function deep(g: Grid) {
  const rnd = seeded(23);
  g.rect(0, 0, 96, 30, '#0a141c');
  g.rect(0, 8, 96, 8, '#0d1c26');
  g.rect(0, 16, 96, 6, '#10242e');
  // as luzes ao longe, entre os troncos
  [
    [12, 13],
    [30, 10],
    [47, 14],
    [63, 11],
    [84, 13],
    [74, 16],
  ].forEach(([x, y], i) => {
    const c = i % 3 === 0 ? GOLD : i % 3 === 1 ? AQUA : MINT;
    halo(g, x, y, 4, c, 0.24, true);
    g.set(x, y, i % 3 === 0 ? '#fff3b0' : GLOW);
  });
  // a água parada
  g.rect(0, 22, 96, 8, '#0b222c');
  g.rect(0, 22, 96, 1, '#17414c');
  for (let i = 0; i < 12; i += 1) g.rect(Math.floor(rnd() * 90), 24 + Math.floor(rnd() * 5), 3 + Math.floor(rnd() * 4), 1, '#143642');
  // os troncos de trás (silhuetas)
  [8, 38, 70].forEach((x) => {
    g.rect(x, 0, 4, 20, '#0c1a1c');
    g.hose(x, 16, x - 5, 18, x - 7, 23, '#0c1a1c', 1);
    g.hose(x + 3, 16, x + 8, 18, x + 10, 23, '#0c1a1c', 1);
  });
  // os troncos da frente e as raízes em arco
  const bark = '#1d2f28';
  const barkL = '#2f4a3c';
  [20, 55, 88].forEach((x, k) => {
    g.rect(x, 0, 6, 15, bark);
    g.rect(x, 0, 1, 15, barkL);
    g.rect(x + 5, 0, 1, 15, '#121f1a');
    [-12, -7, -3, 4, 9, 14].forEach((dx, i) => {
      const from = x + 1 + i;
      g.hose(from, 13, from + dx * 0.7, 15 + (i % 2) * 2, x + 3 + dx, 25 + (i % 3), i % 2 ? bark : barkL, 1 + (i % 2));
    });
    // o musgo pendurado e um cogumelo aceso
    for (let i = 0; i < 4; i += 1) {
      const mx = x - 6 + i * 5 + k;
      g.rect(mx, 0, 1, 3 + Math.floor(rnd() * 5), MOSS_D);
    }
    g.rect(x + 1, 8 + k, 2, 1, FUNGUS);
    g.set(x + 1, 7 + k, '#f3c4ff');
  });
  for (let i = 0; i < 10; i += 1) g.rect(Math.floor(rnd() * 96), 0, 1, 2 + Math.floor(rnd() * 4), MOSS_D);
  // os reflexos das luzes na água
  g.rect(11, 25, 3, 1, GOLD_D);
  g.rect(46, 26, 3, 1, AQUA_D);
  g.rect(62, 24, 3, 1, '#4fa890');
  g.rect(83, 27, 3, 1, AQUA_D);
}

// 3 · a Ilha da Névoa: árvores mortas, névoa, lua
function isle(g: Grid) {
  const rnd = seeded(41);
  g.rect(0, 0, 96, 30, '#141226');
  g.rect(0, 10, 96, 8, '#191a30');
  g.rect(0, 18, 96, 12, '#141c2a');
  // a lua, com o reflexo vítreo e o halo
  halo(g, 74, 8, 9, '#c9d6ff', 0.18, true);
  g.disc(74, 8, 4.5, 4.5, BONE);
  g.disc(76, 7, 3.5, 3.5, '#d6cdae');
  g.dots(BONE_D, 73, 10, 76, 6, 75, 9);
  g.dots(WHITE, 71, 6, 72, 5, 73, 4);
  // as estrelas
  for (let i = 0; i < 9; i += 1) g.set(Math.floor(rnd() * 96), Math.floor(rnd() * 8), i % 3 ? '#6f6a98' : GLASS);
  // a ilha: um morro baixo
  for (let x = 0; x < 96; x += 1) {
    const h = 4 + Math.round(Math.sin((x - 20) / 18) * 3 + Math.sin(x / 4) * 0.6);
    g.rect(x, 24 - h, 1, h + 6, '#0e1220');
  }
  // as árvores mortas
  const tree = (x: number, base: number, h: number, c: string) => {
    g.rect(x, base - h, 2, h, c);
    g.line(x, base - h + 4, x - 5, base - h - 1, c);
    g.line(x - 3, base - h + 1, x - 4, base - h - 4, c);
    g.line(x + 1, base - h + 6, x + 6, base - h + 1, c);
    g.line(x + 4, base - h + 3, x + 7, base - h - 2, c);
    g.line(x + 1, base - h, x + 2, base - h - 4, c);
    g.line(x, base - h + 9, x - 4, base - h + 6, c);
  };
  tree(12, 21, 15, '#0c0e1a');
  tree(33, 19, 12, '#1b1a2e');
  tree(52, 20, 16, '#0c0e1a');
  tree(88, 22, 14, '#0c0e1a');
  tree(66, 20, 9, '#1b1a2e');
  // um corvo de olho aceso num galho
  g.rect(57, 6, 3, 2, '#0c0e1a');
  g.set(57, 6, AQUA);
  // a água e a névoa em faixas (misturada ao fundo)
  g.rect(0, 26, 96, 4, '#101a28');
  g.rect(0, 26, 96, 1, '#24304a');
  const mist = (x: number, y: number, w: number, a: number) => {
    for (let i = 0; i < w; i += 1) {
      const cur = g.get((x + i + 96) % 96, y);
      if (cur && cur[0] === '#') g.set((x + i + 96) % 96, y, mix(cur, '#c9d6ff', i < 2 || i > w - 3 ? a * 0.5 : a));
    }
  };
  mist(0, 17, 30, 0.22);
  mist(22, 19, 44, 0.3);
  mist(60, 18, 36, 0.2);
  mist(4, 22, 52, 0.34);
  mist(48, 23, 48, 0.3);
  mist(-6, 25, 40, 0.24);
  mist(30, 27, 50, 0.2);
  mist(70, 21, 22, 0.26);
  // as luzinhas no meio da névoa
  [
    [25, 21],
    [43, 24],
    [81, 20],
  ].forEach(([x, y]) => {
    halo(g, x, y, 3, AQUA, 0.26, true);
    g.set(x, y, GLOW);
  });
}

export function bannerGrid(region: RegionId): Grid {
  const g = new Grid(96, 30);
  if (region === 1) shore(g);
  else if (region === 2) deep(g);
  else isle(g);
  return g;
}
