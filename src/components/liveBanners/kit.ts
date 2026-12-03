// As ferramentas dos banners vivos (03/12/2026): o Aquário e o Pântano
// Encantado, os dois kits da Cobra em que o banner é um lugar que vive.
//
// Tudo é pixel de verdade: a cena é desenhada num canvas pequeno (1 pixel da
// cena = 2 px da tela) e esticada sem suavizar, como os móveis do Habbo e o
// estúdio da Persona (personaWorld/pixel.ts). Os bichos são montados aqui uma
// vez, com o contorno escuro em volta (o traço do Habbo), e só carimbados a
// cada quadro.

export type Ctx = CanvasRenderingContext2D;

// 1 pixel da cena = 2 px da tela (o mesmo degrau dos cantos e fios de 2 px do
// cartão do perfil, styles/profileCard.css); nas capas altas (o cartão do
// perfil no computador), 3 px: os bichos ficam do tamanho certo no banner largo.
export const pxFor = (cssHeight: number) => (cssHeight >= 120 ? 3 : 2);

// Sorteio com semente (mulberry32): o mesmo dono vê o mesmo aquário em
// qualquer aparelho, e cada aquário é diferente do outro.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

// ---------------------------------------------------------------------------
// O relógio de Brasília e a lua
// ---------------------------------------------------------------------------

let spFormat: Intl.DateTimeFormat | null = null;
// A hora em São Paulo, com fração (13,5 = 13h30). O aquário acende e apaga e o
// pântano anoitece pelo horário de Brasília (o mesmo do banco).
export function spHour(d: Date = new Date()): number {
  try {
    spFormat ??= new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const parts = spFormat.formatToParts(d);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return (h % 24) + m / 60;
  } catch {
    return (d.getUTCHours() + 21 + d.getUTCMinutes() / 60) % 24;
  }
}

// A fase da lua média (0 = nova, 0,5 = cheia): a mesma conta do banco
// (kit_full_moons: 2000-01-21 04:40 UTC + n × 29,530588853 dias).
const FULL_REF = Date.UTC(2000, 0, 21, 4, 40);
const SYNODIC = 29.530588853 * 86400000;
export function moonPhase(d: Date = new Date()): number {
  const k = (d.getTime() - FULL_REF) / SYNODIC + 0.5;
  return k - Math.floor(k);
}

// ---------------------------------------------------------------------------
// Cores
// ---------------------------------------------------------------------------

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  return toHex(lerp(r1, r2, t), lerp(g1, g2, t), lerp(b1, b2, t));
}

export function rgba(c: string, a: number): string {
  const [r, g, b] = hex(c);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------------------
// Bichos e peças
// ---------------------------------------------------------------------------

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

// Um desenho linha a linha: cada letra é uma cor da paleta, o ponto é vazio.
export function fromRows(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length));
  const c = canvas(w, rows.length);
  const ctx = c.getContext('2d') as Ctx;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const col = pal[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

// Um bicho pintado ponto a ponto (colorAt devolve a cor ou null) e o contorno
// escuro em volta, montado sozinho: todo ponto vazio encostado num ponto
// pintado vira contorno. A peça ganha 1 px de margem de cada lado.
export function build(w: number, h: number, colorAt: (x: number, y: number) => string | null, outline: string): HTMLCanvasElement {
  const grid: (string | null)[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) grid.push(colorAt(x, y));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? null : grid[y * w + x]);
  const c = canvas(w + 2, h + 2);
  const ctx = c.getContext('2d') as Ctx;
  for (let y = -1; y <= h; y += 1) {
    for (let x = -1; x <= w; x += 1) {
      const col = at(x, y);
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      } else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
        ctx.fillStyle = outline;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
    }
  }
  return c;
}

export function flipX(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = canvas(src.width, src.height);
  const ctx = c.getContext('2d') as Ctx;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

export function flipY(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = canvas(src.width, src.height);
  const ctx = c.getContext('2d') as Ctx;
  ctx.translate(0, src.height);
  ctx.scale(1, -1);
  ctx.drawImage(src, 0, 0);
  return c;
}

// Repinta cada ponto de uma peça (desbotar o peixe frágil, o morto).
export function recolor(src: HTMLCanvasElement, fn: (r: number, g: number, b: number) => [number, number, number]): HTMLCanvasElement {
  const c = canvas(src.width, src.height);
  const ctx = c.getContext('2d') as Ctx;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const [r, g, b] = fn(d[i], d[i + 1], d[i + 2]);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export const fade = (amount: number) => (r: number, g: number, b: number): [number, number, number] => {
  const l = r * 0.3 + g * 0.59 + b * 0.11;
  return [lerp(r, l + 18, amount), lerp(g, l + 18, amount), lerp(b, l + 22, amount)];
};

// Elipse cheia, linha a linha (sem meio-pixel).
export function disc(ctx: Ctx, cx: number, cy: number, a: number, b: number, col: string): void {
  ctx.fillStyle = col;
  for (let dy = -Math.floor(b); dy <= Math.floor(b); dy += 1) {
    const half = Math.round(a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (b * b))));
    if (half > 0) ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2, 1);
  }
}

// Anel de 1 px (a onda de um toque na água, um pingo no lago).
export function ring(ctx: Ctx, cx: number, cy: number, a: number, b: number, col: string): void {
  ctx.fillStyle = col;
  const steps = Math.max(12, Math.round(a * 5));
  let last = '';
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(t) * a);
    const y = Math.round(cy + Math.sin(t) * b);
    const key = `${x},${y}`;
    if (key === last) continue;
    last = key;
    ctx.fillRect(x, y, 1, 1);
  }
}

// A letrinha "+1" (3 × 5) que sobe com a ficha.
const GLYPHS: Record<string, string[]> = {
  '+': ['...', '.k.', 'kkk', '.k.', '...'],
  '1': ['.k.', 'kk.', '.k.', '.k.', 'kkk'],
};
export function plusOne(ctx: Ctx, x: number, y: number, col: string, shadow: string): void {
  let cx = Math.round(x);
  for (const ch of '+1') {
    const rows = GLYPHS[ch];
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx += 1) {
        if (row[rx] !== 'k') continue;
        ctx.fillStyle = shadow;
        ctx.fillRect(cx + rx, Math.round(y) + ry + 1, 1, 1);
        ctx.fillStyle = col;
        ctx.fillRect(cx + rx, Math.round(y) + ry, 1, 1);
      }
    });
    cx += 4;
  }
}

// As fichas do Poster Jackpot em pixel (o mesmo desenho do porta-fichas,
// posterJackpot/Chips.tsx): a comum azul-royal com encaixes marfim, a especial
// orquídea com encaixes dourados e a lendária amarela com a coroa.
export type ChipKind = 'chip' | 'special' | 'legend';
const CHIP_ROWS = ['..kkkkk..', '.kaRaRak.', 'kRbbbbbRk', 'kabbcbbak', 'kRbcccbRk', 'kabbbbbak', 'kRbbbbbRk', '.kaRaRak.', '..kkkkk..'];
const CHIP_LEGEND_ROWS = ['..kkkkk..', '.kaRaRak.', 'kRbbbbbRk', 'kacbcbcak', 'kRbcccbRk', 'kabcccbak', 'kRbbbbbRk', '.kaRaRak.', '..kkkkk..'];
const CHIP_PAL: Record<ChipKind, Record<string, string>> = {
  chip: { k: '#0b1240', a: '#2a46d8', R: '#f3ead3', b: '#1f35b0', c: '#5b78ff' },
  special: { k: '#2a0b3a', a: '#b04fd6', R: '#f4c454', b: '#8a33b3', c: '#e3a4ff' },
  legend: { k: '#3a2400', a: '#f4c454', R: '#fff1a8', b: '#d99a1e', c: '#7a4a08' },
};
const chipCache = new Map<ChipKind, HTMLCanvasElement>();
export function chipSprite(kind: ChipKind): HTMLCanvasElement {
  let c = chipCache.get(kind);
  if (!c) {
    c = fromRows(kind === 'legend' ? CHIP_LEGEND_ROWS : CHIP_ROWS, CHIP_PAL[kind]);
    chipCache.set(kind, c);
  }
  return c;
}

// Brilhinho em cruz (o brilho dourado no fundo do lago, as faíscas).
export function sparkle(ctx: Ctx, x: number, y: number, core: string, arm: string, size = 1): void {
  const X = Math.round(x);
  const Y = Math.round(y);
  ctx.fillStyle = arm;
  for (let i = 1; i <= size; i += 1) {
    ctx.fillRect(X - i, Y, 1, 1);
    ctx.fillRect(X + i, Y, 1, 1);
    ctx.fillRect(X, Y - i, 1, 1);
    ctx.fillRect(X, Y + i, 1, 1);
  }
  ctx.fillStyle = core;
  ctx.fillRect(X, Y, 1, 1);
}

// ---------------------------------------------------------------------------
// O que uma cena precisa fazer
// ---------------------------------------------------------------------------

// Algo que se toca (o peixe que boia, o sapo coroado): o palco põe um botão de
// verdade em cima dele (teclado e leitor de tela) e chama o banco.
export interface LiveTarget {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LiveScene {
  resize(w: number, h: number): void;
  step(dt: number, now: number): void;
  draw(ctx: Ctx, now: number): void;
  targets(): LiveTarget[];
  tap(x: number, y: number, now: number): void;
  // o toque num alvo: começa a animação (a rede desce, o sapo fecha os olhos)
  begin(id: string, now: number): void;
  // o banco respondeu: deu certo (a ficha sobe) ou não (a rede volta)
  finish(id: string, ok: boolean, now: number): void;
}
