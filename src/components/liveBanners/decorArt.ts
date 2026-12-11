import { canvas, type Ctx } from './kit';

// Os enfeites do aquário, comprados com pipoca na banca da Cobra (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "Com pipocas deve ser possível comprar itens
// para enfeitar o aquário, como o pérola negra naufragado, entre outros."
//
// São objetos de aquário, não cenas de filme: um galeão de velas negras
// afundado, um tridente dourado, um escafandro de latão, colunas tombadas, uma
// concha gigante com a pérola e uma âncora. O filme de cada um aparece só como
// texto, no cartão (popcorn/species.ts). O mesmo desenho serve o banner, o
// aquário do modal e a vitrine.

interface Art {
  rows: string[];
  pal: Record<string, string>;
  out: string;
}

const ART: Record<string, Art> = {
  'decor-anchor': {
    out: '#161c22',
    pal: { a: '#5d6b78', l: '#93a2af', r: '#3a444e', m: '#4f8a44' },
    rows: ['...rrr...', '..r...r..', '...rrr...', '....l....', '..alala..', '....l....', '....a....', '....a....', 'l...a...l', 'a...a...a', 'am..a..ma', '.a..a..a.', '..aaaaa..'],
  },
  'decor-clam': {
    out: '#2a1430',
    pal: { p: '#c98ad8', P: '#e8baf2', m: '#3a1f44', W: '#ffffff', w: '#d5dcec', q: '#a56ab8', Q: '#c98ad8' },
    rows: ['.p.p.p.p.p.', 'pPpPpPpPpPp', 'pPPpPPpPPpp', '.mmmmmmmmm.', '.mmmWwmmmm.', '.mmmwwmmmm.', 'qQqQqQqQqQq', 'qqQqqQqqQqq', '.q.q.q.q.q.'],
  },
  // 11/12/2026: no banco a vaga se chama decor-trident (a âncora, a concha e o
  // baú já existiam no aquário; o baú de sempre continua lá, e este é o tridente)
  'decor-trident': {
    out: '#3a2608',
    pal: { g: '#e8b33c', G: '#fbe08a', d: '#b8862a' },
    rows: ['G..G..G', 'g..g..g', 'g..g..d', 'gg.g.dd', '.ggGdd.', '..gGd..', '...g...', '...G...', '...g...', '...g...', '...G...', '...g...', '...g...', '...d...', '...d...', '...d...'],
  },
  'decor-helmet': {
    out: '#2a1608',
    pal: { c: '#8a5a2a', C: '#c98a3c', g: '#e8c060', b: '#142434', B: '#7fc0e0' },
    rows: ['...ccccc...', '..cCCCCCc..', '.cCCgggCCc.', '.cCgbbbgCc.', 'cCCgbBbgCCc', 'cCCgbbbgCCc', '.cCCgggCCc.', '.cCCCCCCCc.', '..ccCCCcc..', '.ccCCCCCcc.', 'ccccccccccc'],
  },
  'decor-columns': {
    out: '#2a3238',
    pal: { s: '#9aa7b0', S: '#d5dde2', w: '#b4c0c8', m: '#4f8a44' },
    rows: [
      '.wwwww..........',
      '.wSSSw..........',
      '..sSs...........',
      '..sSs...........',
      '..sSs....w.w....',
      '..sSm....sSSs...',
      '..sSs....sSs....',
      '..sSs....sSs....',
      '..mSs....sSs....',
      '..sSs....sSm....',
      '..sSs....sSs....',
      '..sSs....sSs....',
      '.wwwww..wwwww...',
      '.wSSSw..wSSSw.ss',
      '..............Sw',
    ],
  },
  'decor-galleon': {
    out: '#0c0a10',
    pal: { k: '#3a2616', n: '#17151c', N: '#2f2a38', h: '#2e1c10', H: '#5b3b22', P: '#7d5532', o: '#08070b', f: '#b8862a', m: '#4f8a44' },
    rows: [
      '.............k................',
      '.............k.....k..........',
      '.........n...k.....k..........',
      '........nnn..k....nk..........',
      '.......nnNnn.k...nnNn.........',
      '......nnNNnnnk..nnNNnn........',
      '.......nnNn.nk...nNNnnn.......',
      '........nn..nk..nnNn.n........',
      '.........n...k...n.k..........',
      '.............k.....k.......f..',
      '..hh.........k.....k.....hhhh.',
      '..hHh........k.....k....hHPHh.',
      '..hHHhhhhhhhhhhhhhhhhhhhhHHHHh',
      '...hHPHHHHPHHHHHPHHHHPHHHHPHh.',
      '....hHHHHHHooHHHHHHHmHHHHHHh..',
      '.....hhHHHHooHHHmHHHHHHHHhh...',
      '.......hhhhhhhhhhhhhhhhhh.....',
    ],
  },
};

// Onde cada um pousa na areia do banner (fração da largura).
// 11/12/2026: o Zima Blue, o limpador de quem trouxe um amigo (Bruno: "um
// limpador automático do aquário inspirado em love death and robots"). Dois
// quadros de um robozinho azul de esteira, com uma lente e a escova na frente,
// que a cena (aquarium.ts) leva de um lado ao outro da areia. Desenho próprio.
const ZIMA_PAL = { z: '#4fb4e8', Z: '#a8def7', d: '#2a7fb5', w: '#ffffff', k: '#10202c', t: '#59616c', y: '#e9fbff', c: '#f3e7c9' };
ART['zima:0'] = {
  out: '#10202c',
  pal: ZIMA_PAL,
  rows: ['...y.......', '...d.......', 'ZZZZZZZZ...', 'zzzzzwwz...', 'zzzzzwkz..c', 'zdzzzzzzdcc', 'dddddddd.c.', '.t.t.t.t...'],
};
ART['zima:1'] = {
  out: '#10202c',
  pal: ZIMA_PAL,
  rows: ['...y.......', '...d.......', 'ZZZZZZZZ...', 'zzzzzwwz...', 'zzzzzkwz...', 'zdzzzzzzdc.', 'dddddddd.cc', 't.t.t.t....'],
};

export const DECOR_AT: Record<string, number> = {
  'decor-anchor': 0.05,
  'decor-galleon': 0.17,
  'decor-trident': 0.33,
  'decor-columns': 0.43,
  'decor-clam': 0.58,
  'decor-helmet': 0.64,
};

const cache = new Map<string, HTMLCanvasElement>();

// O desenho com o contorno escuro em volta (como o dos peixes).
export function decorSprite(id: string): HTMLCanvasElement | null {
  const art = ART[id];
  if (!art) return null;
  const hit = cache.get(id);
  if (hit) return hit;
  const w = Math.max(...art.rows.map((r) => r.length));
  const h = art.rows.length;
  const at = (x: number, y: number): string | null => {
    if (x < 0 || y < 0 || y >= h) return null;
    const ch = art.rows[y][x];
    return ch && ch !== '.' ? (art.pal[ch] ?? null) : null;
  };
  const c = canvas(w + 2, h + 2);
  const ctx = c.getContext('2d') as Ctx;
  for (let y = -1; y <= h; y += 1) {
    for (let x = -1; x <= w; x += 1) {
      const col = at(x, y) ?? (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? art.out : null);
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  }
  cache.set(id, c);
  return c;
}
