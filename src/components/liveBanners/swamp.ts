// O Pântano Encantado (kit da Cobra, 03/12/2026).
//
// Pedido do Bruno: o segundo kit com "algum mecanismo que tenha a ver com a
// história [...] que em alguma ação dada uma situação específica, se houver
// interação de algum usuário de alguma maneira, ele dropará uma ficha
// lendária, a ação precisa ser rara e só deve poder ocorrer no período
// aproximado de ciclo de um ano". Sem desenhar personagem: um pântano de conto
// de fadas, e o segredo vem do conto do Príncipe Sapo (Grimm).
//
// O segredo (o banco decide, kit_swamp_cycles): uma vez por ciclo de ~1 ano,
// numa lua cheia sorteada, um dos sapos aparece com uma coroa dourada, nas três
// noites em volta dela. Ele fica parado na vitória-régia do meio, os
// vaga-lumes rodam em volta e, de vez em quando, ele fecha os olhos e faz
// biquinho. Quem tocar nele (o beijo) leva a coroa, que vira uma ficha lendária
// (a ficha lendária do Jackpot é amarela com uma coroa no miolo: é a coroa
// dele). Depois, até o fim daquelas noites, uma flor de lótus abre na folha.
// Nada é anunciado. Para quem repara:
//   • a lua do banner é a lua de verdade, na fase de hoje, e virada como se vê
//     do hemisfério sul (no Brasil, o crescente acende do lado esquerdo);
//   • na semana antes, um brilho dourado pisca no fundo do lago, embaixo da
//     folha do meio (a coroa caída, esperando a noite);
//   • de dia é pântano de névoa; a noite cai às 18h de Brasília.
// O resto do ano: sapos coaxando (o papo enche), piscando, pulando de folha em
// folha; vaga-lumes à noite (às vezes um sapo pega um com a língua); uma
// libélula de dia; a torre lá longe com a janela acesa. Tocar perto de um sapo
// comum faz ele pular para outra folha.

import {
  build,
  canvas,
  chipSprite,
  clamp,
  fromRows,
  hashSeed,
  lerp,
  mix,
  moonPhase,
  plusOne,
  rgba,
  ring,
  rng,
  smooth,
  sparkle,
  spHour,
  type Ctx,
  type LiveScene,
  type LiveTarget,
} from './kit';

export interface SwampState {
  prince: boolean;
  glint: boolean;
  kissed: boolean;
}

export interface SwampScene extends LiveScene {
  setSwamp(state: SwampState): void;
}

// O sapo de frente, sentado (9 × 8). Olhos abertos, fechados e o biquinho.
const FROG = ['.kk...kk.', 'kwek.kewk', 'kggkkkggk', 'kglgggglk', 'kgmmmmmgk', 'kgyyyyygk', 'kgggkgggk', 'kkkk.kkkk'];
const FROG_BLINK = ['.kk...kk.', 'kddk.kddk', 'kggkkkggk', 'kglgggglk', 'kgmmmmmgk', 'kgyyyyygk', 'kgggkgggk', 'kkkk.kkkk'];
const FROG_KISS = ['.kk...kk.', 'kddk.kddk', 'kggkkkggk', 'kglgggglk', 'kggmpmggk', 'kgyyyyygk', 'kgggkgggk', 'kkkk.kkkk'];
const FROG_PAL = { k: '#14260c', w: '#f6f6e8', e: '#111111', g: '#5aa83a', l: '#8fd45e', d: '#3b7a28', m: '#21410f', y: '#d9e88a', p: '#ff7aa8' };
const SAC = ['.kkk.', 'kYYYk', 'kYWYk', '.kkk.'];
const SAC_PAL = { k: '#14260c', Y: '#eef6b8', W: '#ffffff' };
const CROWN = ['W.Y.Y', 'YYYYY', 'YRYRY'];
const CROWN_PAL = { Y: '#f4c454', W: '#fff4c2', R: '#e8344a' };
const HEART = ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'];
const HEART_PAL = { r: '#ff6f9f' };
const LOTUS = ['..p..', '.pWp.', 'pWyWp', '.ppp.'];
const LOTUS_PAL = { p: '#f59ac0', W: '#fff0f6', y: '#f4d35e' };

interface Pad {
  fx: number;
  fy: number;
  w: number;
  throne: boolean;
  ph: number;
}

interface Frog {
  pad: number;
  hop: null | { from: number; to: number; at: number };
  blinkAt: number;
  nextBlink: number;
  croakAt: number;
  nextCroak: number;
  nextHop: number;
  tongue: null | { x: number; y: number; at: number };
}

interface Fly {
  x: number;
  y: number;
  ph: number;
  on: number;
  sp: number;
}

export function createSwamp(opts: { seedKey: string; live: boolean }): SwampScene {
  const seed = hashSeed(`pantano:${opts.seedKey}`);
  let W = 200;
  let H = 60;
  let waterTop = 34;
  let bg: { day: HTMLCanvasElement; dusk: HTMLCanvasElement; night: HTMLCanvasElement } | null = null;
  let level = 0; // 1 = dia, 0 = noite
  let lastClock = -1e9;
  let phase = moonPhase();
  const state: SwampState = { prince: false, glint: false, kissed: false };
  let kissedLocal = false;
  let kiss: null | { at: number; ok: boolean | null; okAt: number } = null;
  const pops: { x: number; y: number; at: number }[] = [];
  const splashes: { x: number; y: number; at: number }[] = [];
  const sparks: { x: number; y: number; vx: number; vy: number; at: number }[] = [];
  let glintAt = -1e9;
  let nextGlint = 2000;
  let puckerAt = -1e9;
  let nextPucker = 3000;
  // depois do beijo o sapo fica um tempo na folha do meio, ao lado da flor
  let throneStay = -1e9;

  const r0 = rng(seed);
  const pads: Pad[] = [];
  {
    // à direita do meio: no celular a foto do perfil cobre o centro da capa
    const throneFx = 0.72 + r0() * 0.08;
    pads.push({ fx: throneFx, fy: 0.42, w: 22, throne: true, ph: r0() * 6 });
    const spots = [0.1, 0.22, 0.34, 0.5, 0.6, 0.9];
    for (const s of spots) {
      if (r0() < 0.2) continue;
      pads.push({ fx: clamp(s + (r0() - 0.5) * 0.06, 0.04, 0.96), fy: 0.2 + r0() * 0.6, w: 13 + Math.floor(r0() * 7), throne: false, ph: r0() * 6 });
    }
  }
  const frogs: Frog[] = [];
  {
    const free = pads.map((_, i) => i).filter((i) => !pads[i].throne);
    for (let i = 0; i < 3 && free.length; i += 1) {
      const k = Math.floor(r0() * free.length);
      const pad = free.splice(k, 1)[0];
      frogs.push({ pad, hop: null, blinkAt: -1e9, nextBlink: 1500 + r0() * 4000, croakAt: -1e9, nextCroak: 3000 + r0() * 8000, nextHop: 15000 + r0() * 25000, tongue: null });
    }
  }
  const hillFx = 0.74 + r0() * 0.1;
  const moonFx = 0.56 + r0() * 0.12;
  const treeSeedL = r0() * 1e6;
  const treeSeedR = r0() * 1e6;
  const reeds = Array.from({ length: 6 }, () => ({ fx: r0() < 0.5 ? r0() * 0.18 : 0.82 + r0() * 0.18, h: 0.18 + r0() * 0.2, ph: r0() * 6 }));
  const stars = Array.from({ length: 40 }, () => ({ fx: r0(), fy: r0(), ph: r0() * 6 }));
  const flies: Fly[] = Array.from({ length: 12 }, () => ({ x: r0(), y: r0(), ph: r0() * 6, on: r0(), sp: 0.4 + r0() * 0.6 }));
  const moss: { x: number; y: number; len: number; ph: number }[] = [];
  let dragon = { x: 0.3, y: 0.3, tx: 0.5, ty: 0.3, until: 0 };

  const padPos = (i: number) => {
    const p = pads[i];
    const x = Math.round(W * p.fx);
    const y = Math.round(lerp(waterTop + 4, H - 6, p.fy));
    return { x, y };
  };
  const throne = () => pads.findIndex((p) => p.throne);
  const princeFrog = () => frogs.find((f) => f.pad === throne() && !f.hop) ?? null;

  // -------------------------------------------------------------------------
  // O fundo (céu, morro com a torre, árvores e a água), em três luzes
  // -------------------------------------------------------------------------
  const SKY = {
    night: ['#070b18', '#0a1020', '#0e1628', '#131d30', '#182437'],
    dusk: ['#2a2350', '#4a3462', '#7d4a6a', '#b8665f', '#e09a66'],
    day: ['#8fa7a0', '#a0b5a5', '#b2c3aa', '#c4cfb0', '#d3dab6'],
  };
  const WATER = {
    night: ['#0b1a16', '#091612', '#07120f'],
    dusk: ['#2e2a3c', '#24222f', '#1b1a24'],
    day: ['#566f63', '#485f54', '#3b5046'],
  };
  const SIL = {
    night: { hill: '#0c1320', tree: '#040705', mossy: '#132016' },
    dusk: { hill: '#2c2140', tree: '#140f1a', mossy: '#241c2a' },
    day: { hill: '#7b9384', tree: '#38463a', mossy: '#56684c' },
  };

  function tree(ctx: Ctx, tseed: number, rootX: number, col: string, right: boolean) {
    const tr = rng(Math.floor(tseed));
    const dir = right ? -1 : 1;
    ctx.fillStyle = col;
    let x = rootX + dir * 3;
    const thick = Math.max(3, Math.round(W / 70));
    for (let y = waterTop + 3; y >= -2; y -= 1) {
      x += (tr() - 0.45) * 0.6 * dir;
      ctx.fillRect(Math.round(x) - (right ? thick : 0), y, thick, 1);
    }
    // galhos e o musgo pendurado (o musgo balança, desenhado a cada quadro)
    const branches = 3 + Math.floor(tr() * 2);
    for (let b = 0; b < branches; b += 1) {
      const by = Math.round(2 + b * (waterTop * 0.24) + tr() * 4);
      let bx = rootX + dir * (thick + 2);
      let yy = by;
      const len = Math.round(W * (0.05 + tr() * 0.07));
      for (let i = 0; i < len; i += 1) {
        bx += dir;
        if (tr() < 0.3) yy += tr() < 0.5 ? -1 : 1;
        ctx.fillRect(Math.round(bx), yy, 1, i < len * 0.5 ? 2 : 1);
        if (i > 2 && tr() < 0.22) moss.push({ x: Math.round(bx), y: yy + 1, len: 3 + Math.floor(tr() * 7), ph: tr() * 6 });
      }
    }
  }

  function paint(kind: 'night' | 'dusk' | 'day'): HTMLCanvasElement {
    const c = canvas(W, H);
    const ctx = c.getContext('2d') as Ctx;
    const sky = SKY[kind];
    const bandH = waterTop / sky.length;
    for (let y = 0; y < waterTop; y += 1) {
      const f = y / bandH;
      const i = Math.min(sky.length - 1, Math.floor(f));
      ctx.fillStyle = sky[i];
      ctx.fillRect(0, y, W, 1);
      if (i < sky.length - 1 && f - i > 0.7) {
        ctx.fillStyle = sky[i + 1];
        for (let x = y & 1; x < W; x += 2) ctx.fillRect(x, y, 1, 1);
      }
    }
    // o morro e a torre lá longe
    const sil = SIL[kind];
    const hx = W * hillFx;
    const hillH = Math.max(6, Math.round(H * 0.17));
    ctx.fillStyle = sil.hill;
    for (let x = 0; x < W; x += 1) {
      const top = Math.round(hillH * Math.exp(-(((x - hx) / (W * 0.11)) ** 2)) + 2 * Math.exp(-(((x - W * 0.3) / (W * 0.2)) ** 2)));
      if (top > 0) ctx.fillRect(x, waterTop - top, 1, top);
    }
    {
      const tx = Math.round(hx);
      const ty = waterTop - hillH;
      const th = Math.max(8, Math.round(H * 0.15));
      ctx.fillStyle = sil.hill;
      ctx.fillRect(tx - 2, ty - th, 4, th + 1);
      for (let k = 0; k < 4; k += 1) ctx.fillRect(tx - 3 + Math.floor(k / 2), ty - th - k, 6 - Math.floor(k / 2) * 2, 1);
      ctx.fillRect(tx, ty - th - 6, 1, 3);
      ctx.fillStyle = kind === 'day' ? '#9fb0a2' : '#ffd56b';
      ctx.fillRect(tx - 1, ty - th + 3, 1, 2);
      if (kind !== 'day') {
        ctx.fillStyle = 'rgba(255,213,107,0.25)';
        ctx.fillRect(tx - 2, ty - th + 2, 3, 4);
      }
    }
    // as árvores tortas das beiradas
    tree(ctx, treeSeedL, -2, sil.tree, false);
    tree(ctx, treeSeedR, W + 1, sil.tree, true);
    // a água, em faixas
    const water = WATER[kind];
    const wh = (H - waterTop) / water.length;
    for (let y = waterTop; y < H; y += 1) {
      const i = Math.min(water.length - 1, Math.floor((y - waterTop) / wh));
      ctx.fillStyle = water[i];
      ctx.fillRect(0, y, W, 1);
    }
    // o reflexo de tudo o que está acima (céu, morro, torre, árvores), de
    // cabeça para baixo e quebrado em linhas, como água parada com vento fraco
    const depth = H - waterTop;
    for (let k = 0; k < depth; k += 1) {
      const src = waterTop - 1 - k;
      if (src < 0) break;
      ctx.globalAlpha = 0.34 * (1 - k / depth);
      ctx.drawImage(c, 0, src, W, 1, k % 3 === 1 ? 1 : 0, waterTop + k, W, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = kind === 'day' ? 'rgba(230,240,220,0.35)' : 'rgba(150,170,200,0.18)';
    ctx.fillRect(0, waterTop, W, 1);
    return c;
  }

  function rebuild() {
    waterTop = Math.round(H * 0.56);
    moss.length = 0;
    bg = { night: paint('night'), dusk: paint('dusk'), day: paint('day') };
  }

  // -------------------------------------------------------------------------
  // As peças
  // -------------------------------------------------------------------------
  const sprites = (() => {
    let cache: Record<string, HTMLCanvasElement> | null = null;
    return () =>
      (cache ??= {
        frog: fromRows(FROG, FROG_PAL),
        blink: fromRows(FROG_BLINK, FROG_PAL),
        kiss: fromRows(FROG_KISS, FROG_PAL),
        sac: fromRows(SAC, SAC_PAL),
        crown: fromRows(CROWN, CROWN_PAL),
        heart: fromRows(HEART, HEART_PAL),
        lotus: fromRows(LOTUS, LOTUS_PAL),
      });
  })();
  const padCache = new Map<string, HTMLCanvasElement>();
  function padSprite(w: number, notch: number, night: boolean): HTMLCanvasElement {
    const key = `${w}:${notch.toFixed(2)}:${night}`;
    let c = padCache.get(key);
    if (c) return c;
    const h = Math.max(3, Math.round(w / 4));
    const tone = (col: string) => (night ? mix(col, '#0b1a14', 0.3) : col);
    c = build(
      w,
      h,
      (x, y) => {
        const dx = (x - (w - 1) / 2) / (w / 2);
        const dy = (y - (h - 1) / 2) / (h / 2);
        if (dx * dx + dy * dy > 1) return null;
        const ang = Math.atan2(dy * 2, dx);
        if (Math.abs(((ang - notch + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.32 && dx * dx + dy * dy > 0.08) return null;
        return tone(dy < -0.2 && dx < 0.3 ? '#62a745' : dy > 0.4 ? '#2f6420' : '#3f7d2c');
      },
      tone('#13280f'),
    );
    padCache.set(key, c);
    return c;
  }

  function frogXY(f: Frog, now: number) {
    if (f.hop) {
      const t = clamp((now - f.hop.at) / 650, 0, 1);
      const a = padPos(f.hop.from);
      const b = padPos(f.hop.to);
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * 10, air: true };
    }
    const p = padPos(f.pad);
    const bob = Math.sin(now * 0.0015 + pads[f.pad].ph) > 0.6 ? 1 : 0;
    return { x: p.x, y: p.y + bob, air: false };
  }

  function hopTo(f: Frog, to: number, now: number) {
    if (f.hop || to === f.pad || to < 0) return;
    f.hop = { from: f.pad, to, at: now };
  }

  function freePad(except: Frog): number {
    const used = new Set(frogs.filter((o) => o !== except).map((o) => (o.hop ? o.hop.to : o.pad)));
    const options = pads.map((_, i) => i).filter((i) => !used.has(i) && i !== except.pad && !(pads[i].throne && state.prince));
    return options.length ? options[Math.floor(Math.random() * options.length)] : -1;
  }

  const isPrince = () => state.prince && !kissedLocal;

  // -------------------------------------------------------------------------

  function drawMoon(ctx: Ctx, dark: number) {
    const R = H >= 60 ? 5 : 4;
    const cx = Math.round(W * moonFx);
    const cy = R + 3;
    const lit = (1 - Math.cos(phase * Math.PI * 2)) / 2;
    // o halo
    ctx.fillStyle = `rgba(200,210,255,${(0.08 + 0.12 * lit) * dark})`;
    for (let dy = -R - 2; dy <= R + 2; dy += 1) {
      for (let dx = -R - 2; dx <= R + 2; dx += 1) {
        const d = Math.hypot(dx, dy);
        if (d > R + 0.5 && d <= R + 2.2 && (dx + dy) % 2 === 0) ctx.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
    const c = Math.cos(phase * Math.PI * 2);
    for (let dy = -R; dy <= R; dy += 1) {
      for (let dx = -R; dx <= R; dx += 1) {
        if (dx * dx + dy * dy > R * R + R * 0.6) continue;
        const ny = dy / R;
        const w = Math.sqrt(Math.max(0, 1 - ny * ny));
        // hemisfério sul: o lado aceso é o espelho do que se vê no norte
        const nx = -dx / R;
        const on = phase < 0.5 ? nx > w * c : nx < w * -c;
        ctx.fillStyle = on ? (dx < 0 && dy < 0 ? '#fffbe8' : '#f1ecd2') : rgba('#1c2338', 0.9 * dark);
        ctx.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
  }

  const scene: SwampScene = {
    resize(w, h) {
      W = Math.max(40, w);
      H = Math.max(24, h);
      rebuild();
    },
    setSwamp(s) {
      state.prince = s.prince;
      state.glint = s.glint;
      state.kissed = s.kissed;
      if (s.kissed) kissedLocal = true;
      if (!s.kissed && !kiss) kissedLocal = false;
      if (isPrince() && !frogs.some((f) => f.pad === throne() || f.hop?.to === throne())) {
        // o sapo mais perto vai para a folha do meio (o trono)
        const t = padPos(throne());
        const near = [...frogs].sort((a, b) => Math.abs(padPos(a.pad).x - t.x) - Math.abs(padPos(b.pad).x - t.x))[0];
        if (near) {
          if (opts.live) hopTo(near, throne(), performance.now());
          else near.pad = throne();
        }
      }
    },
    step(dt, now) {
      if (now - lastClock > 30000) {
        lastClock = now;
        const h = spHour();
        level = h >= 6.5 && h <= 17.5 ? 1 : h >= 18.5 || h <= 5.5 ? 0 : h < 12 ? smooth((h - 5.5) / 1) : 1 - smooth((h - 17.5) / 1);
        phase = moonPhase();
      }
      const night = level < 0.5;
      for (const f of frogs) {
        if (f.hop && now - f.hop.at > 650) {
          f.pad = f.hop.to;
          const p = padPos(f.pad);
          splashes.push({ x: p.x, y: p.y + 1, at: now });
          f.hop = null;
        }
        const prince = isPrince() && f.pad === throne() && !f.hop;
        const holding = f.pad === throne() && !f.hop && (prince || kiss !== null || now < throneStay);
        if (now > f.nextBlink) {
          f.blinkAt = now;
          f.nextBlink = now + 2200 + Math.random() * 4500;
        }
        if (now > f.nextCroak && !prince) {
          f.croakAt = now;
          f.nextCroak = now + (night ? 4000 : 9000) + Math.random() * 9000;
        }
        if (now > f.nextHop && !holding && !f.hop) {
          f.nextHop = now + 18000 + Math.random() * 30000;
          hopTo(f, freePad(f), now);
        }
        // à noite, às vezes a língua pega um vaga-lume que passou perto
        if (night && !f.hop && !f.tongue && !prince && Math.random() < dt * 0.00002) {
          const { x, y } = frogXY(f, now);
          const fly = flies.find((fl) => Math.abs(fl.x * W - x) < 14 && fl.y * H < y && y - fl.y * H < 14);
          if (fly) {
            f.tongue = { x: fly.x * W, y: fly.y * H, at: now };
            fly.y = 0.1 + Math.random() * 0.3;
            fly.x = Math.random();
          }
        }
        if (f.tongue && now - f.tongue.at > 220) f.tongue = null;
      }
      if (isPrince() && now > nextPucker) {
        puckerAt = now;
        nextPucker = now + 4000 + Math.random() * 2500;
      }
      if (state.glint && !isPrince() && now > nextGlint) {
        glintAt = now;
        nextGlint = now + 2500 + Math.random() * 4500;
      }
      // vaga-lumes: andam devagar e, com o sapo coroado, rodam em volta dele
      const pf = isPrince() ? princeFrog() : null;
      flies.forEach((fl, i) => {
        if (pf && i < 8) {
          const p = frogXY(pf, now);
          const ang = now * 0.0009 * fl.sp + (i / 8) * Math.PI * 2;
          const tx = (p.x + Math.cos(ang) * 11) / W;
          const ty = (p.y - 6 + Math.sin(ang) * 5) / H;
          fl.x += (tx - fl.x) * Math.min(1, dt * 0.002);
          fl.y += (ty - fl.y) * Math.min(1, dt * 0.002);
        } else {
          fl.x += Math.sin(now * 0.0004 * fl.sp + fl.ph) * dt * 0.000012;
          fl.y += Math.cos(now * 0.0005 * fl.sp + fl.ph * 2) * dt * 0.00001;
          fl.x = (fl.x + 1) % 1;
          fl.y = clamp(fl.y, 0.25, 0.95);
        }
      });
      if (!night && now > dragon.until) {
        dragon = { x: dragon.x, y: dragon.y, tx: 0.15 + Math.random() * 0.7, ty: 0.25 + Math.random() * 0.4, until: now + 1200 + Math.random() * 2500 };
      }
      dragon.x += (dragon.tx - dragon.x) * Math.min(1, dt * 0.004);
      dragon.y += (dragon.ty - dragon.y) * Math.min(1, dt * 0.004);
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.x += (s.vx * dt) / 1000;
        s.y += (s.vy * dt) / 1000;
        s.vy += dt * 0.03;
        if (now - s.at > 800) sparks.splice(i, 1);
      }
      if (kiss && kiss.ok === true && now - kiss.okAt > 1800) kiss = null;
      if (kiss && kiss.ok === false && now - kiss.okAt > 700) kiss = null;
    },
    draw(ctx, now) {
      if (!bg) return;
      // a luz: noite, entardecer ou dia (e a mistura nas viradas)
      if (level <= 0) ctx.drawImage(bg.night, 0, 0);
      else if (level >= 1) ctx.drawImage(bg.day, 0, 0);
      else if (level < 0.5) {
        ctx.drawImage(bg.night, 0, 0);
        ctx.globalAlpha = level * 2;
        ctx.drawImage(bg.dusk, 0, 0);
        ctx.globalAlpha = 1;
      } else {
        ctx.drawImage(bg.dusk, 0, 0);
        ctx.globalAlpha = (level - 0.5) * 2;
        ctx.drawImage(bg.day, 0, 0);
        ctx.globalAlpha = 1;
      }
      const night = level < 0.5;
      const dark = 1 - level;
      // estrelas e a lua de verdade
      if (dark > 0.3) {
        for (const s of stars) {
          const x = Math.round(s.fx * W);
          const y = Math.round(s.fy * (waterTop - 8));
          const tw = Math.sin(now * 0.002 + s.ph * 7) > 0.55;
          ctx.fillStyle = tw ? `rgba(255,250,230,${(0.9 * dark).toFixed(2)})` : `rgba(200,210,255,${(0.35 * dark).toFixed(2)})`;
          ctx.fillRect(x, y, 1, 1);
        }
        drawMoon(ctx, dark);
      }
      // musgo pendurado balançando
      const sil = night ? SIL.night : level < 1 ? SIL.dusk : SIL.day;
      ctx.fillStyle = sil.mossy;
      for (const m of moss) {
        for (let k = 0; k < m.len; k += 1) {
          ctx.fillRect(m.x + Math.round(Math.sin(now * 0.0012 + m.ph + k * 0.4) * (k / m.len) * 1.5), m.y + k, 1, 1);
        }
      }
      // reflexo da lua na água
      const lit = (1 - Math.cos(phase * Math.PI * 2)) / 2;
      if (dark > 0.4 && lit > 0.25) {
        const mx = Math.round(W * moonFx);
        for (let y = waterTop + 1; y < H; y += 1) {
          if ((y + Math.floor(now / 180)) % 3 === 0) continue;
          const w = 1 + ((y * 7 + Math.floor(now / 240)) % 3);
          const a = 0.5 * dark * lit * (1 - (y - waterTop) / (H - waterTop));
          ctx.fillStyle = `rgba(240,236,210,${a.toFixed(3)})`;
          ctx.fillRect(mx - Math.floor(w / 2) + Math.round(Math.sin(y * 1.3 + now * 0.003) * 1.5), y, w, 1);
        }
      }
      // ondinhas
      ctx.fillStyle = night ? 'rgba(160,180,210,0.18)' : 'rgba(230,240,225,0.25)';
      for (let i = 0; i < Math.max(6, W / 25); i += 1) {
        const x = Math.round(((i * 97 + now * 0.004 * (1 + (i % 3))) % (W + 20)) - 10);
        const y = waterTop + 2 + ((i * 13) % Math.max(4, H - waterTop - 3));
        ctx.fillRect(x, y, 3 + (i % 3), 1);
      }
      // brilho dourado no fundo do lago (a semana antes da noite)
      const tp = padPos(throne());
      if (state.glint && !isPrince()) {
        if (night) {
          ctx.fillStyle = 'rgba(244,196,84,0.35)';
          ctx.fillRect(tp.x + 2, tp.y + 3, 1, 1);
        }
        const g = now - glintAt;
        if (g < 360) sparkle(ctx, tp.x + 2, tp.y + 3, '#fff4c2', g < 180 ? 'rgba(244,196,84,0.9)' : 'rgba(244,196,84,0.45)', g < 180 ? 2 : 1);
      }
      // as folhas
      pads.forEach((p, i) => {
        const pos = padPos(i);
        const spr = padSprite(p.w, p.ph, night);
        const bob = Math.sin(now * 0.0015 + p.ph) > 0.6 ? 1 : 0;
        ctx.drawImage(spr, Math.round(pos.x - spr.width / 2), pos.y - Math.floor(spr.height / 2) + bob);
      });
      // a flor de lótus depois do beijo
      if (kissedLocal) {
        const grow = kiss ? clamp((now - kiss.okAt - 900) / 900, 0, 1) : 1;
        if (grow > 0) {
          const lotus = sprites().lotus;
          ctx.globalAlpha = grow;
          ctx.drawImage(lotus, tp.x + 3, tp.y - 4);
          ctx.globalAlpha = 1;
        }
      }
      for (let i = splashes.length - 1; i >= 0; i -= 1) {
        const s = splashes[i];
        const t = (now - s.at) / 700;
        if (t >= 1) {
          splashes.splice(i, 1);
          continue;
        }
        ring(ctx, s.x, s.y, 4 + t * 8, 1.5 + t * 2.5, `rgba(220,235,225,${(0.6 * (1 - t)).toFixed(2)})`);
      }
      // os sapos
      const spr = sprites();
      for (const f of frogs) {
        const { x, y, air } = frogXY(f, now);
        const fx = Math.round(x - 4);
        const fy = Math.round(y - 7);
        const prince = isPrince() && f.pad === throne() && !f.hop;
        const kissing = kiss && prince;
        let img = spr.frog;
        if (kissing || (prince && now - puckerAt < 900)) img = spr.kiss;
        else if (now - f.blinkAt < 140 || air) img = spr.blink;
        if (prince) {
          // a aura dourada, pulsando
          const pulse = 0.18 + 0.12 * Math.sin(now * 0.004);
          ctx.fillStyle = `rgba(244,196,84,${pulse.toFixed(3)})`;
          for (let a = 0; a < 20; a += 1) {
            const ang = (a / 20) * Math.PI * 2 + now * 0.0006;
            ctx.fillRect(Math.round(x + Math.cos(ang) * 8), Math.round(y - 4 + Math.sin(ang) * 6), 1, 1);
          }
        }
        ctx.drawImage(img, fx, fy);
        if (night && !prince) {
          ctx.fillStyle = 'rgba(7,11,24,0.28)';
          ctx.fillRect(fx, fy, 9, 8);
        }
        const croak = now - f.croakAt;
        if (croak < 900 && !air) {
          const k = croak < 150 || croak > 750 ? 0 : 1;
          if (k) ctx.drawImage(spr.sac, fx + 2, fy + 5);
        }
        if (f.tongue) {
          ctx.fillStyle = '#ff7aa8';
          const steps = 8;
          for (let i = 0; i <= steps; i += 1) ctx.fillRect(Math.round(lerp(x, f.tongue.x, i / steps)), Math.round(lerp(fy + 4, f.tongue.y, i / steps)), 1, 1);
        }
        // a coroa (no sapo coroado; no beijo ela sobe e vira a ficha)
        if (prince || (kiss && f.pad === throne())) {
          const k = kiss?.ok ? now - kiss.okAt : 0;
          if (!kiss?.ok || k < 500) {
            const lift = kiss?.ok ? Math.round(smooth(k / 500) * 6) : 0;
            ctx.drawImage(spr.crown, fx + 2, fy - 3 - lift);
          }
        }
      }
      // o coração do beijo
      if (kiss) {
        const pf2 = frogs.find((f) => f.pad === throne());
        if (pf2) {
          const { x, y } = frogXY(pf2, now);
          const t = (now - kiss.at) / 900;
          if (t < 1) {
            ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
            ctx.drawImage(spr.heart, Math.round(x - 2), Math.round(y - 14 - t * 6));
            ctx.globalAlpha = 1;
          }
        }
      }
      for (const s of sparks) {
        const t = (now - s.at) / 800;
        ctx.fillStyle = `rgba(255,228,140,${(1 - t).toFixed(2)})`;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      }
      for (let i = pops.length - 1; i >= 0; i -= 1) {
        const p = pops[i];
        const t = (now - p.at) / 1500;
        if (t < 0) continue;
        if (t >= 1) {
          pops.splice(i, 1);
          continue;
        }
        const chip = chipSprite('legend');
        const y = Math.round(p.y - smooth(t) * 12);
        ctx.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
        ctx.drawImage(chip, Math.round(p.x - 4), y);
        plusOne(ctx, p.x + 6, y + 2, '#fff4d6', '#1a1030');
        ctx.globalAlpha = 1;
      }
      // libélula de dia, vaga-lumes de noite
      if (level > 0.6) {
        const dx = Math.round(dragon.x * W);
        const dy = Math.round(dragon.y * H);
        ctx.fillStyle = '#2b8a8a';
        ctx.fillRect(dx - 2, dy, 5, 1);
        ctx.fillStyle = Math.floor(now / 60) % 2 ? 'rgba(230,250,255,0.75)' : 'rgba(230,250,255,0.35)';
        ctx.fillRect(dx - 1, dy - 1, 1, 1);
        ctx.fillRect(dx + 1, dy - 1, 1, 1);
      }
      if (dark > 0.35) {
        for (const fl of flies) {
          const on = Math.sin(now * 0.0021 * fl.sp + fl.ph * 9) > 0.25 - fl.on * 0.4 || isPrince();
          if (!on) continue;
          const x = Math.round(fl.x * W);
          const y = Math.round(fl.y * H);
          ctx.fillStyle = `rgba(160,220,80,${(0.35 * dark).toFixed(2)})`;
          ctx.fillRect(x - 1, y, 3, 1);
          ctx.fillRect(x, y - 1, 1, 3);
          ctx.fillStyle = `rgba(242,255,150,${dark.toFixed(2)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // os juncos da frente
      ctx.fillStyle = night ? '#0a120c' : level < 1 ? '#1d1a22' : '#3e5a3a';
      for (const rd of reeds) {
        const x0 = Math.round(rd.fx * W);
        const h = Math.round(H * rd.h + 6);
        for (let y = 0; y < h; y += 1) {
          const sway = Math.round(Math.sin(now * 0.0011 + rd.ph) * (y / h) * 1.5);
          ctx.fillRect(x0 + sway, H - y, 1, 1);
          if (y > h * 0.4) ctx.fillRect(x0 + sway + Math.round((y - h * 0.4) * 0.35) + 1, H - y, 1, 1);
        }
        const topSway = Math.round(Math.sin(now * 0.0011 + rd.ph) * 1.5);
        ctx.fillStyle = night ? '#1a120a' : '#5a3a1e';
        ctx.fillRect(x0 + topSway - 1, H - h - 4, 2, 4);
        ctx.fillStyle = night ? '#0a120c' : level < 1 ? '#1d1a22' : '#3e5a3a';
      }
      // a névoa passando por cima da água
      ctx.fillStyle = night ? 'rgba(180,200,210,0.07)' : 'rgba(240,245,235,0.14)';
      for (let band = 0; band < 2; band += 1) {
        const y0 = waterTop - 2 + band * 5;
        for (let x = 0; x < W; x += 1) {
          const v = Math.sin(x * 0.045 + now * 0.00018 * (band + 1) + band * 2) + Math.sin(x * 0.11 - now * 0.00025);
          if (v > 0.4) ctx.fillRect(x, y0 + (v > 1.2 ? 1 : 0), 1, 2);
        }
      }
    },
    targets(): LiveTarget[] {
      if (!opts.live || !isPrince() || kiss) return [];
      const f = princeFrog();
      if (!f) return [];
      const { x, y } = frogXY(f, performance.now());
      return [{ id: 'prince', x: x - 9, y: y - 14, w: 18, h: 17 }];
    },
    tap(x, y, now) {
      splashes.push({ x, y: Math.max(y, waterTop + 1), at: now });
      for (const f of frogs) {
        if (f.hop || (f.pad === throne() && (isPrince() || kiss !== null || now < throneStay))) continue;
        const p = frogXY(f, now);
        if (Math.hypot(p.x - x, p.y - 4 - y) < 12) hopTo(f, freePad(f), now);
      }
    },
    begin(_id, now) {
      if (!isPrince()) return;
      kiss = { at: now, ok: null, okAt: 0 };
    },
    finish(_id, ok, now) {
      if (!kiss) return;
      kiss.ok = ok;
      kiss.okAt = now;
      if (ok) {
        const t = padPos(throne());
        throneStay = now + 9000;
        kissedLocal = true;
        state.prince = false;
        for (let i = 0; i < 14; i += 1) {
          const ang = (i / 14) * Math.PI * 2;
          sparks.push({ x: t.x, y: t.y - 9, vx: Math.cos(ang) * 22, vy: Math.sin(ang) * 16 - 8, at: now });
        }
        pops.push({ x: t.x, y: t.y - 14, at: now + 450 });
      }
    },
  };

  return scene;
}
