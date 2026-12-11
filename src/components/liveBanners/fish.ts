// Os dois peixes do Aquário ponto a ponto (03/12/2026), sem canvas: a grade
// de cores com o contorno já montado. O aquário (aquarium.ts) carimba a grade
// num canvas; a moldura de vidro (kitFrames/LiveKitFrame.tsx) desenha o mesmo
// peixe-palhaço em SVG, para os dois serem o mesmo bicho.
//
// Peixes de verdade, sem personagem: o peixe-palhaço (Amphiprion ocellaris),
// laranja com três faixas brancas de borda preta e nadadeiras de beirada
// escura; e o cirurgião-azul (Paracanthurus hepatus), azul-royal com a
// "paleta" preta (a faixa do dorso e a que desce do olho, fechando uma mancha
// azul) e a cauda amarela.

export type Species = 'clown' | 'tang';

interface Shape {
  w: number;
  h: number;
  cx: number;
  cy: number;
  a: number;
  b: number;
  tail: number;
}

// 11/12/2026 (a Pipoqueira): o gigante, o adulto um terço maior
const SHAPES: Record<Species, { adult: Shape; young: Shape; giant: Shape }> = {
  clown: {
    adult: { w: 14, h: 7, cx: 8.3, cy: 3, a: 5.6, b: 2.75, tail: 3 },
    young: { w: 10, h: 5, cx: 5.9, cy: 2, a: 4.2, b: 1.95, tail: 2 },
    giant: { w: 19, h: 9, cx: 11.2, cy: 4, a: 7.6, b: 3.7, tail: 4 },
  },
  tang: {
    adult: { w: 18, h: 9, cx: 10, cy: 4, a: 7, b: 3.9, tail: 3 },
    young: { w: 12, h: 7, cx: 6.9, cy: 3, a: 4.9, b: 2.9, tail: 2 },
    giant: { w: 24, h: 12, cx: 13.5, cy: 5, a: 9.5, b: 5.2, tail: 4 },
  },
};

export const OUTLINE: Record<Species, string> = { clown: '#24140c', tang: '#0b1030' };

function inside(s: Shape, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return false;
  if (x < s.tail) {
    // a cauda: um leque que afina até o pedúnculo
    const spread = s.tail - x;
    return Math.abs(y - s.cy) <= Math.min(s.cy, spread + (s.h > 6 ? 0.5 : 0));
  }
  const dx = (x - s.cx) / s.a;
  const dy = (y - s.cy) / s.b;
  return dx * dx + dy * dy <= 1;
}

function clownColor(s: Shape, x: number, y: number): string | null {
  if (!inside(s, x, y)) return null;
  const top = !inside(s, x, y - 1);
  const bottom = !inside(s, x, y + 1);
  if (x === 0) return '#3a1f10';
  const L = s.w - s.tail;
  const u = (x - s.tail) / L;
  const band = (c: number) => Math.abs(u - c) < 0.5 / L + 0.001;
  const near = (c: number, side: number) => Math.abs(u - (c + side / L)) < 0.5 / L + 0.001;
  if (x === s.w - 2 && y === s.cy - 1) return '#0b0b0b';
  const big = s.w > 10;
  const tailBand = big ? 0.09 : 0.12;
  const midBand = big ? 0.46 : 0.42;
  const headBand = big ? 0.73 : 0.72;
  if (band(tailBand) || band(midBand) || band(headBand) || (big && near(midBand, 1) && y === s.cy)) return bottom ? '#e3d9cb' : '#fbf5ea';
  if (big && (near(midBand, -1) || near(headBand, -1))) return '#2a160c';
  if (top && x >= s.tail + 2 && x <= s.w - 4 && y === 0) return '#3a1f10';
  if (top) return '#ff9a45';
  if (bottom) return '#cc5a15';
  return '#f2741f';
}

function tangColor(s: Shape, x: number, y: number): string | null {
  if (!inside(s, x, y)) return null;
  const top = !inside(s, x, y - 1);
  const bottom = !inside(s, x, y + 1);
  if (x < s.tail) return x === 0 ? '#e0a414' : '#ffd23a';
  const eyeX = s.w - 3;
  if (x === eyeX && y === s.cy - 1) return '#0b0b0b';
  const big = s.w > 12;
  const dorsal = s.cy - (big ? 2 : 1);
  const lower = s.cy + 1;
  const x0 = s.tail + (big ? 2 : 1);
  const x1 = eyeX - 1;
  if (y === dorsal && x >= x0 && x <= x1) return '#0f1530';
  if (y === lower && x >= x0 + 1 && x <= x1 - 1) return '#0f1530';
  if (big && y > dorsal && y < lower && (x === x0 || x === x1)) return '#0f1530';
  if (big && y === lower && (x === x0 - 1 || x === s.tail + 1)) return '#0f1530';
  if (big && x === eyeX - 2 && y === s.cy + 2) return '#ffd23a';
  if (top) return '#5f8eff';
  if (bottom) return '#1e43b4';
  return '#2f63e8';
}

export interface FishGrid {
  w: number;
  h: number;
  cells: (string | null)[];
}

// A grade do peixe virado para a direita, com 1 ponto de margem e o contorno
// escuro em volta (todo ponto vazio encostado no peixe). frame 1 = a cauda
// batida (um ponto para baixo).
export function fishGrid(sp: Species, young: boolean, frame = 0, giant = false): FishGrid {
  const s = SHAPES[sp][giant ? 'giant' : young ? 'young' : 'adult'];
  const paint = sp === 'clown' ? clownColor : tangColor;
  const at = (x: number, y: number) => (x < s.tail && frame === 1 ? paint(s, x, y - 1) ?? paint(s, x, y) : paint(s, x, y));
  const w = s.w + 2;
  const h = s.h + 2;
  const cells: (string | null)[] = [];
  for (let y = -1; y <= s.h; y += 1) {
    for (let x = -1; x <= s.w; x += 1) {
      const col = at(x, y);
      if (col) cells.push(col);
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) cells.push(OUTLINE[sp]);
      else cells.push(null);
    }
  }
  return { w, h, cells };
}
