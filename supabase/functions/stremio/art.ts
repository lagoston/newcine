// Os efeitos do Poster Jackpot "assados" numa imagem parada, para o Stremio
// (10/12/2026; claude/stremio.md). O Stremio mostra só uma imagem, sem CSS:
// aqui a mesma receita de src/styles/posterJackpot.css (.pj-negative,
// .pj-ultra, .pj-holo, .pj-gold) é refeita ponto a ponto, com as fórmulas de
// filtro e de mistura da especificação do CSS. O brilho que anda no site vira
// um brilho parado, na posição em que ele aparece mais bonito.
//
// Sem dependências: recebe e devolve os pontos RGBA (0–255). Quem abre e grava
// o JPEG é a função (index.ts).

export type ArtEffect = 'holo' | 'negative' | 'ultra_red' | 'gold';
export const ART_EFFECTS: ArtEffect[] = ['holo', 'negative', 'ultra_red', 'gold'];

type RGB = [number, number, number];
type Stop = { at: number; c: RGB; a: number };

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// função de erro complementar (Abramowitz–Stegun 7.1.26), para a sombra desfocada
function erfc(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x >= 0 ? y : 2 - y;
}

// ---------------------------------------------------------------------------
// Filtros (Filter Effects, as matrizes da especificação)
// ---------------------------------------------------------------------------

const invert = (c: RGB): RGB => [1 - c[0], 1 - c[1], 1 - c[2]];
const contrast = (c: RGB, k: number): RGB => [clamp((c[0] - 0.5) * k + 0.5), clamp((c[1] - 0.5) * k + 0.5), clamp((c[2] - 0.5) * k + 0.5)];
const brightness = (c: RGB, k: number): RGB => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)];
function saturate(c: RGB, s: number): RGB {
  const [r, g, b] = c;
  return [
    clamp((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
    clamp((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
    clamp((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b),
  ];
}
function sepia(c: RGB, amount: number): RGB {
  const a = 1 - amount;
  const [r, g, b] = c;
  return [
    clamp((0.393 + 0.607 * a) * r + (0.769 - 0.769 * a) * g + (0.189 - 0.189 * a) * b),
    clamp((0.349 - 0.349 * a) * r + (0.686 + 0.314 * a) * g + (0.168 - 0.168 * a) * b),
    clamp((0.272 - 0.272 * a) * r + (0.534 - 0.534 * a) * g + (0.131 + 0.869 * a) * b),
  ];
}

// ---------------------------------------------------------------------------
// Misturas (Compositing and Blending)
// ---------------------------------------------------------------------------

type Blend = (cb: number, cs: number) => number;
const multiply: Blend = (cb, cs) => cb * cs;
const screen: Blend = (cb, cs) => cb + cs - cb * cs;
const overlay: Blend = (cb, cs) => (cb <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs));
const colorDodge: Blend = (cb, cs) => (cb === 0 ? 0 : cs >= 1 ? 1 : Math.min(1, cb / (1 - cs)));
const softLight: Blend = (cb, cs) => {
  if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
  const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
  return cb + (2 * cs - 1) * (d - cb);
};

// a camada (cor + transparência) misturada por cima do fundo
function mix(cb: RGB, cs: RGB, alpha: number, blend: Blend): RGB {
  if (alpha <= 0) return cb;
  return [
    cb[0] * (1 - alpha) + blend(cb[0], cs[0]) * alpha,
    cb[1] * (1 - alpha) + blend(cb[1], cs[1]) * alpha,
    cb[2] * (1 - alpha) + blend(cb[2], cs[2]) * alpha,
  ];
}

// ---------------------------------------------------------------------------
// Gradientes (linear-gradient / repeating-linear-gradient / radial-gradient)
// ---------------------------------------------------------------------------

const rgba = (r: number, g: number, b: number, a: number, at: number): Stop => ({ at, c: [r / 255, g / 255, b / 255], a });

function sampleStops(stops: Stop[], t: number): { c: RGB; a: number } {
  if (t <= stops[0].at) return stops[0];
  const last = stops[stops.length - 1];
  if (t >= last.at) return last;
  for (let i = 1; i < stops.length; i++) {
    const s1 = stops[i];
    if (t <= s1.at) {
      const s0 = stops[i - 1];
      const k = s1.at === s0.at ? 1 : (t - s0.at) / (s1.at - s0.at);
      // interpolação com a cor pré-multiplicada (como o navegador)
      const a = s0.a + (s1.a - s0.a) * k;
      if (a <= 0) return { c: s1.c, a: 0 };
      const c: RGB = [0, 1, 2].map((j) => (s0.c[j] * s0.a + (s1.c[j] * s1.a - s0.c[j] * s0.a) * k) / a) as RGB;
      return { c, a };
    }
  }
  return last;
}

// Uma camada de linear-gradient com background-size e background-position em
// porcentagem, como no CSS. Devolve a posição (0–1) de um ponto no gradiente.
function linearLayer(w: number, h: number, angleDeg: number, sizeX: number, sizeY: number, posX: number, posY: number) {
  const tw = w * sizeX;
  const th = h * sizeY;
  const offX = (w - tw) * posX;
  const offY = (h - th) * posY;
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const len = Math.abs(tw * dx) + Math.abs(th * dy);
  return (x: number, y: number) => {
    // o fundo se repete (background-repeat padrão)
    let u = (x - offX) % tw;
    let v = (y - offY) % th;
    if (u < 0) u += tw;
    if (v < 0) v += th;
    return ((u - tw / 2) * dx + (v - th / 2) * dy) / len + 0.5;
  };
}

// ---------------------------------------------------------------------------
// As receitas (mesmas camadas e números de posterJackpot.css)
// ---------------------------------------------------------------------------

const HOLO_FOIL: Stop[] = [
  rgba(255, 64, 160, 0.55, 0),
  rgba(255, 220, 60, 0.5, 0.04),
  rgba(60, 255, 170, 0.5, 0.08),
  rgba(60, 180, 255, 0.55, 0.12),
  rgba(170, 80, 255, 0.5, 0.16),
  rgba(255, 64, 160, 0.55, 0.2),
];
const HOLO_LAYER: Stop[] = [
  rgba(0, 0, 0, 0, 0.15),
  rgba(255, 0, 153, 0.55, 0.3),
  rgba(255, 230, 0, 0.5, 0.4),
  rgba(0, 255, 170, 0.5, 0.5),
  rgba(0, 170, 255, 0.55, 0.6),
  rgba(170, 0, 255, 0.5, 0.7),
  rgba(0, 0, 0, 0, 0.85),
];
const HOLO_SHEEN: Stop[] = [rgba(255, 255, 255, 0, 0.4), rgba(255, 255, 255, 0.55, 0.5), rgba(255, 255, 255, 0, 0.6)];
const GOLD_WASH: Stop[] = [
  rgba(0x8c, 0x5a, 0x12, 1, 0),
  rgba(0xff, 0xe7, 0xa1, 1, 0.3),
  rgba(0xe8, 0xb5, 0x4a, 1, 0.52),
  rgba(0xff, 0xf3, 0xc4, 1, 0.7),
  rgba(0x6e, 0x43, 0x0b, 1, 1),
];
const GOLD_SHEEN: Stop[] = [
  rgba(255, 214, 120, 0, 0.38),
  rgba(255, 214, 120, 0.25, 0.44),
  rgba(255, 244, 205, 0.95, 0.49),
  rgba(255, 255, 255, 1, 0.5),
  rgba(255, 244, 205, 0.95, 0.51),
  rgba(255, 214, 120, 0.25, 0.56),
  rgba(255, 214, 120, 0, 0.62),
];
const ULTRA_TINT: RGB = [0xff / 255, 0x1e / 255, 0x2d / 255];
const ULTRA_LIFT: Stop[] = [rgba(255, 110, 80, 0.32, 0), rgba(70, 0, 10, 0.25, 0.7)];

// Aplica o efeito nos pontos RGBA (no lugar). `w` e `h` em pontos.
export function bakeEffect(data: Uint8Array | Uint8ClampedArray, w: number, h: number, effect: ArtEffect): void {
  // a escala do friso dourado e do fio escovado: no site o pôster tem ~150 px
  const scale = w / 150;

  // a lâmina (repeating-linear-gradient): o desenho se repete a cada 20% do comprimento
  const foil = effect === 'holo' ? linearLayer(w, h, 120, 2, 2, 0, 0) : null;
  const holoLayer = effect === 'holo' ? linearLayer(w, h, 115, 2.6, 2.6, 0.3, 0.3) : null;
  // o brilho parado atravessando o terço de cima (no site ele corre)
  const holoSheen = effect === 'holo' ? linearLayer(w, h, 115, 3.2, 3.2, 0.62, 0.62) : null;
  const goldWash = effect === 'gold' ? linearLayer(w, h, 140, 1, 1, 0, 0) : null;
  const goldSheen = effect === 'gold' ? linearLayer(w, h, 105, 3, 1, 0.72, 0) : null;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let c: RGB = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];

      if (effect === 'negative') {
        // .pj-negative > img { filter: invert(1) contrast(1.08) saturate(1.1) }
        c = saturate(contrast(invert(c), 1.08), 1.1);
      } else if (effect === 'ultra_red') {
        // grayscale(1) contrast(1.45) brightness(1.1); tinta multiply; luz screen
        c = brightness(contrast(saturate(c, 0), 1.45), 1.1);
        c = mix(c, ULTRA_TINT, 1, multiply);
        const ex = (x + 0.5 - w * 0.5) / (w * 1.2);
        const ey = (y + 0.5 - h * 0.28) / (h * 0.9);
        const lift = sampleStops(ULTRA_LIFT, Math.sqrt(ex * ex + ey * ey));
        c = mix(c, lift.c, lift.a, screen);
      } else if (effect === 'holo') {
        c = contrast(saturate(c, 1.15), 1.05);
        const tf = foil!(x + 0.5, y + 0.5);
        const f = sampleStops(HOLO_FOIL, ((tf % 0.2) + 0.2) % 0.2);
        c = mix(c, f.c, f.a * 0.5, colorDodge);
        const l = sampleStops(HOLO_LAYER, holoLayer!(x + 0.5, y + 0.5));
        c = mix(c, l.c, l.a, overlay);
        const s = sampleStops(HOLO_SHEEN, holoSheen!(x + 0.5, y + 0.5));
        c = mix(c, s.c, s.a, softLight);
      } else if (effect === 'gold') {
        c = brightness(contrast(saturate(sepia(c, 0.18), 1.15), 1.06), 1.03);
        const wash = sampleStops(GOLD_WASH, goldWash!(x + 0.5, y + 0.5));
        c = mix(c, wash.c, wash.a * 0.42, softLight);
        // o fio escovado: uma linha clara de 1 px a cada 3 px (em px do site)
        if ((x / scale) % 3 < 1) c = mix(c, [1, 240 / 255, 200 / 255], 0.07, overlay);
        const sh = sampleStops(GOLD_SHEEN, goldSheen!(x + 0.5, y + 0.5));
        c = mix(c, sh.c, sh.a * 0.55, colorDodge);
        // o friso (as três sombras de dentro, de baixo para cima): o brilho
        // desfocado de 22 px (gaussiana de 11 px), 3 px de ouro velho e 1,5 px
        // de ouro claro
        const edge = Math.min(x + 0.5, y + 0.5, w - x - 0.5, h - y - 0.5) / scale;
        const glow = 0.38 * 0.5 * erfc(edge / (11 * Math.SQRT2));
        if (glow > 0.002) c = mix(c, [1, 196 / 255, 80 / 255], glow, (_cb, cs) => cs);
        if (edge < 1.5) c = mix(c, [1, 231 / 255, 161 / 255], 0.95, (_cb, cs) => cs);
        else if (edge < 3) c = mix(c, [140 / 255, 90 / 255, 18 / 255], 0.85, (_cb, cs) => cs);
      }

      data[i] = Math.round(clamp(c[0]) * 255);
      data[i + 1] = Math.round(clamp(c[1]) * 255);
      data[i + 2] = Math.round(clamp(c[2]) * 255);
    }
  }
}
