// O lápis de pixel da Pipoqueira (11/12/2026).
//
// A primeira versão do modal tinha os personagens em traço liso (vetor), no
// meio de peixes e móveis de pixel. O Bruno viu e pediu (10/12/2026, 21h09):
// "Me arrependi de não usar visualmente o mesmo estilo habbo dos peixes. Mas
// pode manter o conceito, apenas quero a textura da arte coerente com o todo".
//
// Então tudo o que é desenho agora nasce aqui, ponto a ponto, numa grade
// pequena que a tela amplia sem suavizar: o mesmo grão dos peixes
// (liveBanners/fish.ts) e do estúdio. O conceito ficou (a Cobra de bigode e
// chapéu-coco, o olho de fatia de torta, o braço de mangueira, a luva
// branca); mudou a textura. Cada peça é desenhada com o contorno de nanquim
// de um ponto em volta, como os peixes.

export const INK = '#1b1420';

export class Grid {
  w: number;
  h: number;
  cells: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Array<string | null>(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    this.cells[py * this.w + px] = c;
  }
  get(x: number, y: number): string | null {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.cells[y * this.w + x];
  }
  // vários pontos soltos: [x, y] em sequência
  dots(c: string, ...pts: number[]) {
    for (let i = 0; i + 1 < pts.length; i += 2) this.set(pts[i], pts[i + 1], c);
  }
  rect(x: number, y: number, w: number, h: number, c: string | null) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, c);
  }
  // retângulo com o contorno de nanquim (round = sem os quatro cantos)
  box(x: number, y: number, w: number, h: number, c: string, round = true) {
    this.rect(x - 1, y - 1, w + 2, h + 2, INK);
    if (round) {
      this.set(x - 1, y - 1, null);
      this.set(x + w, y - 1, null);
      this.set(x - 1, y + h, null);
      this.set(x + w, y + h, null);
    }
    this.rect(x, y, w, h, c);
  }
  // elipse cheia (half: 't' = só a metade de cima, 'b' = só a de baixo)
  disc(cx: number, cy: number, rx: number, ry: number, c: string | null, half?: 't' | 'b') {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      if ((half === 't' && y > cy) || (half === 'b' && y < cy)) continue;
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
  }
  // elipse com o contorno de nanquim
  ball(cx: number, cy: number, rx: number, ry: number, c: string, half?: 't' | 'b') {
    this.disc(cx, cy, rx + 1, ry + 1, INK, half);
    this.disc(cx, cy, rx, ry, c, half);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i += 1) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      if (t <= 1) this.set(x, y, c);
      else this.rect(Math.round(x - (t - 1) / 2), Math.round(y - (t - 1) / 2), t, t, c);
    }
  }
  // curva de três pontos (o braço de mangueira), com t pontos de espessura
  hose(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: string, t = 2) {
    let px = x0;
    let py = y0;
    for (let i = 1; i <= 12; i += 1) {
      const u = i / 12;
      const x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * x1 + u * u * x2;
      const y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * y1 + u * u * y2;
      this.line(px, py, x, y, c, t);
      px = x;
      py = y;
    }
  }
  // um desenho escrito linha a linha (cada letra é uma cor da paleta; '.' é vazio)
  rows(x: number, y: number, rows: string[], pal: Record<string, string>) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i += 1) {
        const c = pal[row[i]];
        if (c) this.set(x + i, y + j, c);
      }
    });
  }
  // o contorno de nanquim em volta de tudo o que já está desenhado
  outline(c = INK) {
    const src = this.cells.slice();
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? null : src[y * this.w + x]);
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.cells[y * this.w + x] = c;
      }
    }
  }
  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    if (ctx) {
      this.cells.forEach((col, i) => {
        if (!col) return;
        ctx.fillStyle = col;
        ctx.fillRect(i % this.w, Math.floor(i / this.w), 1, 1);
      });
    }
    return c;
  }
}

export interface Sprite {
  url: string;
  w: number;
  h: number;
}
const cache = new Map<string, Sprite | null>();
// O desenho pronto (guardado pela chave): a imagem e o tamanho em pontos.
export function sprite(key: string, make: () => HTMLCanvasElement | Grid | null): Sprite | null {
  if (cache.has(key)) return cache.get(key) ?? null;
  let out: Sprite | null = null;
  try {
    const made = make();
    const canvas = made instanceof Grid ? made.toCanvas() : made;
    if (canvas) out = { url: canvas.toDataURL(), w: canvas.width, h: canvas.height };
  } catch {
    out = null;
  }
  cache.set(key, out);
  return out;
}
