// O Aquário (kit da Cobra, 03/12/2026).
//
// Pedido do Bruno: "o banner um aquário com estética habbo, onde o usuário
// terá um ambiente 'vivo' por meio da aleatoriedade, peixes de 'pixel' [...]
// vão spawnar no aquário". Dois peixes de verdade (um peixe-palhaço e um
// cirurgião-azul), cada um com a vida que o banco sorteia (kit_aquarium_lives):
// vivo, ele nada; morto, boia de barriga para cima até alguém tocar nele; aí a
// rede desce, pesca, e a ficha sobe. Um peixe novo chega no saquinho, como se
// solta peixe em aquário de verdade.
//
// O que é sorteado pelo dono (a semente é o id dele): onde ficam a anêmona, as
// pedras, os corais, as algas e o baú. Cada aquário é único e o mesmo em
// qualquer aparelho. O que é sorteado na hora: por onde os peixes nadam, as
// bolhas, quando o baú abre.
//
// Detalhes de quem cuida de aquário:
//   • a luz acende às 8h e apaga às 22h (horário de Brasília); à noite fica a
//     luz azul de lua e os peixes nadam devagar, perto do fundo;
//   • o peixe-palhaço mora na anêmona e às vezes se esconde entre os tentáculos;
//   • o cirurgião-azul patrulha o aquário inteiro;
//   • filhote nasce menor e cresce em dois dias;
//   • no último dia de vida o peixe fica pálido e lento (só para quem repara);
//   • bater no vidro (tocar na água) espanta quem está perto.

import {
  build,
  chipSprite,
  clamp,
  canvas,
  disc,
  fade,
  flipX,
  flipY,
  fromRows,
  hashSeed,
  lerp,
  mix,
  plusOne,
  recolor,
  rgba,
  ring,
  rng,
  smooth,
  spHour,
  type ChipKind,
  type Ctx,
  type LiveScene,
  type LiveTarget,
} from './kit';
import type { Species } from './fish';
import { SWIM, anyFishGrid, type AnySpecies, type FishSize } from './fishMore';
import { DECOR_AT, decorSprite } from './decorArt';

export type { Species };
export interface FishState {
  // 11/12/2026 (a Pipoqueira): o aquário agora mostra os peixes de verdade da
  // pessoa, de qualquer espécie do lago e vários da mesma. `id` separa um do
  // outro (sem ele, vale a espécie, como no kit de antes); `prize` é a ficha
  // que sobe quando alguém recolhe o peixe morto (null = nenhuma: desde
  // 11/12/2026 o peixe morto do aquário não deixa ficha). `size` = o tamanho
  // que ele cresceu comendo (0 filhote, 1 adulto, 2 gigante).
  id?: string;
  prize?: ChipKind | null;
  size?: FishSize;
  species: AnySpecies;
  gen: number;
  status: 'alive' | 'dead' | 'away';
  age_h: number;
  frail: boolean;
  by?: string | null;
}

export interface AquariumScene extends LiveScene {
  setFish(fish: FishState[]): void;
  // os enfeites comprados com pipoca, a sujeira do vidro (0 limpo, 1, 2) e,
  // de quem trouxe um amigo, o Zima Blue limpando a areia (11/12/2026)
  setTank(tank: { decor: string[]; dirty: number; zima?: boolean }): void;
  // 11/12/2026: alguém deu comida: os flocos caem da superfície e os peixes vão comer
  dropFood(now: number): void;
}

// ---------------------------------------------------------------------------
// Os peixes (a grade ponto a ponto mora em fish.ts)
// ---------------------------------------------------------------------------

function gridCanvas(sp: AnySpecies, young: boolean, frame: number, size?: FishSize): HTMLCanvasElement {
  const g = anyFishGrid(sp, young, frame, size);
  const c = canvas(g.w, g.h);
  const ctx = c.getContext('2d') as Ctx;
  g.cells.forEach((col, i) => {
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1);
  });
  return c;
}

interface FishSprites {
  // [direção][quadro da cauda]
  swim: HTMLCanvasElement[][];
  pale: HTMLCanvasElement[][];
  dead: HTMLCanvasElement[];
}

function makeFish(sp: AnySpecies, young: boolean, size?: FishSize): FishSprites {
  const right = [0, 1].map((f) => gridCanvas(sp, young, f, size));
  const left = right.map(flipX);
  const paleR = right.map((c) => recolor(c, fade(0.32)));
  const paleL = paleR.map(flipX);
  const deadR = recolor(flipY(right[0]), fade(0.58));
  return { swim: [right, left], pale: [paleR, paleL], dead: [deadR, flipX(deadR)] };
}

let fishCache: Record<string, FishSprites> | null = null;
function fishSprites(sp: AnySpecies, young: boolean, size?: FishSize): FishSprites {
  fishCache ??= {};
  const key = `${sp}${young ? 'y' : 'a'}${size ?? ''}`;
  return (fishCache[key] ??= makeFish(sp, young, size));
}

// O saquinho em que o peixe novo chega (plástico, com água e um nó em cima).
const BAG_ROWS = ['....kk....', '...kWWk...', '..kWllWk..', '.kWlllllk.', 'kWbbbbbbWk', 'kbbbbbbbbk', 'kbbbbbbbbk', 'kbbbbbbbbk', '.kbbbbbbk.', '..kkkkkk..'];
const BAG_PAL = { k: 'rgba(232,246,255,0.85)', W: 'rgba(255,255,255,0.55)', l: 'rgba(255,255,255,0.18)', b: 'rgba(120,200,240,0.35)' };

// O baú (fechado: tampa + corpo; aberto: a tampa sobe e o ouro aparece).
const CHEST_BODY = ['kkkkkkkkk', 'kbbbybbbk', 'kbbbobbbk', 'kdddydddk', 'kkkkkkkkk'];
const CHEST_LID = ['.kkkkkkk.', 'kLLLyLLLk', 'kyyyyyyyk'];
const CHEST_PAL = { k: '#2a1608', b: '#8a5427', d: '#6b3d19', y: '#e8b33c', o: '#2a1608', L: '#a8693a' };

// ---------------------------------------------------------------------------

interface Fish {
  key: string;
  prize?: ChipKind | null;
  size?: FishSize;
  species: AnySpecies;
  gen: number;
  status: 'alive' | 'dead' | 'dying';
  young: boolean;
  frail: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 0 | 1;
  tx: number;
  ty: number;
  mode: 'home' | 'nestle' | 'roam' | 'flee' | 'eat';
  until: number;
  floatX: number;
  dyingAt: number;
  bagAt: number;
  net: null | { at: number; phase: 'down' | 'hold' | 'up' | 'back'; phaseAt: number; carry: boolean };
}

interface Bubble {
  x: number;
  y: number;
  big: boolean;
  vy: number;
  ph: number;
}

interface Pop {
  kind: ChipKind;
  x: number;
  y: number;
  at: number;
}

const DAY_WATER = ['#3b9fd1', '#2f8cc2', '#267ab3', '#1f69a3', '#195a92', '#134a7f'];
const NIGHT_TINT = '#0b1d3a';

export function createAquarium(opts: { seedKey: string; live: boolean; ownerKey: string | null }): AquariumScene {
  const seed = hashSeed(`aquario:${opts.seedKey}`);
  let W = 200;
  let H = 60;
  let sandTop: number[] = [];
  let bgDay: HTMLCanvasElement | null = null;
  let bgNight: HTMLCanvasElement | null = null;
  let glass: HTMLCanvasElement | null = null;
  const layout = {
    anemone: 0.7,
    chest: 0.9,
    stone: 0.24,
    weeds: [] as { fx: number; h: number; ph: number; dark: boolean }[],
    rocks: [] as { fx: number; rx: number; ry: number; tone: number }[],
    corals: [] as { fx: number; size: number; hue: number }[],
    brain: 0.52,
  };
  {
    const r = rng(seed);
    layout.anemone = 0.7 + r() * 0.1;
    layout.chest = 0.86 + r() * 0.08;
    layout.stone = 0.2 + r() * 0.12;
    layout.brain = 0.44 + r() * 0.1;
    const nWeeds = 4 + Math.floor(r() * 3);
    for (let i = 0; i < nWeeds; i += 1) layout.weeds.push({ fx: 0.03 + r() * 0.94, h: 0.35 + r() * 0.35, ph: r() * 6.28, dark: r() < 0.4 });
    const nRocks = 2 + Math.floor(r() * 2);
    for (let i = 0; i < nRocks; i += 1) layout.rocks.push({ fx: 0.36 + r() * 0.6, rx: 4 + r() * 5, ry: 3 + r() * 3, tone: r() });
    const nCorals = 1 + Math.floor(r() * 2);
    for (let i = 0; i < nCorals; i += 1) layout.corals.push({ fx: r() < 0.5 ? 0.38 + r() * 0.16 : 0.8 + r() * 0.06, size: 0.8 + r() * 0.5, hue: r() });
  }

  const fish = new Map<string, Fish>();
  let decor: string[] = [];
  let dirty = 0;
  let zima = false;
  // 11/12/2026 (Bruno: "O módulo de alimentar os peixes [...] nem animação
  // tem"): os flocos de comida, caindo devagar da superfície até a areia
  const flakes: { x: number; y: number; vy: number; ph: number; c: string; land: number }[] = [];
  const FLAKE = ['#e8b33c', '#c8763a', '#f2d27a', '#a85a2a'];
  const bubbles: Bubble[] = [];
  const ripples: { x: number; y: number; at: number }[] = [];
  const pops: Pop[] = [];
  let lastBubble = 0;
  let chestOpenAt = -1e9;
  let nextChest = 12000 + Math.random() * 14000;
  let lamp = 1;
  let lastLampCheck = -1e9;

  const surfaceY = 3;
  const sandH = () => clamp(Math.round(H * 0.16), 6, 11);
  const floorAt = (x: number) => sandTop[clamp(Math.round(x), 0, W - 1)] ?? H - 6;
  const anemoneX = () => Math.round(W * layout.anemone);
  const anemoneY = () => floorAt(anemoneX()) - 1;
  const swimTop = () => surfaceY + 4;
  const swimBottom = () => H - sandH() - 4;

  // -------------------------------------------------------------------------
  // O fundo (montado uma vez por tamanho, de dia e de noite)
  // -------------------------------------------------------------------------
  function paintBackground(night: boolean): HTMLCanvasElement {
    const c = canvas(W, H);
    const ctx = c.getContext('2d') as Ctx;
    const tone = (col: string) => (night ? mix(col, NIGHT_TINT, 0.6) : col);
    // a água em faixas, com o pontilhado entre uma e outra (sem degradê liso)
    const bands = DAY_WATER.map(tone);
    const bandH = (H - surfaceY) / bands.length;
    for (let y = surfaceY; y < H; y += 1) {
      const f = (y - surfaceY) / bandH;
      const i = Math.min(bands.length - 1, Math.floor(f));
      const frac = f - i;
      ctx.fillStyle = bands[i];
      ctx.fillRect(0, y, W, 1);
      if (i < bands.length - 1 && frac > 0.72) {
        ctx.fillStyle = bands[i + 1];
        for (let x = (y & 1); x < W; x += 2) ctx.fillRect(x, y, 1, 1);
      }
    }
    // a parede do fundo: morros de pedra escuros, longe
    const r = rng(seed ^ 0x9e3779b9);
    const backCol = tone('#123e66');
    ctx.fillStyle = backCol;
    let hx = 0;
    while (hx < W) {
      const w = 14 + Math.floor(r() * 26);
      const hh = 4 + Math.floor(r() * (H * 0.22));
      for (let x = 0; x < w; x += 1) {
        const t = x / w;
        const top = Math.round(hh * Math.sin(t * Math.PI));
        ctx.fillRect(hx + x, H - sandH() - top, 1, top + 2);
      }
      hx += w - 4;
    }
    // a areia, com dunas, conchinhas e pedrinhas
    const sand = tone('#d8c08a');
    const sandLight = tone('#ecdcae');
    const sandShade = tone('#c2a76d');
    for (let x = 0; x < W; x += 1) {
      const top = sandTop[x];
      ctx.fillStyle = sand;
      ctx.fillRect(x, top, 1, H - top);
      ctx.fillStyle = sandLight;
      ctx.fillRect(x, top, 1, 1);
      ctx.fillStyle = sandShade;
      ctx.fillRect(x, H - 2, 1, 2);
    }
    const rs = rng(seed ^ 0x51ed27);
    for (let i = 0; i < W * 0.5; i += 1) {
      const x = Math.floor(rs() * W);
      const y = sandTop[x] + 1 + Math.floor(rs() * (H - sandTop[x] - 1));
      ctx.fillStyle = tone(rs() < 0.5 ? '#b29357' : '#f6e8bf');
      ctx.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < Math.max(3, W / 40); i += 1) {
      const x = Math.floor(rs() * (W - 2));
      const y = sandTop[x] + 1 + Math.floor(rs() * 3);
      ctx.fillStyle = tone(rs() < 0.6 ? '#f2b8a6' : '#8a8aa0');
      ctx.fillRect(x, y, 2, 1);
      ctx.fillStyle = tone('#fff3e6');
      ctx.fillRect(x, y, 1, 1);
    }
    // as pedras
    for (const rock of layout.rocks) {
      const base = mix('#6b6a8a', '#7a6a5a', rock.tone);
      const sprite = build(
        Math.round(rock.rx * 2),
        Math.round(rock.ry * 2),
        (x, y) => {
          const dx = (x - rock.rx + 0.5) / rock.rx;
          const dy = (y - rock.ry + 0.5) / rock.ry;
          const wob = Math.sin(x * 1.7 + rock.tone * 9) * 0.12;
          if (dx * dx + dy * dy > 1 + wob || y > rock.ry * 1.6) return null;
          if (dy < -0.35 && dx < 0.2) return tone(mix(base, '#c9c8e0', 0.45));
          if (dy > 0.3) return tone(mix(base, '#23223a', 0.35));
          return tone(base);
        },
        tone('#23223a'),
      );
      const x = Math.round(W * rock.fx - sprite.width / 2);
      ctx.drawImage(sprite, x, floorAt(W * rock.fx) - sprite.height + 3);
    }
    // corais de galhos (rosa ou coral) e o coral-cérebro
    for (const coral of layout.corals) {
      const cr = rng(hashSeed(`${seed}:${coral.fx}`));
      const hgt = Math.round(clamp(H * 0.32 * coral.size, 9, 22));
      const wid = Math.round(hgt * 0.9);
      const pts = new Set<string>();
      const grow = (x: number, y: number, len: number, ang: number, depth: number) => {
        let px = x;
        let py = y;
        for (let i = 0; i < len; i += 1) {
          px += Math.cos(ang) * 0.9;
          py -= Math.abs(Math.sin(ang)) * 0.9;
          pts.add(`${Math.round(px)},${Math.round(py)}`);
        }
        if (depth > 0) {
          grow(px, py, len * 0.7, ang - 0.45 - cr() * 0.3, depth - 1);
          grow(px, py, len * 0.7, ang + 0.45 + cr() * 0.3, depth - 1);
        }
      };
      grow(wid / 2, hgt, hgt * 0.42, Math.PI / 2 + (cr() - 0.5) * 0.3, 2);
      const main = coral.hue < 0.5 ? '#ff6f91' : '#ff8a4c';
      const tip = coral.hue < 0.5 ? '#ffc2d1' : '#ffd0a8';
      const sprite = build(
        wid,
        hgt + 1,
        (x, y) => (pts.has(`${x},${y}`) ? tone(pts.has(`${x},${y - 1}`) ? main : tip) : null),
        tone(coral.hue < 0.5 ? '#5a1430' : '#5a2410'),
      );
      ctx.drawImage(sprite, Math.round(W * coral.fx - wid / 2), floorAt(W * coral.fx) - hgt + 1);
    }
    {
      const bx = Math.round(W * layout.brain);
      const sprite = build(
        12,
        6,
        (x, y) => {
          const dx = (x - 5.5) / 6;
          const dy = (y - 5.5) / 6;
          if (dx * dx + dy * dy > 1) return null;
          return tone(Math.sin(x * 1.25 + Math.sin(y * 1.6) * 1.6) > 0.45 ? '#b3812a' : y < 2 ? '#f2c76a' : '#e3b04b');
        },
        tone('#4a3010'),
      );
      ctx.drawImage(sprite, bx - 7, floorAt(bx) - 5);
    }
    // a pedra porosa das bolhas
    {
      const sx = Math.round(W * layout.stone);
      const top = floorAt(sx);
      ctx.fillStyle = tone('#3a3a48');
      ctx.fillRect(sx - 2, top - 2, 5, 2);
      ctx.fillStyle = tone('#5a5a6a');
      ctx.fillRect(sx - 1, top - 2, 3, 1);
    }
    return c;
  }

  // o vidro: a moldura escura de cima, os cantos e dois reflexos em diagonal
  function paintGlass(): HTMLCanvasElement {
    const c = canvas(W, H);
    const ctx = c.getContext('2d') as Ctx;
    ctx.fillStyle = '#0c1826';
    ctx.fillRect(0, 0, W, 2);
    ctx.fillStyle = '#2a4258';
    ctx.fillRect(0, 2, W, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(0, 3, 1, H - 3);
    ctx.fillRect(W - 1, 3, 1, H - 3);
    const streak = (x0: number, width: number, alpha: number) => {
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      for (let y = 3; y < H; y += 1) ctx.fillRect(Math.round(x0 + (y - 3) * 0.55), y, width, 1);
    };
    streak(W * 0.12, 3, 0.05);
    streak(W * 0.12 + 5, 1, 0.07);
    streak(W * 0.58, 2, 0.035);
    return c;
  }

  function rebuild() {
    const sh = sandH();
    const r = rng(seed ^ 0x2545f491);
    const p1 = r() * 6.28;
    const p2 = r() * 6.28;
    sandTop = Array.from({ length: W }, (_, x) => H - sh + Math.round(Math.sin(x * 0.07 + p1) * 1.3 + Math.sin(x * 0.19 + p2) * 0.7));
    bgDay = paintBackground(false);
    bgNight = paintBackground(true);
    glass = paintGlass();
  }

  // -------------------------------------------------------------------------
  // Os peixes
  // -------------------------------------------------------------------------
  const seenKey = (sp: string) => (opts.ownerKey ? `cineoracle:aquario:${opts.ownerKey}:${sp}` : '');
  function seenGen(sp: string): number {
    try {
      return Number(localStorage.getItem(seenKey(sp)) || 0);
    } catch {
      return Number.MAX_SAFE_INTEGER;
    }
  }
  function markSeen(sp: string, gen: number) {
    try {
      localStorage.setItem(seenKey(sp), String(gen));
    } catch {
      /* sem armazenamento: o saquinho só aparece de novo */
    }
  }

  function floatSpot(sp: string, gen: number): number {
    const r = rng(hashSeed(`${seed}:${sp}:${gen}`));
    // longe do canto de cima à direita (a engrenagem do perfil mora ali)
    return W * (0.16 + r() * 0.58);
  }

  function spawn(state: FishState, now: number): Fish {
    const r = Math.random;
    const key = state.id ?? state.species;
    const home = state.species === 'clown';
    const x = home ? anemoneX() + (r() - 0.5) * 16 : W * (0.2 + r() * 0.6);
    const y = home ? anemoneY() - 6 - r() * 6 : lerp(swimTop(), swimBottom(), 0.3 + r() * 0.4);
    const f: Fish = {
      key,
      prize: state.prize,
      size: state.size,
      species: state.species,
      gen: state.gen,
      status: state.status === 'dead' ? 'dead' : 'alive',
      young: state.age_h < 48,
      frail: state.frail,
      x,
      y,
      vx: 0,
      vy: 0,
      dir: r() < 0.5 ? 0 : 1,
      tx: x,
      ty: y,
      mode: home ? 'home' : 'roam',
      until: now,
      floatX: floatSpot(key, state.gen),
      dyingAt: 0,
      bagAt: 0,
      net: null,
    };
    if (opts.live && state.status === 'alive' && opts.ownerKey && seenGen(key) < state.gen && state.age_h < 72) {
      f.bagAt = now + 400 + r() * 600;
      f.x = clamp(W * (0.3 + r() * 0.4), 12, W - 12);
      f.y = surfaceY + 5;
    }
    if (state.status !== 'alive' || !opts.live) {
      if (opts.ownerKey) markSeen(key, state.gen);
    }
    return f;
  }

  function setFish(list: FishState[]) {
    const now = performance.now();
    const keys = new Set<string>([...fish.keys(), ...list.map((f) => f.id ?? f.species)]);
    for (const sp of keys) {
      const st = list.find((f) => (f.id ?? f.species) === sp);
      const cur = fish.get(sp);
      if (!st || st.status === 'away') {
        if (cur && !cur.net) fish.delete(sp);
        continue;
      }
      if (!cur || cur.gen !== st.gen) {
        if (cur?.net) continue;
        fish.set(sp, spawn(st, now));
        continue;
      }
      cur.young = st.age_h < 48;
      cur.frail = st.frail;
      cur.size = st.size;
      cur.prize = st.prize;
      if (st.status === 'dead' && cur.status === 'alive') {
        cur.status = 'dying';
        cur.dyingAt = now;
      }
    }
  }

  function pickTarget(f: Fish, now: number) {
    const r = Math.random;
    const top = swimTop();
    const bottom = swimBottom();
    const night = lamp < 0.5;
    // com comida na água, quase todo peixe vai atrás do floco mais perto
    if (flakes.length && r() < 0.9) {
      let best = flakes[0];
      for (const fl of flakes) if (Math.hypot(fl.x - f.x, fl.y - f.y) < Math.hypot(best.x - f.x, best.y - f.y)) best = fl;
      f.mode = 'eat';
      f.tx = best.x;
      f.ty = clamp(best.y, top, bottom);
      f.until = now + 700 + r() * 500;
      return;
    }
    if (f.species === 'clown') {
      const roll = r();
      if (roll < 0.18) {
        f.mode = 'nestle';
        f.tx = anemoneX() + (r() - 0.5) * 4;
        f.ty = anemoneY() - 4;
        f.until = now + 3000 + r() * 4000;
      } else if (roll < (night ? 0.22 : 0.36)) {
        f.mode = 'roam';
        f.tx = W * (0.1 + r() * 0.8);
        f.ty = lerp(top, bottom, night ? 0.6 + r() * 0.4 : r());
        f.until = now + 4000 + r() * 4000;
      } else {
        f.mode = 'home';
        f.tx = anemoneX() + (r() - 0.5) * 26;
        f.ty = clamp(anemoneY() - 5 - r() * 12, top, bottom);
        f.until = now + 1500 + r() * 2500;
      }
    } else {
      f.mode = 'roam';
      f.tx = W * (0.06 + r() * 0.88);
      // cada espécie tem a sua altura (o linguado na areia, o peixe-voador em cima)
      const [b0, b1] = SWIM[f.species].band;
      f.ty = f.species === 'tang' ? lerp(top, bottom, night ? 0.55 + r() * 0.45 : 0.1 + r() * 0.8) : lerp(top, bottom, b0 + r() * (b1 - b0));
      f.until = now + 3000 + r() * 4000;
    }
  }

  function stepFish(f: Fish, dt: number, now: number) {
    if (f.net) return;
    if (f.bagAt) {
      if (now < f.bagAt + 2600) return;
      f.bagAt = 0;
      markSeen(f.key, f.gen);
      f.vy = 8;
    }
    if (f.status === 'dead') {
      f.x += (f.floatX - f.x) * Math.min(1, dt * 0.0006);
      f.floatX = clamp(f.floatX + Math.sin(now * 0.00031 + f.gen) * dt * 0.002, 12, W * 0.78);
      // de barriga para cima, encostado na superfície (as costas furam a água)
      f.y = surfaceY + 4 + (Math.sin(now * 0.0021 + f.gen) > 0.2 ? 1 : 0);
      return;
    }
    if (f.status === 'dying') {
      const t = clamp((now - f.dyingAt) / 2600, 0, 1);
      f.x += (f.floatX - f.x) * Math.min(1, dt * 0.002);
      f.y = lerp(f.y, surfaceY + 4, Math.min(1, dt * 0.0016));
      if (t >= 1) f.status = 'dead';
      return;
    }
    if (now > f.until || (f.mode !== 'nestle' && Math.hypot(f.tx - f.x, f.ty - f.y) < 2)) pickTarget(f, now);
    const night = lamp < 0.5;
    let max = SWIM[f.species].speed;
    if (f.mode === 'nestle') max = 5;
    if (f.mode === 'flee') max = 32;
    if (f.mode === 'eat') max *= 1.7;
    if (night) max *= 0.45;
    if (f.frail) max *= 0.5;
    if (f.young) max *= 0.85;
    const dx = f.tx - f.x;
    const dy = f.ty - f.y;
    const d = Math.hypot(dx, dy) || 1;
    const slow = clamp(d / 10, 0.25, 1);
    const ax = (dx / d) * max * slow - f.vx;
    const ay = (dy / d) * max * slow * 0.6 - f.vy;
    const k = Math.min(1, dt * (f.mode === 'flee' ? 0.006 : 0.0022));
    f.vx += ax * k;
    f.vy += ay * k;
    // um tremor de nadadeira, para não andar em linha reta de robô
    f.vy += Math.sin(now * 0.004 + f.gen * 3) * 0.06;
    // 11/12/2026: o gigante não sai pela borda do vidro
    const half = Math.max(6, Math.min(W / 3, Math.ceil(fishSprites(f.species, f.young, f.size).swim[0][0].width / 2)));
    f.x = clamp(f.x + (f.vx * dt) / 1000, half, W - half);
    f.y = clamp(f.y + (f.vy * dt) / 1000, swimTop(), swimBottom() + (f.mode === 'nestle' ? 3 : 0));
    // a boca alcança o floco: comeu
    if (f.mode === 'eat') {
      for (let i = flakes.length - 1; i >= 0; i -= 1) {
        if (Math.abs(flakes[i].x - f.x) < 4 && Math.abs(flakes[i].y - f.y) < 3) {
          flakes.splice(i, 1);
          f.until = now;
          break;
        }
      }
    }
    if (f.vx > 1.2) f.dir = 0;
    else if (f.vx < -1.2) f.dir = 1;
  }

  // -------------------------------------------------------------------------
  // A cena
  // -------------------------------------------------------------------------
  function drawWeeds(ctx: Ctx, now: number, front: boolean) {
    const tone = (c: string) => (lamp < 1 ? mix(c, NIGHT_TINT, 0.6 * (1 - lamp)) : c);
    layout.weeds.forEach((wd, i) => {
      if ((i % 2 === 0) !== front) return;
      const x0 = Math.round(W * wd.fx);
      const base = floorAt(x0);
      const h = Math.round(clamp(H * wd.h, 8, H - 10));
      const c1 = tone(wd.dark ? '#1f6e37' : '#2f9b4f');
      const c2 = tone(wd.dark ? '#2f8a48' : '#56c26e');
      for (let s = 0; s < 3; s += 1) {
        const sx = x0 + (s - 1) * 2;
        const sh = h - s * 3 - (s === 1 ? -2 : 0);
        for (let y = 0; y < sh; y += 1) {
          const t = y / sh;
          const x = sx + Math.round(Math.sin(now * 0.0015 + wd.ph + s + y * 0.3) * t * 2.4);
          ctx.fillStyle = y > sh - 3 ? c2 : y % 4 === 0 ? c2 : c1;
          ctx.fillRect(x, base - y, 1, 1);
          if (y % 4 === 2 && y < sh - 2) ctx.fillRect(x + (y % 8 === 2 ? 1 : -1), base - y, 1, 1);
        }
      }
    });
  }

  function drawAnemone(ctx: Ctx, now: number, front: boolean) {
    const ax = anemoneX();
    const ay = anemoneY();
    const tone = (c: string) => (lamp < 1 ? mix(c, NIGHT_TINT, 0.55 * (1 - lamp)) : c);
    if (!front) disc(ctx, ax, ay + 1, 7, 2, tone('#7a2a4a'));
    const n = 17;
    const mid = (n - 1) / 2;
    for (let i = 0; i < n; i += 1) {
      if ((i % 2 === 0) !== front) continue;
      const root = ax - mid + i;
      const len = 6 + ((i * 7) % 4) + (Math.abs(i - mid) < 4 ? 3 : 0);
      for (let k = 0; k <= len; k += 1) {
        const x = root + Math.round(Math.sin(now * 0.0021 + i * 0.8 + k * 0.45) * (k / 3.4) + (i - mid) * k * 0.09);
        ctx.fillStyle = tone(k === len ? '#ffd9e8' : k % 2 ? '#f28db4' : '#e2729f');
        ctx.fillRect(x, ay - 1 - k, 1, 1);
      }
    }
    if (front) {
      ctx.fillStyle = tone('#9b3c63');
      ctx.fillRect(ax - 6, ay, 13, 1);
    }
  }

  let chestCache: { body: HTMLCanvasElement; lid: HTMLCanvasElement } | null = null;
  const chestSprites = () => (chestCache ??= { body: fromRows(CHEST_BODY, CHEST_PAL), lid: fromRows(CHEST_LID, CHEST_PAL) });
  let bagCache: HTMLCanvasElement | null = null;
  const bagSprite = () => (bagCache ??= fromRows(BAG_ROWS, BAG_PAL));

  function drawChest(ctx: Ctx, now: number) {
    const cx = Math.round(W * layout.chest);
    const top = floorAt(cx);
    const body = chestSprites().body;
    const lid = chestSprites().lid;
    const x = cx - 4;
    const y = top - 4;
    const open = now - chestOpenAt;
    const lift = open < 2600 ? (open < 300 ? Math.round(open / 100) : open > 2200 ? Math.round((2600 - open) / 130) : 3) : 0;
    const dim = lamp < 1 ? 1 - lamp : 0;
    if (lift > 0) {
      ctx.fillStyle = '#ffe28a';
      ctx.fillRect(x + 2, y, 5, 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(lid, x, y - 3 - lift);
    ctx.drawImage(body, x, y);
    if (dim > 0) {
      ctx.fillStyle = rgba(NIGHT_TINT, 0.55 * dim);
      ctx.fillRect(x, y - 3 - lift, 9, 8 + lift);
    }
  }

  function spriteFor(f: Fish): HTMLCanvasElement {
    const set = fishSprites(f.species, f.young, f.size);
    if (f.status === 'dead' || (f.status === 'dying' && performance.now() - f.dyingAt > 1300)) return set.dead[f.dir];
    const frame = Math.abs(f.vx) + Math.abs(f.vy) > 2.5 ? Math.floor(performance.now() / 180) % 2 : Math.floor(performance.now() / 420) % 2;
    return (f.frail ? set.pale : set.swim)[f.dir][frame];
  }

  function drawFish(ctx: Ctx, f: Fish, now: number) {
    const img = spriteFor(f);
    const x = Math.round(f.x - img.width / 2);
    const y = Math.round(f.y - img.height / 2);
    if (f.bagAt) {
      const bag = bagSprite();
      const t = now - f.bagAt;
      const bx = Math.round(f.x - bag.width / 2);
      const by = surfaceY - 2 + (Math.sin(now * 0.004) > 0 ? 1 : 0);
      if (t < 0) return;
      // o peixe novo chega pequeno (com tamanho, é o filhote)
      const small = fishSprites(f.species, true, f.size === undefined ? undefined : 0).swim[f.dir][Math.floor(now / 300) % 2];
      ctx.drawImage(bag, bx, by);
      if (t < 2000) ctx.drawImage(small, Math.round(f.x - small.width / 2), by + 5);
      return;
    }
    ctx.drawImage(img, x, y);
  }

  function drawNet(ctx: Ctx, f: Fish, now: number) {
    const net = f.net;
    if (!net) return;
    const img = spriteFor(f);
    const fy = Math.round(f.y);
    const t = now - net.phaseAt;
    let ny = fy;
    if (net.phase === 'down') ny = Math.round(lerp(-8, fy, smooth(t / 450)));
    else if (net.phase === 'up') ny = Math.round(lerp(fy, -14, smooth(t / 520)));
    else if (net.phase === 'back') ny = Math.round(lerp(fy, -14, smooth(t / 420)));
    const nx = Math.round(f.x);
    // o peixe continua boiando até a rede pegar
    if (!net.carry) ctx.drawImage(img, Math.round(f.x - img.width / 2), fy - Math.round(img.height / 2));
    // o cabo
    ctx.fillStyle = '#c9a26a';
    ctx.fillRect(nx + 4, -2, 1, Math.max(0, ny - 1));
    // a rede: o aro e a malha
    if (net.carry && (net.phase === 'up' || net.phase === 'hold')) ctx.drawImage(img, Math.round(nx - img.width / 2), ny - 2);
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(nx - 5, ny - 1, 11, 1);
    for (let yy = 0; yy < 5; yy += 1) {
      for (let xx = -4 + Math.floor(yy / 2); xx <= 4 - Math.floor(yy / 2); xx += 1) {
        if ((xx + yy) % 2 === 0) {
          ctx.fillStyle = 'rgba(236,240,244,0.75)';
          ctx.fillRect(nx + xx, ny + yy, 1, 1);
        }
      }
    }
  }

  function drawSurface(ctx: Ctx, now: number) {
    const night = lamp < 0.5;
    ctx.fillStyle = night ? 'rgba(170,200,255,0.45)' : 'rgba(210,240,255,0.7)';
    for (let x = 0; x < W; x += 1) {
      const y = surfaceY + (Math.sin(x * 0.35 + now * 0.003) + Math.sin(x * 0.11 - now * 0.002) > 1.1 ? 1 : 0);
      ctx.fillRect(x, y, 1, 1);
    }
  }

  function drawRays(ctx: Ctx, now: number) {
    if (lamp <= 0) return;
    for (let i = 0; i < 3; i += 1) {
      const x0 = W * (0.14 + i * 0.31) + Math.sin(now * 0.00012 + i * 2) * W * 0.03;
      const wid = 5 + (i % 2) * 4;
      for (let y = surfaceY + 1; y < H - sandH(); y += 1) {
        const a = 0.07 * lamp * (1 - (y - surfaceY) / H);
        ctx.fillStyle = `rgba(255,255,230,${a.toFixed(3)})`;
        ctx.fillRect(Math.round(x0 + (y - surfaceY) * 0.35), y, wid, 1);
      }
    }
  }

  function drawCaustics(ctx: Ctx, now: number) {
    if (lamp <= 0.2) return;
    ctx.fillStyle = `rgba(255,248,214,${(0.55 * lamp).toFixed(2)})`;
    for (let x = 0; x < W; x += 1) {
      const top = sandTop[x];
      for (let k = 0; k < 3; k += 1) {
        const v = Math.sin(x * 0.55 + now * 0.0011) + Math.sin(x * 0.23 - now * 0.0007 + k * 1.7) + Math.sin((x + k * 3) * 0.13 + now * 0.0005);
        if (v > 1.55) ctx.fillRect(x, top + k, 1, 1);
      }
    }
  }

  function drawFlakes(ctx: Ctx, now: number) {
    for (const fl of flakes) {
      // o que pousou na areia some aos poucos (piscando)
      if (fl.land && (now - fl.land) % 400 < 120 && now - fl.land > 2500) continue;
      ctx.fillStyle = fl.c;
      ctx.fillRect(Math.round(fl.x), Math.round(fl.y), 1, 1);
    }
  }

  function drawBubbles(ctx: Ctx) {
    for (const b of bubbles) {
      const x = Math.round(b.x);
      const y = Math.round(b.y);
      if (b.big) {
        ctx.fillStyle = 'rgba(200,236,255,0.85)';
        ctx.fillRect(x - 1, y, 1, 1);
        ctx.fillRect(x + 1, y, 1, 1);
        ctx.fillRect(x, y - 1, 1, 1);
        ctx.fillRect(x, y + 1, 1, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(x - 1, y - 1, 1, 1);
      } else {
        ctx.fillStyle = 'rgba(214,242,255,0.9)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function drawPops(ctx: Ctx, now: number) {
    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const p = pops[i];
      const t = (now - p.at) / 1400;
      if (t >= 1) {
        pops.splice(i, 1);
        continue;
      }
      const chip = chipSprite(p.kind);
      const y = Math.round(p.y - smooth(t) * 14);
      ctx.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
      ctx.drawImage(chip, Math.round(p.x - 4), y);
      plusOne(ctx, p.x + 6, y + 2, '#fff4d6', '#1a1030');
      ctx.globalAlpha = 1;
    }
  }

  function drawRipples(ctx: Ctx, now: number) {
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i];
      const t = (now - rp.at) / 700;
      if (t >= 1) {
        ripples.splice(i, 1);
        continue;
      }
      ring(ctx, rp.x, rp.y, 2 + t * 9, 1.5 + t * 6, `rgba(220,245,255,${(0.7 * (1 - t)).toFixed(2)})`);
    }
  }

  // Os enfeites comprados com pipoca: pousados na areia, cada um no seu canto
  // (decorArt.ts), meio enterrados, atrás dos peixes.
  function drawDecor(ctx: Ctx) {
    for (const id of decor) {
      const img = decorSprite(id);
      const fx = DECOR_AT[id];
      if (!img || fx === undefined) continue;
      const cx = Math.round(W * fx);
      ctx.drawImage(img, Math.round(cx - img.width / 2), floorAt(cx) - img.height + 2);
    }
  }

  // O Zima Blue (11/12/2026): vai e volta pela areia, devagar, com a escova na
  // frente; atrás dos peixes, na frente dos enfeites. Uma ida e volta leva 50 s.
  function drawZima(ctx: Ctx, now: number) {
    if (!zima) return;
    const img = decorSprite(`zima:${Math.floor(now / 420) % 2}`);
    if (!img) return;
    const u = (now % 50000) / 50000;
    const right = u < 0.5;
    const cx = Math.round(10 + (right ? u * 2 : 2 - u * 2) * (W - 20));
    const top = floorAt(cx) - img.height + 2;
    if (right) {
      ctx.drawImage(img, Math.round(cx - img.width / 2), top);
      return;
    }
    ctx.save();
    ctx.translate(Math.round(cx + img.width / 2), top);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  // O vidro por limpar: o limo sobe pelos cantos (1) e toma o vidro (2).
  function drawDirt(ctx: Ctx) {
    if (dirty <= 0) return;
    const r = rng(hashSeed(`limo:${seed}`));
    // 11/12/2026: o limo leve (1) ficava quase invisível; agora ele se vê
    const n = dirty > 1 ? Math.round((W * H) / 70) : Math.round((W * H) / 120);
    ctx.fillStyle = rgba('#3f7a2c', dirty > 1 ? 0.5 : 0.45);
    for (let i = 0; i < n; i += 1) {
      // mais limo perto das bordas e do fundo
      const edge = r() < 0.6;
      const x = edge ? (r() < 0.5 ? r() * W * 0.14 : W - r() * W * 0.14) : r() * W;
      const y = edge ? surfaceY + 2 + r() * (H - surfaceY - 2) : H - r() * r() * (H - surfaceY);
      const size = r() < 0.3 ? 2 : 1;
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
    }
    if (dirty > 1) {
      ctx.fillStyle = rgba('#3f7a2c', 0.1);
      ctx.fillRect(0, surfaceY + 1, W, H);
    }
  }

  const scene: AquariumScene = {
    resize(w, h) {
      W = Math.max(40, w);
      H = Math.max(24, h);
      rebuild();
      for (const f of fish.values()) {
        f.x = clamp(f.x, 6, W - 6);
        f.y = clamp(f.y, f.status === 'alive' ? swimTop() : surfaceY - 1, swimBottom());
        f.floatX = floatSpot(f.key, f.gen);
      }
    },
    setFish,
    dropFood(now) {
      // um punhado espalhado pelo meio do vidro
      const cx = W * (0.3 + Math.random() * 0.4);
      for (let i = 0; i < 16; i += 1) {
        flakes.push({ x: clamp(cx + (Math.random() - 0.5) * W * 0.4, 3, W - 3), y: surfaceY + 1 + Math.random() * 2, vy: 4 + Math.random() * 4, ph: Math.random() * 6, c: FLAKE[i % FLAKE.length], land: 0 });
      }
      for (const f of fish.values()) if (f.status === 'alive' && !f.bagAt) f.until = now;
    },
    setTank(tank) {
      decor = tank.decor;
      dirty = tank.dirty;
      zima = Boolean(tank.zima);
    },
    step(dt, now) {
      if (now - lastLampCheck > 30000) {
        lastLampCheck = now;
        const h = spHour();
        lamp = h >= 8.25 && h <= 21.75 ? 1 : h > 7.75 && h < 8.25 ? smooth((h - 7.75) / 0.5) : h > 21.75 && h < 22.25 ? 1 - smooth((h - 21.75) / 0.5) : 0;
      }
      for (const f of fish.values()) stepFish(f, dt, now);
      // a corrente de bolhas da pedra porosa e, de vez em quando, o baú
      if (now - lastBubble > (lamp > 0.5 ? 260 : 520) + Math.random() * 400) {
        lastBubble = now;
        const sx = W * layout.stone;
        bubbles.push({ x: sx + (Math.random() - 0.5) * 2, y: floorAt(sx) - 3, big: Math.random() < 0.3, vy: 9 + Math.random() * 6, ph: Math.random() * 6 });
      }
      if (now > nextChest) {
        nextChest = now + 18000 + Math.random() * 20000;
        chestOpenAt = now;
        const cx = W * layout.chest;
        for (let i = 0; i < 7; i += 1) bubbles.push({ x: cx + (Math.random() - 0.5) * 4, y: floorAt(cx) - 6 - i * 2, big: i % 2 === 0, vy: 12 + Math.random() * 8, ph: Math.random() * 6 });
      }
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i];
        b.y -= (b.vy * dt) / 1000;
        b.x += Math.sin(now * 0.006 + b.ph) * 0.12;
        if (b.y < surfaceY + 1) bubbles.splice(i, 1);
      }
      for (let i = flakes.length - 1; i >= 0; i -= 1) {
        const fl = flakes[i];
        const floor = floorAt(fl.x) - 1;
        if (fl.y < floor) {
          fl.y = Math.min(floor, fl.y + (fl.vy * dt) / 1000);
          fl.x = clamp(fl.x + Math.sin(now * 0.003 + fl.ph) * 0.05, 2, W - 2);
        } else if (!fl.land) fl.land = now;
        if (fl.land && now - fl.land > 4000) flakes.splice(i, 1);
      }
      for (const [sp, f] of fish) {
        const net = f.net;
        if (!net) continue;
        const t = now - net.phaseAt;
        if (net.phase === 'down' && t > 450) {
          net.phase = 'hold';
          net.phaseAt = now;
        } else if (net.phase === 'up' && t > 520) {
          fish.delete(sp);
        } else if (net.phase === 'back' && t > 420) {
          f.net = null;
        }
      }
    },
    draw(ctx, now) {
      if (!bgDay || !bgNight || !glass) return;
      if (lamp >= 1) ctx.drawImage(bgDay, 0, 0);
      else {
        ctx.drawImage(bgNight, 0, 0);
        if (lamp > 0) {
          ctx.globalAlpha = lamp;
          ctx.drawImage(bgDay, 0, 0);
          ctx.globalAlpha = 1;
        }
      }
      drawRays(ctx, now);
      drawCaustics(ctx, now);
      drawWeeds(ctx, now, false);
      drawAnemone(ctx, now, false);
      drawChest(ctx, now);
      drawDecor(ctx);
      drawZima(ctx, now);
      const list = [...fish.values()];
      const swimming = list.filter((f) => f.status === 'alive' && !f.bagAt && !f.net);
      // o peixe-palhaço escondido fica entre os tentáculos (atrás dos da frente)
      for (const f of swimming) if (f.mode === 'nestle' || f.species !== 'clown') drawFish(ctx, f, now);
      drawAnemone(ctx, now, true);
      for (const f of swimming) if (f.mode !== 'nestle' && f.species === 'clown') drawFish(ctx, f, now);
      drawWeeds(ctx, now, true);
      drawFlakes(ctx, now);
      drawBubbles(ctx);
      for (const f of list) if ((f.status !== 'alive' || f.bagAt) && !f.net) drawFish(ctx, f, now);
      if (lamp < 1) {
        // a noite por cima dos peixes vivos (o fundo já veio escuro)
        ctx.fillStyle = rgba(NIGHT_TINT, 0.32 * (1 - lamp));
        ctx.fillRect(0, surfaceY + 1, W, H);
      }
      drawSurface(ctx, now);
      for (const f of list) drawNet(ctx, f, now);
      drawRipples(ctx, now);
      drawPops(ctx, now);
      drawDirt(ctx);
      ctx.drawImage(glass, 0, 0);
    },
    targets(): LiveTarget[] {
      if (!opts.live) return [];
      const out: LiveTarget[] = [];
      for (const f of fish.values()) {
        if (f.status !== 'dead' || f.net) continue;
        const img = spriteFor(f);
        out.push({ id: f.key, x: f.x - img.width / 2 - 4, y: f.y - img.height / 2 - 3, w: img.width + 8, h: img.height + 8 });
      }
      return out;
    },
    tap(x, y, now) {
      ripples.push({ x, y, at: now });
      for (const f of fish.values()) {
        if (f.status !== 'alive' || f.bagAt) continue;
        const d = Math.hypot(f.x - x, f.y - y);
        if (d > 38) continue;
        f.mode = 'flee';
        const ang = Math.atan2(f.y - y, f.x - x);
        f.tx = clamp(f.x + Math.cos(ang) * 40, 8, W - 8);
        f.ty = clamp(f.y + Math.sin(ang) * 14, swimTop(), swimBottom());
        f.vx += Math.cos(ang) * 22;
        f.vy += Math.sin(ang) * 10;
        f.until = now + 900;
      }
    },
    begin(id, now) {
      const f = fish.get(id);
      if (!f || f.status !== 'dead') return;
      f.net = { at: now, phase: 'down', phaseAt: now, carry: false };
    },
    finish(id, ok, now) {
      const f = fish.get(id);
      if (!f?.net) return;
      if (ok) {
        f.net.carry = true;
        f.net.phase = 'up';
        f.net.phaseAt = now;
        if (f.prize !== null) pops.push({ kind: f.prize ?? (f.species === 'clown' ? 'chip' : 'special'), x: f.x, y: surfaceY + 6, at: now + 380 });
      } else {
        f.net.phase = 'back';
        f.net.phaseAt = now;
      }
    },
  };
  return scene;
}
