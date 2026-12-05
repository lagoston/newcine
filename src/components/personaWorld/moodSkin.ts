import type React from 'react';
import { MOOD_BY_LETTER } from '../../lib/moods';
import { NIGHT, PAPER, VELVET } from '../../lib/oracleTheme';
import { GOLD, STAGE_BG } from './draw';

// A pele da gaveta "Sua Persona" (05/12/2026).
//
// Pedido do Bruno: "da mesma maneira que a borboleta altera seu formato de
// acordo com a primeira das nove prateleiras favoritas, ela também ditar o
// design do modal por completo, coisa absurda assim, que de fato seja serena
// também, nada insano. O feijão com arroz, bem feito, mas com aquele
// temperinho de vó."
//
// A prateleira mais forte do trio (a mesma letra que dá a forma da asa) dá à
// gaveta inteira três coisas, e só três, para continuar serena:
//   • a COR: uma só, a da prateleira. O fio da casca, a barra do título, a
//     barra do nível, os enfeites dos títulos e a luz de fundo saem dela
//     (skinVars; a casca, que fica fora do conteúdo, em styles/personaSkin.css);
//   • o SINAL: um desenho de 7 × 7 pixels (a espiral, a lua, a onda, a rosa
//     dos ventos, a gota, o raio, o coração, a casa, o riso), ao lado do nome
//     da gaveta e dos títulos das seções (SIGILS);
//   • o CÉU da mariposa: o que fica atrás dela no palco (paintHabitat): a
//     galáxia em espiral, a lua com neblina, a aurora, as montanhas, a chuva,
//     as linhas de velocidade, os corações, as colinas com bandeirinhas, o
//     confete. Tudo na cor da prateleira, bem apagado.
// Sem Persona (o ovo, a lagarta) a pele é a neutra: o violeta de sempre, o
// losango e um céu de poucas estrelas.

const NEUTRAL = '#A78BFA';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mixHex = (a: string, b: string, t: number): string => {
  const x = rgb(a);
  const y = rgb(b);
  return `#${[0, 1, 2]
    .map((i) => {
      const v = Math.max(0, Math.min(255, Math.round(x[i] + (y[i] - x[i]) * t)));
      return (v < 16 ? '0' : '') + v.toString(16);
    })
    .join('')}`;
};
const rgba = (hex: string, alpha: number): string => `rgba(${rgb(hex).join(',')},${alpha})`;

// Os céus que têm chão: quanto da cor da prateleira vai no morro da frente
// (paintHabitat usa o mesmo número; a prateleira dos quadros continua o chão).
const GROUND: Record<string, number> = { A: 0.36, F: 0.18 };

export const skinAccent = (letter: string | null | undefined): string => (letter && MOOD_BY_LETTER[letter]?.color) || NEUTRAL;

// As cores da pele, para o conteúdo da gaveta (variáveis de CSS no elemento de fora).
export function skinVars(letter: string | null | undefined): React.CSSProperties {
  const accent = skinAccent(letter);
  return {
    '--pw-a': accent,
    '--pw-a-soft': rgba(accent, 0.16),
    '--pw-a-line': rgba(accent, 0.42),
    '--pw-stage': mixHex(STAGE_BG, accent, 0.07),
    '--pw-card': mixHex(VELVET, accent, 0.1),
    '--pw-wood': mixHex(VELVET, accent, 0.34),
    '--pw-wood-dark': mixHex(NIGHT, accent, 0.16),
    // o chão do céu continua por trás dos quadros (as montanhas, as colinas)
    '--pw-ground': letter && GROUND[letter] ? mixHex(STAGE_BG, accent, GROUND[letter]) : 'transparent',
  } as React.CSSProperties;
}

// ---------------------------------------------------------------------------
// O sinal de cada prateleira (7 × 7)
// ---------------------------------------------------------------------------
export const SIGILS: Record<string, string[]> = {
  // a espiral
  M: ['#######', '#.....#', '#.###.#', '#.#.#.#', '#.#...#', '#.#####', '#......'],
  // a lua minguante
  X: ['..###..', '.##....', '##.....', '##.....', '##.....', '.##...#', '..####.'],
  // a onda
  P: ['.......', '.##...#', '#..#.#.', '....#..', '.##...#', '#..#.#.', '....#..'],
  // a rosa dos ventos
  A: ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'],
  // a gota
  C: ['...#...', '..###..', '..###..', '.#####.', '.#####.', '.#####.', '..###..'],
  // o raio
  Z: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'],
  // o coração
  R: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  // a casa
  F: ['...#...', '..###..', '.#####.', '#######', '.#####.', '.##.##.', '.##.##.'],
  // o riso
  L: ['.......', '.#...#.', '.#...#.', '.......', '#.....#', '.#...#.', '..###..'],
  // sem Persona: o losango
  '': ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
};
export const sigilOf = (letter: string | null | undefined): string[] => SIGILS[letter && SIGILS[letter] ? letter : ''];

// ---------------------------------------------------------------------------
// O céu da mariposa
// ---------------------------------------------------------------------------
type Ctx = CanvasRenderingContext2D;

// sorteio que não muda de um quadro para o outro (0 a 1)
const rnd = (n: number, salt: number): number => {
  const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const dot = (ctx: Ctx, x: number, y: number, color: string, alpha: number, w = 1, h = 1) => {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};
const stars = (ctx: Ctx, w: number, h: number, count: number, salt: number, tick: number) => {
  for (let i = 0; i < count; i += 1) {
    // uma ou outra pisca devagar
    const blink = i % 5 === 0 && ((tick >> 3) + i) % 6 === 0 ? 0.25 : 0;
    dot(ctx, rnd(i, salt) * w, rnd(i, salt + 1) * h, PAPER, 0.16 + rnd(i, salt + 2) * 0.22 + blink);
  }
};
// meia-lua de morro: uma elipse cortada no pé do palco
const hill = (ctx: Ctx, cx: number, base: number, rx: number, ry: number, color: string, alpha: number) => {
  for (let dy = 0; dy <= ry; dy += 1) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((ry - dy) * (ry - dy)) / (ry * ry))));
    dot(ctx, cx - half, base - ry + dy, color, alpha, half * 2, 1);
  }
};
const HEART = ['.#.#.', '#####', '#####', '.###.', '..#..'];
const HEART_SMALL = ['#.#', '###', '.#.'];
const stamp = (ctx: Ctx, x: number, y: number, rows: string[], color: string, alpha: number) => {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) if (row[rx] === '#') dot(ctx, x + rx, y + ry, color, alpha);
  });
};

// Desenha o céu da prateleira `letter` num palco de w × h pixels. `cx`, `cy` é
// o meio da mariposa. `tick` anda 8 vezes por segundo (parado: sempre 0).
export function paintHabitat(ctx: Ctx, letter: string | null, w: number, h: number, cx: number, cy: number, tick: number): void {
  const a = skinAccent(letter);
  ctx.save();
  switch (letter) {
    case 'M': {
      // a galáxia em espiral, girando muito devagar em volta da mariposa
      stars(ctx, w, h, 10, 3, tick);
      const turn = tick * 0.004;
      for (let arm = 0; arm < 3; arm += 1) {
        for (let i = 0; i < 46; i += 1) {
          const angle = i * 0.13 + (arm * Math.PI * 2) / 3 + turn;
          const r = 16 + i * 0.86;
          const big = i % 5 === 2;
          dot(ctx, cx + Math.cos(angle) * r * 1.08, cy + 4 + Math.sin(angle) * r * 0.7, a, 0.46 - i * 0.006, big ? 2 : 1, big ? 2 : 1);
        }
      }
      break;
    }
    case 'X': {
      // a lua minguante e a neblina rasteira
      stars(ctx, w, h * 0.6, 10, 7, tick);
      const mx = w - 20;
      const my = 15;
      for (let dy = -8; dy <= 8; dy += 1) {
        for (let dx = -8; dx <= 8; dx += 1) {
          if (dx * dx + dy * dy <= 64 && (dx + 4) * (dx + 4) + (dy + 2) * (dy + 2) > 52) dot(ctx, mx + dx, my + dy, a, 0.5);
        }
      }
      [h - 30, h - 20, h - 9].forEach((base, band) => {
        for (let x = 0; x < w; x += 1) {
          const top = base + Math.sin(x * 0.07 + band * 2.1 + tick * 0.012 * (band % 2 ? -1 : 1)) * 3;
          const thick = 4 + Math.sin(x * 0.045 + band) * 2;
          for (let k = 0; k < thick; k += 1) {
            if ((x + Math.round(top) + k) % 2 === 0) dot(ctx, x, top + k, a, 0.1 + band * 0.045);
          }
        }
      });
      break;
    }
    case 'P': {
      // a aurora: três fitas que ondulam
      stars(ctx, w, h, 8, 11, tick);
      [16, 38, 62].forEach((base, band) => {
        for (let x = 0; x < w; x += 1) {
          const y = base + Math.sin(x * 0.11 + band * 1.7 + tick * 0.03) * 5 + Math.sin(x * 0.045 - tick * 0.012) * 3;
          for (let k = 0; k < 7; k += 1) {
            if ((x + k) % 2 === 0) dot(ctx, x, y + k, a, 0.2 - k * 0.026);
          }
        }
      });
      break;
    }
    case 'A': {
      // as montanhas ao longe, com o sol atrás
      stars(ctx, w, h * 0.5, 12, 13, tick);
      const sx = Math.round(w * 0.8);
      const sy = h - 44;
      for (let dy = -7; dy <= 7; dy += 1) {
        const half = Math.round(Math.sqrt(49 - dy * dy));
        dot(ctx, sx - half, sy + dy, a, 0.3, half * 2, 1);
      }
      const ridge = (x: number, salt: number, size: number) => {
        const period = 34 + salt * 9;
        const t = ((x + salt * 17) % period) / period;
        return (1 - Math.abs(t * 2 - 1)) * size + Math.sin(x * 0.21 + salt) * 2;
      };
      for (let x = 0; x < w; x += 1) {
        const far = Math.round(h - 20 - ridge(x, 1, 22));
        dot(ctx, x, far, mixHex(STAGE_BG, a, 0.24), 1, 1, h - far);
        const near = Math.round(h - 8 - ridge(x, 2, 15));
        dot(ctx, x, near, mixHex(STAGE_BG, a, GROUND.A), 1, 1, h - near);
        // a neve do pico de trás
        if (ridge(x, 1, 22) > 19) dot(ctx, x, far, PAPER, 0.3);
      }
      break;
    }
    case 'C': {
      // a chuva fina e a nuvem em cima
      for (let y = 0; y < 9; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if ((x + y) % 2 === 0 && Math.sin(x * 0.16) * 3 + 6 > y) dot(ctx, x, y, a, 0.16 - y * 0.012);
        }
      }
      for (let i = 0; i < 30; i += 1) {
        const speed = 1.1 + rnd(i, 5) * 0.9;
        const y = (rnd(i, 6) * h + tick * speed) % (h + 6);
        const x = rnd(i, 7) * w - y * 0.12;
        dot(ctx, x, y, a, 0.3, 1, 2);
        dot(ctx, x, y + 2, a, 0.14, 1, 2);
      }
      break;
    }
    case 'Z': {
      // as linhas de velocidade, saindo de trás da mariposa
      for (let i = 0; i < 44; i += 1) {
        const angle = (i / 44) * Math.PI * 2 + rnd(i, 9) * 0.1;
        const reach = Math.max(w, h) * 0.8;
        const start = 30 + ((rnd(i, 10) * 44 + tick * 1.4) % 50);
        const length = 5 + rnd(i, 11) * 10;
        for (let r = start; r < Math.min(reach, start + length); r += 1) {
          dot(ctx, cx + Math.cos(angle) * r * 1.2, cy + Math.sin(angle) * r, a, 0.12 + ((r - start) / length) * 0.3);
        }
      }
      break;
    }
    case 'R': {
      // os corações subindo devagar
      for (let i = 0; i < 14; i += 1) {
        const small = i % 3 !== 0;
        const y = ((((rnd(i, 14) * h - tick * (0.1 + rnd(i, 15) * 0.12)) % (h + 8)) + h + 8) % (h + 8)) - 6;
        const x = rnd(i, 16) * (w - 6) + Math.sin(tick * 0.04 + i) * 1.5;
        stamp(ctx, Math.round(x), Math.round(y), small ? HEART_SMALL : HEART, a, small ? 0.26 : 0.42);
      }
      break;
    }
    case 'F': {
      // as colinas e as bandeirinhas
      stars(ctx, w, h * 0.45, 7, 19, tick);
      hill(ctx, Math.round(w * 0.5), h, Math.round(w * 0.3), 26, mixHex(STAGE_BG, a, 0.1), 1);
      hill(ctx, Math.round(w * 0.14), h, Math.round(w * 0.38), 19, mixHex(STAGE_BG, a, GROUND.F), 1);
      hill(ctx, Math.round(w * 0.86), h, Math.round(w * 0.4), 15, mixHex(STAGE_BG, a, GROUND.F), 1);
      // a casinha no alto do morro, com a janela acesa
      stamp(ctx, Math.round(w * 0.14) - 3, h - 19 - 6, ['...#...', '..###..', '.#####.', '#######', '.#####.', '.#####.', '.#####.'], mixHex(STAGE_BG, a, 0.34), 1);
      dot(ctx, Math.round(w * 0.14) - 1, h - 19 - 2, a, 0.75, 2, 2);
      for (let x = 3; x < w - 3; x += 1) {
        const t = (x - 3) / (w - 6);
        const y = Math.round(4 + Math.sin(t * Math.PI) * 9);
        dot(ctx, x, y, PAPER, 0.22);
        if ((x - 3) % 9 === 4) {
          const flag = ((x - 3) / 9) % 2 < 1 ? a : PAPER;
          dot(ctx, x - 2, y + 1, flag, 0.42, 5, 1);
          dot(ctx, x - 1, y + 2, flag, 0.42, 3, 1);
          dot(ctx, x, y + 3, flag, 0.42);
        }
      }
      break;
    }
    case 'L': {
      // o confete caindo
      const tones = [a, PAPER, GOLD];
      for (let i = 0; i < 46; i += 1) {
        const y = ((rnd(i, 22) * h + tick * (0.14 + rnd(i, 23) * 0.2)) % (h + 4)) - 2;
        const x = rnd(i, 24) * w + Math.sin(tick * 0.06 + i * 1.3) * 2;
        const wide = i % 3 === 0;
        dot(ctx, x, y, tones[i % 3], i % 3 === 0 ? 0.5 : 0.3, wide ? 2 : 1, wide ? 1 : i % 4 === 1 ? 2 : 1);
      }
      break;
    }
    default:
      stars(ctx, w, h, 14, 29, tick);
  }
  ctx.restore();
}
