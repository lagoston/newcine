import { registerPopArt } from './festArtSlot';
import { faceX, faceY, pokeFrame, type Ctx } from './pixel';
import type { ItemEnv, Kit } from './studio';

// Os móveis da Pipoqueira no estúdio (11/12/2026): o aquário e o robô pipoqueiro.
//
// Pedido do Bruno (10/12/2026): "ela vende o aquário para o usuário, item de
// estúdio", "um convite de amigo que adiciona o item robô pipoqueiro" e "O
// aquário item e banner devem refletir a realidade do aquário do usuário".
//
// O aquário do estúdio mostra os peixes que a pessoa tem de verdade (as cores
// de cada espécie, até oito), os enfeites e o limo do vidro por limpar; quem
// morreu de fome boia em cima. O robô é um brinquedo de lata dos anos 30 com a
// barriga de saquinho de pipoca.
//
// Este arquivo só baixa para quem tem um dos dois (festArtSlot.ts → popArt()).

export const FISHTANK = { w: 1.4, d: 0.7, h: 22 };
export const ROBOT = { w: 0.6, d: 0.6, h: 18 };

const WOOD = '#5B3B22';
const WATER = '#2F86C8';
const DEEP = '#1C5F96';
const SAND = '#D9C08A';
const RIM = '#102A40';
const STAND = 8;
const GLASS = 12;

// as duas cores de cada espécie (o corpo e o detalhe), em três pontos
const TONE: Record<string, [string, string]> = {
  clown: ['#F2741F', '#FBF5EA'],
  gold: ['#F79A1C', '#FFD98A'],
  flounder: ['#B08A52', '#6E5330'],
  flying: ['#8FB8EE', '#3F6FD6'],
  tang: ['#2F63E8', '#FFD23A'],
  betta: ['#B01C48', '#7A3FE0'],
  angel: ['#DFE6EA', '#20242C'],
  piranha: ['#93A1AB', '#D8402C'],
  catfish: ['#63744C', '#D6D2B0'],
  wrasse: ['#49B6FF', '#0D1626'],
  marlin: ['#2343A0', '#E6EEF7'],
  angler: ['#3B2A3C', '#FFF6A0'],
  shark: ['#75838F', '#F4F7F9'],
  orca: ['#14161C', '#F6F8FA'],
  whale: ['#5B6C80', '#8496AB'],
};
// o enfeite, em silhueta de poucos pontos no fundo do vidro: [u, largura, altura, cor]
const DECOR: Record<string, [number, number, number, string]> = {
  'decor-galleon': [1, 5, 4, '#2E1C10'],
  'decor-trident': [7, 1, 5, '#E8B33C'],
  'decor-columns': [9, 2, 5, '#B4C0C8'],
  'decor-clam': [12, 2, 1, '#C98AD8'],
  'decor-helmet': [14, 2, 2, '#C98A3C'],
  'decor-anchor': [0, 1, 3, '#5D6B78'],
};

function drawFishtank(k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv, tick: number, still: boolean, whole: boolean) {
  const { w, d } = FISHTANK;
  const pop = env.world.pop;
  const dirty = pop?.dirty ?? 0;
  const water = dirty > 1 ? k.mix(WATER, '#4F8A44', 0.45) : dirty ? k.mix(WATER, '#4F8A44', 0.2) : WATER;
  const deep = dirty > 1 ? k.mix(DEEP, '#3F7A2C', 0.45) : dirty ? k.mix(DEEP, '#3F7A2C', 0.2) : DEEP;
  const front = k.iso(x, y + d, 0);
  const width = Math.round(w * 12);
  if (whole) {
    // o móvel de madeira, com as duas portinhas
    k.box(ctx, x, y, 0, w, d, STAND, WOOD);
    faceY(ctx, front, 1, 1, width - 2, STAND - 2, k.dark(WOOD, 0.3));
    faceY(ctx, front, width >> 1, 1, 1, STAND - 2, WOOD);
    faceY(ctx, front, (width >> 1) - 2, 3, 1, 1, '#E8B33C');
    faceY(ctx, front, (width >> 1) + 2, 3, 1, 1, '#E8B33C');
    // o vidro, com a água até quase a borda
    k.box(ctx, x + 0.03, y + 0.03, STAND, w - 0.06, d - 0.06, GLASS, water);
    const side = k.iso(x + w - 0.03, y + 0.03, STAND);
    const depth = Math.round((d - 0.06) * 12);
    faceX(ctx, side, 0, 0, depth, GLASS, deep);
    faceX(ctx, side, 0, GLASS - 2, depth, 1, '#BFE9FF');
    faceX(ctx, side, 0, 0, depth, 2, k.dark(SAND, 0.15));
    faceX(ctx, side, 0, 0, 1, GLASS, RIM);
  }
  // a face da frente inteira, a cada quadro (apaga os peixes de antes)
  const glass = k.iso(x + 0.03, y + d - 0.03, STAND);
  const span = Math.round((w - 0.06) * 12);
  faceY(ctx, glass, 0, 0, span, GLASS, water);
  faceY(ctx, glass, 0, GLASS - 2, span, 1, '#BFE9FF');
  faceY(ctx, glass, 0, 0, span, 2, SAND);
  for (const id of pop?.decor ?? []) {
    const art = DECOR[id];
    if (art) faceY(ctx, glass, 1 + art[0], 1, art[1], art[2], art[3]);
  }
  // os peixes de verdade: cada um na sua altura, indo e voltando
  const fish = pop?.fish ?? [];
  const room = span - 5;
  fish.slice(0, 8).forEach((sp, i) => {
    const [body, mark] = TONE[sp] ?? TONE.gold;
    const speed = 0.05 + ((i * 7) % 5) * 0.012;
    const phase = still ? i * 1.7 : tick * speed + i * 1.7;
    const lap = phase % 2;
    const going = lap < 1;
    const u = 1 + Math.round((going ? lap : 2 - lap) * room);
    const v = 3 + ((i * 3) % (GLASS - 6));
    faceY(ctx, glass, u + (going ? 1 : 0), v, 2, 1, body);
    faceY(ctx, glass, u + (going ? 0 : 2), v, 1, 1, mark);
  });
  // quem morreu boia de lado, na linha d'água
  for (let i = 0; i < Math.min(3, pop?.dead ?? 0); i += 1) faceY(ctx, glass, 3 + i * 5, GLASS - 3, 3, 1, '#C9CFD6');
  // o limo
  if (dirty) {
    for (let i = 0; i < (dirty > 1 ? 9 : 4); i += 1) faceY(ctx, glass, (i * 5 + 2) % span, 2 + ((i * 7) % (GLASS - 4)), 1, 1, '#3F7A2C');
  }
  // as quinas do vidro e a tampa
  faceY(ctx, glass, 0, 0, 1, GLASS, RIM);
  faceY(ctx, glass, span - 1, 0, 1, GLASS, RIM);
  faceY(ctx, glass, 0, GLASS - 1, span, 1, RIM);
  // tocado: uma fileira de bolhas sobe
  const poke = pokeFrame('fishtank');
  if (poke >= 0 && poke < 12) {
    for (let i = 0; i < 3; i += 1) faceY(ctx, glass, 3 + i * 5, 2 + ((poke + i * 3) % (GLASS - 4)), 1, 1, '#E8F8FF');
  }
}

const TIN = '#C9CDD6';
const TIN_DARK = '#7B8090';
const RED = '#C8202F';
const CREAM = '#F6E7A8';
const BULB = '#F4C454';
const PAPER = '#FFF8E0';

function drawRobot(k: Kit, ctx: Ctx, x: number, y: number, tick: number, still: boolean, whole: boolean) {
  const { w, d } = ROBOT;
  const poke = pokeFrame('robot');
  const hop = poke >= 0 && poke < 8 && poke % 4 < 2 ? 1 : 0;
  if (whole) {
    // os pés
    k.box(ctx, x + 0.08, y + 0.2, 0, 0.16, 0.24, 2, TIN_DARK);
    k.box(ctx, x + 0.36, y + 0.2, 0, 0.16, 0.24, 2, TIN_DARK);
    // a barriga: um saquinho de pipoca, de listras
    k.box(ctx, x + 0.05, y + 0.1, 2, w - 0.1, d - 0.2, 8, CREAM);
    const belly = k.iso(x + 0.05, y + d - 0.1, 2);
    const span = Math.round((w - 0.1) * 12);
    for (let u = 0; u < span; u += 2) faceY(ctx, belly, u, 0, 1, 8, RED);
    faceY(ctx, belly, 0, 7, span, 1, TIN_DARK);
    // os braços de mangueira, com as luvas
    k.px(ctx, belly[0] - 2, belly[1] - 6, '#1B1420', 2, 1);
    k.px(ctx, belly[0] - 3, belly[1] - 5, '#F3EAD3', 2, 2);
    k.px(ctx, belly[0] + span + 2, belly[1] + (span >> 1) - 7, '#1B1420', 2, 1);
    k.px(ctx, belly[0] + span + 3, belly[1] + (span >> 1) - 6, '#F3EAD3', 2, 2);
    // a cabeça de lata
    k.box(ctx, x + 0.1, y + 0.14, 10, w - 0.2, d - 0.28, 5, TIN);
    // 11/12/2026 (Bruno: o robô "vestido de pipoqueiro"): o chapéu de papel
    // de vendedor de pipoca, listrado, com a faixa vermelha embaixo
    k.box(ctx, x + 0.13, y + 0.17, 15, w - 0.26, d - 0.34, 3, PAPER);
    const cap = k.iso(x + 0.13, y + d - 0.17, 15);
    const capW = Math.round((w - 0.26) * 12);
    faceY(ctx, cap, 0, 0, capW, 1, RED);
    for (let u = 1; u < capW; u += 3) faceY(ctx, cap, u, 1, 1, 2, RED);
  }
  // o rosto (a cada quadro: pisca) e a antena
  const face = k.iso(x + 0.1, y + d - 0.14, 10);
  const head = Math.round((w - 0.2) * 12);
  faceY(ctx, face, 0, 0, head, 5, TIN);
  const blink = !still && tick % 40 < 2;
  faceY(ctx, face, 1, 2, 1, blink ? 1 : 2, '#1B1420');
  faceY(ctx, face, head - 2, 2, 1, blink ? 1 : 2, '#1B1420');
  faceY(ctx, face, 1, 0, head - 2, 1, TIN_DARK);
  // a antena sai do chapéu
  const tip = k.iso(x + w / 2, y + d / 2, 18);
  k.px(ctx, tip[0], tip[1] - 2 - hop, TIN_DARK, 1, 3);
  const lit = still || tick % 16 < 8 || hop;
  k.px(ctx, tip[0] - 1, tip[1] - 4 - hop, lit ? BULB : '#8A6A22', 3, 2);
  // tocado (ou de tempos em tempos): uma pipoca pula da cabeça
  const pop = hop ? poke : !still && tick % 60 < 8 ? tick % 60 : -1;
  if (pop >= 0) k.px(ctx, tip[0] + 2 + (pop >> 1), tip[1] - 5 - (pop < 4 ? pop : 8 - pop), '#FFF8E0', 2, 2);
}

registerPopArt({
  draw: (id, k, ctx, x, y, env) => (id === 'fishtank' ? drawFishtank(k, ctx, x, y, env, 0, true, true) : drawRobot(k, ctx, x, y, 0, true, true)),
  paint: (id, k, ctx, x, y, env, tick, still) => {
    if (still) return;
    if (id === 'fishtank') drawFishtank(k, ctx, x, y, env, tick, false, false);
    else drawRobot(k, ctx, x, y, tick, false, false);
  },
});
