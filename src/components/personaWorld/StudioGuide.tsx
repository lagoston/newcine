import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, ChevronRight, Delete, X } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { MOOD_BY_LETTER, showCode, showLetter } from '../../lib/moods';
import { mapPersonaEntry, personaText, PERSONA_THRESHOLD, type PersonaEntry } from '../../lib/persona';
import { FURNITURE, LEVEL_AT, LETTERS, MAX_LEVEL, worldState, type PersonaWorld, type WorldState } from '../../lib/personaWorld';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL } from '../../lib/oracleTheme';
import PersonasModal from '../PersonasModal';
import { LayerScope, useLayerEntry } from '../../overlays';
import { PersonaCard } from '../PersonaBits';
import { drawLarva, drawMoth, drawRoom, filmTones, GOLD, mothSpec, NO_IMAGES, paintFrame, roomSize, studioSpots, type FilmSize, type MothSpec } from './draw';
import { LEVEL_ITEMS, MOVABLE, NO_EXTRAS, type ItemId, type StudioExtras } from './studio';
import { TRAIL_PAGES, furnitureName } from './levelNames';
import '../../styles/studioGuide.css';

// O guia do estúdio: o livro da estante.
//
// 14/11/2026 (tarde): nasceu como "o livro da mariposa", um livro de contos
// ("Era uma vez…") que contava a história de quem olhava, pedido pelo Bruno
// com o livro que abre o filme Shrek como referência (do filme veio só a
// ideia do livro que abre e vira as páginas; nada dele aparece aqui).
//
// 14/11/2026 (noite), correção do Bruno: "o conteúdo desse livro será adaptado
// inteiro, deixando de ser um livro de conto de fadas […] e sendo um livro
// informativo muito mais prático, mostrando as evoluções possíveis do estúdio,
// com os objetos que podem ser ganhos, mostrando como funcionam as prateleiras
// do usuário dentro do estúdio com uma legenda para as 'capas de pixel'
// douradas […] representando 10 filmes; depois disso […] 'O estúdio guarda
// tudo o que foi avaliado: 266 títulos.' e seu gráfico, que ficavam na extinta
// aba 'sempre'". E as personalidades saem do botão do modal e passam a ser
// "parte do conteúdo do livro".
//
// Então o livro continua sendo um livro (a capa, a folha que vira), mas por
// dentro é um manual, como o que vinha na caixa de um jogo: quadros de itens
// com o desenho de cada um, tabelas e frases curtas. Seis aberturas:
//   1. As evoluções: do ovo ao nível 10, quantos títulos cada nível pede e o
//      objeto que chega, com onde a pessoa está.
//   2. Os lugares do chão e os bichinhos (como arrumar o estúdio; o sapo, a
//      raposa e a cobra, com quanto falta para cada um) e os objetos do
//      estúdio (o que cada um abre e o que se conquista). Até 15/11/2026 à
//      tarde a página da esquerda era "A conta da asa" (a envergadura), que
//      o Bruno mandou tirar: "não dá nem para entender o que é aquilo".
//   3. As prateleiras (a estante de perto e a legenda das latas) e "O estúdio
//      guarda tudo o que foi avaliado", com o gráfico das nove prateleiras.
//   4. As três letras (como o código nasce e muda) e o começo das 84
//      personalidades.
//   5 a 7. O resto das 84 personalidades. Tocar numa abre a ficha dela.
//
// Os desenhos não são imagens prontas: são recortes do estúdio de quem é o
// livro, desenhado como ele fica em cada nível. Para destacar o objeto que
// chega, a sala é desenhada duas vezes (com e sem o nível) e comparada: o que
// mudou fica aceso, o resto na penumbra.
//
// No computador o livro abre em duas páginas e a folha vira em 3D em volta da
// lombada. No celular é uma página por vez e a folha vira para a esquerda. Com
// "reduzir movimento" nada gira e o livro não abre sozinho.
//
// 14/11/2026 (noite), mais duas correções do Bruno:
//   • "O guia do estúdio deve ter um botão de fechar, atualmente não tem como
//     sair dele." O X existia, mas era um círculo apagado no alto da tela e,
//     no celular com o site instalado (ou no app), ficava embaixo da barra do
//     relógio e da bateria: não dava para tocar. Agora o topo respeita essa
//     barra (safe-area), o botão diz "Fechar" com todas as letras e tocar fora
//     do livro também fecha.
//   • "As 84 personas dentro do livro devem aparecer com a foto dos
//     personagens, e não um amontoado de 3 letras." Cada personalidade virou o
//     retrato do personagem (o mesmo cartão da ficha, PersonaCard), com o
//     código por cima da foto e o título embaixo. Cabem 12 por página (eram
//     18 blocos de letras), e o livro ganhou uma abertura: sete no total.
//
// 17/11/2026: "Os móveis dos humores" ganharam a terceira abertura (oito no
// total): os sete móveis, com o desenho de cada um, a tag que traz cada um e
// quanto falta. Pedido do Bruno ao escolher os móveis, preocupado com quem
// ainda não tem nenhum ("pouquíssimos usuário tem sequer uma tag dessas"):
// assim todo mundo vê o que pode ganhar.
//
// 28/11/2026: as fotos do livro deixaram de ser tiradas da sala ARRUMADA.
// Pedido do Bruno: "As 'fotos' dos itens do estúdio dentro do guia estão
// bugados quando o estúdio é arrumado, investigue e corrija." O que acontecia:
//   • a foto de um objeto (a mesa, o portal, a raposa, a cobra) era um recorte
//     da sala de hoje no lugar onde ele estava. Guardado no inventário, ele não
//     estava em lugar nenhum e a foto virava um recorte qualquer do chão (os
//     quatro mostravam a mesma coisa); fora do lugar de costume, saía com o
//     vizinho na frente;
//   • a foto de um nível é "a sala com ele menos a sala sem ele". Com objetos
//     trocados de lugar (ou só com móveis de humor e bichinhos disputando os
//     lugares), a chegada de um móvel empurrava outro, a diferença pegava os
//     dois e o recorte caía no meio do caminho, sem nenhum deles; guardado,
//     não havia diferença e sobrava um pedaço de chão vazio.
// Agora cada foto sai de uma "sala de catálogo" (catalogRoom): o mesmo estúdio
// da pessoa (as cores, o nível, as prateleiras), com cada coisa no lugar de
// costume, sem giro, e só o que a foto precisa mostrar na sala. A foto de um
// objeto é a mesma com a sala arrumada de qualquer jeito.
//
// 30/11/2026: o livro foi enxugado. Pedido do Bruno: "O Guia do Estúdio está
// com o design muito bugado, ele é um livro horizontal que além de passar
// páginas para o lado esta possibilitando 'scrollar' as páginas para baixo, o
// que não faz muito sentido, então precisamos enxutar as informações dele
// para cabe tudo e não ficar muitas páginas, não precisamos da página objetos
// por exemplo, que revela itens como o clube do terror, precisamos apenas dos
// itens básicos da evolução do estúdio, (inclusive está faltando a mesa de
// poker no nível 2 junto com a cadeira). Quanto as prateleiras e suas
// legendas, vamos remover a lata em questão de terminologia, mas mantendo o
// design, são filmes, e também trocar a cor dourada para indicar dezenas e
// centenas, vamos apenas utilizar a mesma tonalidade da prateleira acentuando
// com cores claras e escuras. Na parte das personalidades vamos apenas
// apresentar um teclado com as 9 prateleiras para o usuário digitar e
// pesquisar a persona que pode aparecer na página ao lado por exemplo."
//
// O que o livro é agora (tudo o que está acima descreve as versões de antes):
//   • NENHUMA página rola. Cada página é uma folha de tamanho fixo e o
//     conteúdo foi escrito para caber nela. Se mesmo assim não couber (uma
//     tela muito baixa, a letra do aparelho aumentada), a folha encolhe o
//     conteúdo por igual até caber (Paper). Só se vira a página, para o lado.
//   • Seis páginas no computador (três aberturas) e cinco no celular:
//       1. As evoluções: onde a pessoa está, o ovo, a lagarta e o nível 1.
//       2. Do nível 2 ao 10: o que cada nível pede e traz. O nível 2 traz a
//          poltrona e a mesa de pôquer.
//       3. As prateleiras: a estante de perto e a legenda (1, 10 e 100
//          filmes, nos tons da própria prateleira; draw.ts, filmTones).
//       4. O que o estúdio guarda: o gráfico das nove prateleiras.
//       5. As personalidades: um teclado com as nove prateleiras. A pessoa
//          toca em três e vê de quem é aquele código.
//       6. (só no computador) a personalidade encontrada, na página ao lado.
//          No celular ela aparece na própria página 5, embaixo do teclado.
//   • Saíram: os lugares do chão e os bichinhos, "Os objetos" (a máquina, o
//     guia, o Clube do Terror), os móveis dos humores, "As três letras" e as
//     páginas com os 84 retratos.
//   • A mesa de pôquer no nível 2: no livro ela chega com a poltrona, como o
//     Bruno pediu. No estúdio de verdade ela continua aparecendo desde o
//     começo para quem tem o pôquer liberado (é a única porta do Pôster
//     Poker; em 30/11, 17 contas de gente tinham menos de 50 títulos).
//     (01/12: o Bruno confirmou, "vamos manter a mesa de poker desde o inicio".)
//
// 01/12/2026: o desenho foi refeito. Bruno: "O Guia do estúdio ficou com um
// design porco., página 1 para em 3 fases da evolução em lista, derrepente
// metade da folha em branco, seguimos para a outra e por razão nenhuma o
// formato de lista é trocado para dois itens lado a lado, para a legenda dos
// itens na prateleira remova o 'tampa dourada' para notas 9 e 10 [...] 'O que
// o estúdio guarda' é uma página irrelevante para o estúdio. A Única parte
// funcional foi a das personalidades para achar elas, porém falta ainda nas
// personalidades constar não apenas uma sigla possivel como 'XML', mas todas
// as possiveis [...] As páginas do livro não tem nenhuma textura, a leitura
// não é instigante como uma guia prático intuitivo resposivo para o usuário
// sentir a evolução do estudio".
//
// O que vale agora (por cima da lista de 30/11, acima):
//   • O papel tem textura (grão, reticulado de pixel, manchas, moldura com
//     cantoneiras) e cada página abre com o ladrilho do capítulo. O estilo
//     está em styles/studioGuide.css (classes sg-).
//   • Três capítulos, com abas presas no alto do livro para ir direto a cada
//     um: Evoluções, Prateleiras, Personalidades.
//   • As evoluções são UMA trilha de doze passos no mesmo formato, seis por
//     página, que repartem a altura da folha (nenhuma página fica pela metade).
//     O trilho enche até onde a pessoa está e o passo de hoje traz a barra do
//     que falta.
//   • As prateleiras: a estante de perto (página 3) e "Como ler a estante"
//     (página 4): 1, 10 e 100 filmes, um exemplo de conta e as nove letras.
//     Saiu a tampa dourada (a cor só diz quantos são) e saiu "O que o estúdio
//     guarda".
//   • As personalidades: o teclado de antes e, na personalidade encontrada, as
//     seis siglas possíveis dela.

// as tintas sobre o papel (todas com contraste de leitura sobre o creme)
const INK_SOFT = '#5B4F6E';
const GOLD_INK = '#9A6A12';
const HERE = '#B5179E';
const PAST = '#256B41';
const LEATHER = '#2B1A4A';
const DARK = '#1C1433';
const SHADE: [number, number, number] = [13, 9, 25];

// ---------------------------------------------------------------------------
// O desenho
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const canvasOf = (w: number, h: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

// um estúdio sem nada avaliado
const EMPTY: PersonaWorld = {
  persona: null,
  rated: 0,
  out: 0,
  counted: 0,
  window: [],
  recent: {},
  first: [],
  eyes: [],
  last: [],
  best: {},
  molts: [],
  tags: [],
  favPosters: [],
  layout: {},
  stored: [],
  turn: {},
  oracle: { bogart: 0, fincher: 0, cypher: 0 },
  picks: {},
  items: [],
  pets: { frog: null, fox: null, snake: null },
};

interface GuideData {
  world: PersonaWorld;
  st: WorldState;
  // a mariposa de quem é o livro (null = ainda sem Persona: uma mariposa sem cor)
  spec: MothSpec | null;
  // a lagarta: a da pessoa, se ela ainda é lagarta; senão, uma de exemplo com os humores dela
  larvaWorld: PersonaWorld;
  extras: StudioExtras;
}

function guideData(world: PersonaWorld, st: WorldState, extras: StudioExtras): GuideData {
  const alive = st.rank.filter((letter) => st.films[letter] > 0);
  const pool = alive.length >= 3 ? alive : ['M', 'A', 'C', 'Z', 'R', 'F', 'L', 'P', 'X'];
  const sample = [0, 1, 0, 2, 1, 0, 3, 2, 0, 1].map((index) => pool[index % pool.length]);
  return {
    world,
    st,
    spec: mothSpec(st, world),
    larvaWorld: st.stage === 1 && world.first.length > 0 ? world : { ...EMPTY, rated: 10, counted: 10, first: sample },
    extras,
  };
}

// A sala de catálogo (28/11/2026; ver o cabeçalho): tudo no lugar de costume,
// sem giro, e fora da sala tudo o que pode ser guardado, menos `keep`. (A
// máquina do Jackpot e a estante do guia não vão para o inventário: ficam, nos
// lugares de costume delas, encostadas na parede do fundo.)
const catalogRoom = (world: PersonaWorld, keep: readonly ItemId[] = []): PersonaWorld => ({
  ...world,
  layout: {},
  turn: {},
  stored: MOVABLE.filter((id) => !keep.includes(id)),
});
// 11/12/2026: do nível 9 em diante a sala é a do estúdio maior (draw.ts)
const roomOf = (st: WorldState, world: PersonaWorld, extras: StudioExtras): HTMLCanvasElement => {
  const { w: RW, h: RH } = roomSize(st);
  const canvas = canvasOf(RW, RH);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) drawRoom(ctx, st, world, NO_IMAGES, extras);
  return canvas;
};

// Recorta um pedaço da sala em volta de um ponto. Com `lit` (o que acendeu),
// o resto fica na penumbra, com um halo curto em volta do que acendeu.
function crop(source: HTMLCanvasElement, cx: number, cy: number, w: number, h: number, lit?: Uint8Array): HTMLCanvasElement {
  const RW = source.width;
  const RH = source.height;
  const x0 = clamp(Math.round(cx - w / 2), 0, RW - w);
  const y0 = clamp(Math.round(cy - h / 2), 0, RH - h);
  const out = canvasOf(w, h);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.fillStyle = `rgb(${SHADE.join(',')})`;
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, x0, y0, w, h, 0, 0, w, h);
  if (!lit) return out;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const isLit = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && lit[(y0 + y) * RW + x0 + x] === 1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (isLit(x, y)) continue;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy += 1) for (let dx = -2; dx <= 2 && !near; dx += 1) near = isLit(x + dx, y + dy);
      const shade = near ? 0.22 : 0.5;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) d[i + c] = Math.round(d[i + c] + (SHADE[c] - d[i + c]) * shade);
    }
  }
  ctx.putImageData(image, 0, 0);
  return out;
}

// O que mudou entre duas salas (o objeto que chegou) e o meio do que mudou.
function whatChanged(now: HTMLCanvasElement, before: HTMLCanvasElement): { lit: Uint8Array; cx: number; cy: number } | null {
  const RW = now.width;
  const RH = now.height;
  const a = now.getContext('2d')?.getImageData(0, 0, RW, RH).data;
  const b = before.getContext('2d')?.getImageData(0, 0, RW, RH).data;
  if (!a || !b) return null;
  const lit = new Uint8Array(RW * RH);
  let x0 = RW;
  let y0 = RH;
  let x1 = -1;
  let y1 = -1;
  for (let p = 0, i = 0; p < RW * RH; p += 1, i += 4) {
    if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]) continue;
    lit[p] = 1;
    const x = p % RW;
    const y = (p / RW) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  return { lit, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// O quadrinho de cada passo da evolução: 32 × 22 pixels do estúdio, o mesmo
// para os doze passos (01/12/2026: um formato só) e para a mesa de pôquer, ao
// lado da poltrona do nível 2.
const STEP = { w: 32, h: 22 };
// quantos passos da trilha de evoluções cabem numa página
const TRAIL = 8;
// As duas fotos do nível 2 (a poltrona e a mesa) são mais estreitas, para as
// duas caberem numa linha com a mesma altura das outras (chaves "3:n" e "table:n").
const NARROW = 24;
// A estante de perto.
const SHELVES = { w: 78, h: 80 };

// Os desenhos do livro, feitos uma vez cada (na primeira vez em que a página aparece).
function makeArt(data: GuideData): (key: string) => HTMLCanvasElement {
  const made = new Map<string, HTMLCanvasElement>();
  // a sala de cada nível, só com os móveis que os níveis trazem (feita uma vez:
  // a foto do nível N usa a do N e a do N − 1)
  let levels: PersonaWorld | null = null;
  const levelRooms = new Map<number, HTMLCanvasElement>();
  const levelRoom = (stage: number): HTMLCanvasElement => {
    const hit = levelRooms.get(stage);
    if (hit) return hit;
    levels = levels ?? catalogRoom(data.world, LEVEL_ITEMS);
    const room = roomOf({ ...data.st, stage }, levels, data.extras);
    levelRooms.set(stage, room);
    return room;
  };
  const build = (key: string): HTMLCanvasElement => {
    const { world, st, extras } = data;
    if (key === 'egg' || key === 'larva') {
      // a criatura sozinha, num quadrinho escuro
      const out = canvasOf(STEP.w, STEP.h);
      const ctx = out.getContext('2d');
      if (!ctx) return out;
      ctx.fillStyle = `rgb(${SHADE.join(',')})`;
      ctx.fillRect(0, 0, STEP.w, STEP.h);
      if (key === 'egg') drawLarva(ctx, STEP.w / 2, STEP.h / 2, 3, EMPTY);
      else drawLarva(ctx, STEP.w / 2, STEP.h / 2 - 2, 1, data.larvaWorld);
      return out;
    }
    // a estante dos filmes, sem nenhum objeto que a pessoa tenha posto na frente
    // (e sem a máquina do Jackpot, que mora na frente do canto de baixo da estante)
    // no estúdio maior a sala toda anda para a direita na cena (shift)
    const shift = roomSize(st).cx - roomSize({ stage: 0 }).cx;
    if (key === 'shelves') return crop(roomOf(st, catalogRoom(world), { ...extras, jackpot: 'off' }), 112 + shift, 50, SHELVES.w, SHELVES.h);
    // a largura do recorte: ":n" no fim da chave pede o estreito
    const wide = key.endsWith(':n') ? NARROW : STEP.w;
    const base = key.replace(/:n$/, '');
    if (base === 'table') {
      // A mesa de pôquer (30/11/2026: a foto que acompanha a poltrona no nível
      // 2), recortada da sala de catálogo com as luzes acesas (um quadro parado
      // da cena). Aparece mesmo para quem olha sem o pôquer liberado: é o guia.
      // Veste o conjunto de cartas do dono, como no estúdio.
      const full: StudioExtras = { ...extras, poker: true };
      const shown = catalogRoom(world, ['table']);
      const scene = canvasOf(roomSize(st).w, roomSize(st).h);
      const ctx = scene.getContext('2d', { willReadFrequently: true });
      if (ctx) paintFrame(ctx, roomOf(st, shown, full), st, shown, data.spec, 0, true, full);
      const spot = studioSpots(shown, st, full).find((entry) => entry.kind === 'poker');
      return spot ? crop(scene, spot.x + spot.w / 2, spot.y + spot.h / 2 - 1, wide, STEP.h) : crop(scene, 120 + shift, 100, wide, STEP.h);
    }
    // um nível: a sala com ele e sem ele; o objeto que chegou fica aceso
    const stage = Number(base);
    const now = levelRoom(stage);
    const before = levelRoom(stage - 1);
    if (before.width !== now.width) {
      // 11/12/2026: o estúdio maior. A sala de antes, posta no mesmo canto de
      // trás da sala nova, acende o que ela ganhou (o chão e a parede novos);
      // o quadrinho é a sala inteira em miniatura, com a parte de antes na
      // penumbra (um recorte não mostraria que ela cresceu).
      const small = canvasOf(now.width, now.height);
      small.getContext('2d')?.drawImage(before, roomSize({ stage }).cx - roomSize({ stage: stage - 1 }).cx, 0);
      const grown = whatChanged(now, small);
      const whole = crop(now, now.width / 2, now.height / 2, now.width, now.height, grown?.lit);
      const out = canvasOf(wide, STEP.h);
      const ctx = out.getContext('2d');
      if (!ctx) return out;
      ctx.fillStyle = `rgb(${SHADE.join(',')})`;
      ctx.fillRect(0, 0, wide, STEP.h);
      const k = Math.min(wide / whole.width, STEP.h / whole.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(whole, Math.round((wide - whole.width * k) / 2), Math.round((STEP.h - whole.height * k) / 2), Math.round(whole.width * k), Math.round(whole.height * k));
      return out;
    }
    const changed = whatChanged(now, before);
    return changed ? crop(now, changed.cx, changed.cy, wide, STEP.h, changed.lit) : crop(now, 72 + shift, 80, wide, STEP.h);
  };
  return (key) => {
    const hit = made.get(key);
    if (hit) return hit;
    const art = build(key);
    made.set(key, art);
    return art;
  };
}

// um desenho pronto, ampliado em escala inteira
const Pixels: React.FC<{ source: HTMLCanvasElement; k: number; label?: string; className?: string }> = ({ source, k, label, className = '' }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, source.width, source.height);
    ctx.drawImage(source, 0, 0);
  }, [source]);
  return (
    <canvas
      ref={ref}
      width={source.width}
      height={source.height}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block shrink-0 ${className}`}
      style={{ width: source.width * k, height: source.height * k, imageRendering: 'pixelated' }}
    />
  );
};

// a criatura da capa (o ovo, a lagarta ou a mariposa de quem é o livro)
const CoverCreature: React.FC<{ data: GuideData; live: boolean }> = ({ data, live }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { st, world, spec } = data;
  const [w, h] = st.stage === 1 ? [84, 22] : st.stage === 0 ? [36, 40] : [68, 60];
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const paint = (flap: number) => {
      ctx.clearRect(0, 0, w, h);
      if (spec) drawMoth(ctx, 34, 31, 30, spec, flap);
      else if (world.rated === 0) drawLarva(ctx, 18, 20, 4, EMPTY);
      else drawLarva(ctx, 42, 8, 2, data.larvaWorld);
    };
    paint(1);
    if (!live || !spec) return;
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      paint([1, 0.9, 0.78, 0.9][tick % 4]);
    }, 240);
    return () => window.clearInterval(timer);
  }, [data, spec, world, w, h, live]);
  const k = st.stage === 1 ? 2 : 3;
  return <canvas ref={ref} width={w} height={h} aria-hidden className="block" style={{ width: w * k, height: h * k, imageRendering: 'pixelated' }} />;
};

// Um filme da estante, grande (a legenda): as três faixas do desenho da
// estante, do pé para a tampa (draw.ts, filmTones). `scale` aumenta ou diminui
// a peça (1 = 20 × 30).
const FilmChip: React.FC<{ color: string; size: FilmSize; scale?: number }> = ({ color, size, scale = 1 }) => {
  const tones = filmTones(color, size);
  return (
    <span aria-hidden className="grid shrink-0 grid-rows-3 overflow-hidden" style={{ width: Math.round(20 * scale), height: Math.round(30 * scale), boxShadow: `0 0 0 2px ${DARK}` }}>
      <span style={{ background: tones.lid }} />
      <span style={{ background: tones.body }} />
      <span style={{ background: tones.base }} />
    </span>
  );
};

// ---------------------------------------------------------------------------
// As páginas
// ---------------------------------------------------------------------------

type Status = 'past' | 'here' | 'future';
type CatalogEntry = PersonaEntry & { userCount: number };

const useViewport = () => {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const measure = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return size;
};

// o pé da folha, onde fica o número da página
const FOOT = 18;
// a altura das abas dos capítulos, presas no alto do livro
const TABS_H = 34;
// os três capítulos e a cor de cada um
const CHAPTERS = [
  { key: 'evolutions', color: '#B5179E' },
  { key: 'shelves', color: '#0E7C86' },
  { key: 'personas', color: '#5B3FA8' },
] as const;
// as seis ordens de três letras (a primeira é a ordem digitada)
const ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

// Uma página de papel. side: de que lado da lombada ela fica ('single' = a
// página única do celular).
//
// 30/11/2026: a página NÃO rola (o Bruno: "ele é um livro horizontal que além
// de passar páginas para o lado esta possibilitando 'scrollar' as páginas para
// baixo, o que não faz muito sentido"). O conteúdo de cada página foi escrito
// para caber; como rede de segurança, se ele ficar mais alto que a folha (tela
// muito baixa, letra do aparelho aumentada, um texto que quebrou em mais
// linhas), a folha o encolhe por igual até caber, sem cortar nada.
//
// 01/12/2026: o papel ganhou textura e moldura (sg-paper) e o conteúdo é uma
// coluna que ocupa a folha inteira (min-height 100%): quem quer encher a página
// usa flex-1 no próprio miolo (a trilha das evoluções, a estante).
type Side = 'left' | 'right' | 'single';
const Paper: React.FC<{ side: Side; pad: number; number: number | null; children: React.ReactNode }> = ({ side, pad, number, children }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const measure = useCallback(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    // scrollHeight é a altura de verdade do conteúdo (o transform não muda)
    const room = box.clientHeight;
    const need = inner.scrollHeight;
    const next = need > room + 1 ? Math.max(0.4, room / need) : 1;
    setFit((now) => (Math.abs(now - next) < 0.004 ? now : next));
  }, []);
  // a cada desenho (a página virou e o conteúdo é outro, do mesmo tamanho de
  // caixa) e quando a caixa ou o conteúdo mudam de tamanho
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [measure]);
  return (
    <div
      className={`sg-paper relative h-full w-full overflow-hidden ${side === 'left' ? 'rounded-l-[5px]' : side === 'right' ? 'rounded-r-[5px]' : 'rounded-[5px]'}`}
      style={{ boxShadow: side === 'left' ? '-1px 0 0 #D9CDAE, -3px 0 0 #EADFC3, -4px 0 0 #CFC2A0' : '1px 0 0 #D9CDAE, 3px 0 0 #EADFC3, 4px 0 0 #CFC2A0' }}
    >
      <div ref={boxRef} data-guide-page className="absolute overflow-hidden" style={{ top: pad, left: pad, right: pad, bottom: pad + (number !== null ? FOOT : 0) }}>
        <div ref={innerRef} className="flex min-h-full flex-col" data-guide-fit={fit < 1 ? fit.toFixed(3) : undefined} style={fit < 1 ? { transform: `scale(${fit})`, transformOrigin: 'top center' } : undefined}>
          {children}
        </div>
      </div>
      {/* a sombra da lombada */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 w-[9%] ${side === 'left' ? 'right-0' : 'left-0'}`}
        style={{ background: `linear-gradient(${side === 'left' ? 270 : 90}deg, rgba(34,27,54,${side === 'single' ? 0.14 : 0.2}), rgba(34,27,54,0.05) 50%, transparent)` }}
      />
      {number !== null && (
        <span aria-hidden className="sg-folio" style={PIXEL}>
          {number}
        </span>
      )}
    </div>
  );
};

const NAV_BUTTON = `grid place-items-center w-11 h-11 rounded-full border border-white/15 hover:border-white/40 hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:border-white/15 transition ${FOCUS_RING}`;
// o fechar: um botão com nome, bem à vista (o X sozinho passava despercebido)
const CLOSE_BUTTON = `inline-flex shrink-0 items-center gap-2 h-11 pl-3.5 pr-4 rounded-full border text-[15px] font-semibold hover:bg-white/10 transition ${FOCUS_RING}`;
// os botões de dentro da página (sobre o papel): a tecla de pixel, escura
const PAPER_BUTTON = `inline-flex h-10 items-center justify-center gap-1.5 rounded-[5px] px-3 text-[13.5px] font-semibold transition active:translate-y-[2px] disabled:opacity-40 ${FOCUS_RING}`;
// a chave de uma combinação de três prateleiras, em qualquer ordem
const comboKey = (letters: string | string[]) => (Array.isArray(letters) ? letters : letters.split('')).slice().sort().join('');

interface StudioGuideProps {
  world: PersonaWorld;
  isOwn: boolean;
  // "@fulano", no estúdio de outra pessoa
  ownerName: string | null;
  // a sala de estar como quem olha vê (a máquina do Jackpot e a mesa de pôquer aparecem?)
  extras?: StudioExtras;
  onClose: () => void;
}

const StudioGuide: React.FC<StudioGuideProps> = ({ world, isOwn, ownerName, extras = NO_EXTRAS, onClose }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const reduce = Boolean(useReducedMotion());
  const { w: vw, h: vh } = useViewport();
  const st = useMemo(() => worldState(world), [world]);
  const { jackpot, poker } = extras;
  const data = useMemo(() => guideData(world, st, { jackpot, poker }), [world, st, jackpot, poker]);
  const art = useMemo(() => makeArt(data), [data]);
  const name = ownerName ?? '';
  const pt = i18n.language?.startsWith('pt');

  // ---- as medidas ----
  const spread = vw >= 860 && vh >= 600;
  // (celular deitado: a página é baixa demais para o conteúdo; ela fica mais
  // larga, para o texto ocupar menos linhas antes de a folha ter de encolhê-lo)
  const pageW = spread ? Math.min(440, Math.floor((vw - 64) / 2)) : Math.min(vh < 520 ? 640 : 430, vw - 20);
  // A altura vem do espaço que sobra entre o topo e os botões de baixo (medido:
  // no celular com o site instalado as barras do sistema também comem altura).
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaH, setAreaH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setAreaH(el.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const room = areaH ?? vh - 120;
  // (as abas dos capítulos ficam em cima do livro e tiram a altura delas; numa
  // tela muito baixa, o celular deitado, elas não aparecem)
  const tabsH = vh < 480 ? 0 : TABS_H;
  const pageH = Math.max(220, (spread ? Math.min(640, room - 28) : Math.min(720, room - 20)) - tabsH);
  const pad = spread ? 28 : vw < 360 ? 14 : 18;
  const inner = pageW - pad * 2;
  // a altura útil de uma página (sem as margens e o pé do número) e se ela é
  // das baixas: nas baixas saem as frases de apoio e os espaços encolhem
  const innerH = pageH - pad * 2 - FOOT;
  const tight = innerH < 450;
  // No celular a personalidade aparece embaixo do teclado; numa página baixa
  // demais para os dois, ela ganha a página seguinte (como no computador).
  const faceInline = !spread && innerH >= 430;

  // ---- as personalidades (as 84), para o teclado ----
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [personaCode, setPersonaCode] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    supabase.rpc('get_personas_catalog').then(({ data: rows, error }) => {
      if (!alive || error || !Array.isArray(rows)) return;
      setCatalog((rows as Record<string, unknown>[]).map((row) => ({ ...mapPersonaEntry(row), userCount: Number(row.user_count) || 0 })).filter((entry) => entry.code));
    });
    return () => {
      alive = false;
    };
  }, []);
  const byCombo = useMemo(() => new Map(catalog.map((entry) => [comboKey(entry.code), entry])), [catalog]);

  // ---- o teclado das personalidades (30/11/2026) ----
  // Pedido do Bruno: "Na parte das personalidades vamos apenas apresentar um
  // teclado com as 9 prateleiras para o usuário digitar e pesquisar a persona
  // que pode aparecer na página ao lado por exemplo."
  // Uma personalidade é uma combinação de três prateleiras diferentes (a ordem
  // é de cada pessoa e não muda quem é). Tocar numa tecla põe a prateleira no
  // código; tocar de novo tira; com as três postas, uma quarta troca a última.
  // O código começa com o do dono do estúdio, na ordem dele.
  const [typed, setTyped] = useState<string[]>(() =>
    (st.hasTrio ? (st.order ?? st.code ?? '') : '')
      .split('')
      .filter((letter) => MOOD_BY_LETTER[letter])
      .slice(0, 3),
  );
  const press = useCallback((letter: string) => {
    setTyped((now) => (now.includes(letter) ? now.filter((item) => item !== letter) : now.length < 3 ? [...now, letter] : [now[0], now[1], letter]));
  }, []);
  const erase = useCallback(() => setTyped((now) => now.slice(0, -1)), []);
  const found = typed.length === 3 ? (byCombo.get(comboKey(typed)) ?? null) : null;
  // a letra do teclado do computador → a prateleira (o Sensorial é "S" na tela e "P" por dentro)
  const letterOfKey = useMemo(() => {
    const map: Record<string, string> = {};
    LETTERS.forEach((letter) => {
      map[showLetter(letter).toUpperCase()] = letter;
    });
    return map;
  }, []);

  // ---- as páginas ----
  // No computador o livro abre de duas em duas páginas (três aberturas); no
  // celular, uma por vez (cinco: a personalidade encontrada fica na própria
  // página do teclado). -1 = o livro fechado (a capa).
  const stops = spread ? 3 : faceInline ? 5 : 6;
  const last = stops - 1;
  const [page, setPage] = useState(-1);
  const [turn, setTurn] = useState<{ from: number; to: number } | null>(null);
  const go = useCallback(
    (to: number) => {
      const target = clamp(to, -1, last);
      if (turn || target === page) return;
      if (reduce) setPage(target);
      else setTurn({ from: page, to: target });
    },
    [turn, page, reduce, last],
  );
  const finishTurn = () => {
    if (!turn) return;
    setPage(turn.to);
    setTurn(null);
  };
  // a janela mudou de tamanho e o livro trocou de duas páginas para uma (ou o
  // contrário): fica no mesmo assunto
  const wasSpread = useRef(spread);
  useEffect(() => {
    if (wasSpread.current === spread) return;
    wasSpread.current = spread;
    setTurn(null);
    setPage((now) => (now < 0 ? now : spread ? Math.min(2, Math.floor(now / 2)) : Math.min(4, now * 2)));
  }, [spread]);
  // o livro abre sozinho, um instante depois de aparecer
  const touched = useRef(false);
  useEffect(() => {
    if (reduce) return;
    const timer = window.setTimeout(() => {
      if (!touched.current) setTurn((current) => current ?? { from: -1, to: 0 });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [reduce]);
  const act = (to: number) => {
    touched.current = true;
    go(to);
  };
  const shown = turn ? turn.to : page;
  const onPersonas = spread ? shown === 2 : shown >= 4;

  // ---- teclado, foco e rolagem da página de trás ----
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      before?.focus?.();
    };
  }, []);
  // 18/11/2026 (Protocolo Reborn, onda 2a): o guia entra na pilha de camadas do
  // app (src/overlays). A trava de rolagem e o Esc saíram daqui: o Esc e o
  // voltar fecham a camada de cima (a ficha de uma personalidade, se estiver
  // aberta, e só depois o livro). O 9996 virou o piso do z-index.
  const layer = useLayerEntry(true, onClose, { z: 9996 });
  useEffect(() => {
    // com a ficha de uma personalidade aberta por cima, o teclado é dela
    if (personaCode) return;
    const onKey = (event: KeyboardEvent) => {
      // na página das personalidades, as letras das prateleiras digitam o código
      if (onPersonas && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const letter = event.key.length === 1 ? letterOfKey[event.key.toUpperCase()] : undefined;
        if (letter) {
          event.preventDefault();
          press(letter);
          return;
        }
        if (event.key === 'Backspace') {
          event.preventDefault();
          erase();
          return;
        }
      }
      const next = event.key === 'ArrowRight' || event.key === 'PageDown';
      const previous = event.key === 'ArrowLeft' || event.key === 'PageUp';
      if (!next && !previous && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      touched.current = true;
      go(event.key === 'Home' ? 0 : event.key === 'End' ? last : page + (next ? 1 : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page, personaCode, last, onPersonas, letterOfKey, press, erase]);

  // ---- o toque: metade direita avança, metade esquerda volta; arrastar também ----
  const drag = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (event: React.PointerEvent) => {
    drag.current = { x: event.clientX, y: event.clientY };
    swiped.current = false;
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    swiped.current = true;
    act(page + (dx < 0 ? 1 : -1));
  };
  const onBookClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    // os botões e o teclado das prateleiras (um toque entre duas teclas não vira a página)
    if ((event.target as HTMLElement).closest('button, a, [data-no-turn]')) return;
    if (page === -1) {
      act(0);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const where = (event.clientX - rect.left) / rect.width;
    act(page + (where < (spread ? 0.5 : 0.33) ? -1 : 1));
  };

  // ---- números ----
  const lang = pt ? 'pt-BR' : 'en-US';
  const whole = (value: number) => value.toLocaleString(lang);
  const g = (key: string, options?: Record<string, unknown>) => t(`personaWorld.guide.${key}`, options) as string;

  // ---- pedaços de página ----
  // 01/12/2026: cada página abre com o ladrilho do capítulo (o número, na cor
  // dele) e o título, sobre uma linha picotada. `aside` = o trecho que a página
  // cobre ("do ovo ao nível 4").
  const pageHead = (chapter: number, title: string, aside?: string) => (
    <header className="sg-head">
      <span className="sg-chip" style={{ ...PIXEL, background: CHAPTERS[chapter].color }} aria-hidden>
        {chapter + 1}
      </span>
      <h3 style={PIXEL}>{title}</h3>
      {aside && <small>{aside}</small>}
    </header>
  );
  const body = (text: string, className = '') => <p className={`text-[14px] leading-[1.4] ${className}`}>{text}</p>;
  const note = (text: string, className = '') => (
    <p className={`text-[12.5px] leading-[1.4] ${className}`} style={{ color: INK_SOFT }}>
      {text}
    </p>
  );
  // o quadrinho escuro de um item, com o desenho dentro
  const frame = (key: string, k = 2, label?: string) => (
    <span key={key} className="block shrink-0 p-[3px]" style={{ background: DARK, boxShadow: `0 0 0 2px ${GOLD_INK}` }}>
      <Pixels source={art(key)} k={k} label={label} />
    </span>
  );
  const tile = (letter: string, size = 20) => (
    <span aria-hidden className="grid shrink-0 place-items-center leading-none" style={{ ...PIXEL, width: size, height: size, fontSize: Math.round(size * 0.68), color: MOOD_BY_LETTER[letter]?.color ?? MIST, background: INK }}>
      {showLetter(letter)}
    </span>
  );

  // ---- 1. as evoluções: uma trilha de dezesseis passos, oito por página ----
  // 11/12/2026: com os 14 níveis novos são dezesseis passos (o ovo, a lagarta e
  // os catorze níveis), oito em cada uma das duas páginas. Em tela baixa, onde
  // oito não cabem, a lista rola dentro da página (studioGuide.css, .sg-trail).
  // 01/12/2026 (Bruno: "página 1 para em 3 fases da evolução em lista, derrepente
  // metade da folha em branco, seguimos para a outra e por razão nenhuma o
  // formato de lista é trocado para dois itens lado a lado"): os doze passos (o
  // ovo, a lagarta e os dez níveis) têm UM formato só e dividem duas páginas,
  // seis em cada. Os passos repartem a altura da página por igual (studioGuide.css,
  // .sg-trail): não sobra meia folha. O trilho da esquerda é cheio até onde a
  // pessoa está e pontilhado dali em diante; o passo de hoje traz a barra do
  // quanto falta para o próximo.
  const statusOf = (stage: number): Status => (st.stage > stage ? 'past' : st.stage === stage ? 'here' : 'future');
  type Step = { stage: number; name: string; needs: string; brings: string; arts: string[] };
  const steps: Step[] = [
    { stage: 0, name: t('personaWorld.level.egg') as string, needs: g('steps.eggNeeds'), brings: g('steps.egg'), arts: ['egg'] },
    { stage: 1, name: t('personaWorld.level.larva') as string, needs: g('steps.larvaNeeds'), brings: g('steps.larva'), arts: ['larva'] },
    { stage: 2, name: t('personaWorld.level.short', { n: 1 }) as string, needs: g('steps.bornNeeds'), brings: g('steps.born'), arts: ['2'] },
    ...Array.from({ length: MAX_LEVEL - 1 }, (_, i) => i + 2).map((level) => ({
      stage: level + 1,
      name: t('personaWorld.level.short', { n: level }) as string,
      needs: g('steps.needs', { n: whole(LEVEL_AT[level]) }),
      // 11/12/2026 (Bruno: "50 poltrona, 75 poker"): a mesa de pôquer saiu do
      // nível 2 e ganhou o dela, o 3 (a foto é a da mesa, com as luzes acesas)
      brings: furnitureName(t, i18n.language, FURNITURE[level]),
      arts: [FURNITURE[level] === 'table' ? 'table' : String(level + 1)],
    })),
  ];
  // a foto cresce quando a linha tem altura para ela
  const stepK = (innerH - 44) / TRAIL >= 80 ? 3 : 2;
  const hereLine = () => {
    const threshold = world.persona?.threshold || PERSONA_THRESHOLD;
    return st.stage === 0
      ? g('steps.eggGo')
      : st.stage === 1
        ? g('steps.larvaGo', { counted: world.counted, threshold })
        : st.nextAt
          ? g('steps.toGo', { count: st.toNext, left: whole(st.toNext), next: st.level + 1 })
          : g('steps.max');
  };
  const stepRow = (step: Step, index: number) => {
    const status = statusOf(step.stage);
    const k = stepK;
    return (
      <li key={step.stage} className={`sg-step is-${status}${index === 0 ? ' is-first' : ''}${index === steps.length - 1 ? ' is-last' : ''}`}>
        <span className="sg-mark" aria-hidden>
          <span className="sg-node" />
        </span>
        <span className="flex shrink-0 gap-[7px]">{step.arts.map((key) => frame(key, k))}</span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-1.5">
            <span className="text-[16px] leading-tight" style={PIXEL}>
              {step.name}
            </span>
            {status === 'past' && <Check className="h-[13px] w-[13px] shrink-0 self-center" style={{ color: PAST }} role="img" aria-label={g('steps.done')} />}
            <span className="ml-auto shrink-0 pl-1 text-right text-[12px] leading-tight" style={{ color: INK_SOFT }}>
              {step.needs}
            </span>
          </p>
          <p className="text-[13px] font-semibold leading-[1.25] first-letter:uppercase">{step.brings}</p>
          {status === 'here' && (
            <>
              <div className="sg-bar" role="img" aria-label={`${Math.round((st.stage === 0 ? 0 : st.levelBar) * 100)}%`}>
                <i style={{ width: `${Math.round((st.stage === 0 ? 0 : st.levelBar) * 100)}%` }} />
              </div>
              <p className="text-[12px] leading-[1.25]" style={{ color: HERE }}>
                <b>{isOwn ? g('steps.hereOwn') : g('steps.hereOther', { name })}</b> {hereLine()}
              </p>
            </>
          )}
        </div>
      </li>
    );
  };
  const trailPage = (from: number, aside: string) => (
    <>
      {pageHead(0, g('evolutions.title'), aside)}
      <ol className="sg-trail">{steps.slice(from, from + TRAIL).map((step, i) => stepRow(step, from + i))}</ol>
    </>
  );

  // ---- 2. as prateleiras: a estante de perto e como ler ----
  const shelfPage = () => {
    const k = clamp(Math.min(Math.floor((innerH - 150) / SHELVES.h), Math.floor((inner - 12) / SHELVES.w)), 2, 4);
    return (
      <>
        {pageHead(1, g('shelves.title'))}
        {body(g('shelves.intro'))}
        <div className="flex flex-1 flex-col items-center justify-center py-2">
          <span className="block p-1" style={{ background: DARK, boxShadow: `0 0 0 2px ${GOLD_INK}, 4px 4px 0 rgba(34,27,54,0.18)` }}>
            <Pixels source={art('shelves')} k={k} label={g('shelves.caption')} />
          </span>
          <p className="mt-2.5 text-[13px]" style={{ ...PIXEL, color: INK_SOFT }}>
            {isOwn ? g('shelves.captionOwn') : g('shelves.captionOther', { name })}
          </p>
        </div>
        {note(g('shelves.frame'))}
      </>
    );
  };
  // 01/12/2026 (Bruno: "remova o 'tampa dourada' para notas 9 e 10, as diferenças
  // de cores devem ser apenas quantitativas"): a legenda tem só as três
  // quantidades (1, 10 e 100 filmes) e um exemplo de conta, com a prateleira
  // mais cheia do dono. Embaixo, as nove prateleiras com a letra de cada uma
  // (as mesmas letras do teclado das personalidades).
  const readPage = () => {
    const top = st.rank[0];
    const real = (st.films[top] ?? 0) >= 12;
    const mood = MOOD_BY_LETTER[real ? top : 'M'] ?? MOOD_BY_LETTER.M;
    const count = real ? st.films[top] : 237;
    const chips: FilmSize[] = [
      ...Array.from({ length: Math.min(9, Math.floor(count / 100)) }, () => 'hundred' as FilmSize),
      ...Array.from({ length: Math.floor((count % 100) / 10) }, () => 'ten' as FilmSize),
      ...Array.from({ length: count % 10 }, () => 'one' as FilmSize),
    ];
    const big = innerH >= 470 ? 1.5 : 1.15;
    const legend = (size: FilmSize, title: string, sub: string) => (
      <li className="flex items-center gap-3">
        <FilmChip color={mood.color} size={size} scale={big} />
        <span className="min-w-0">
          <span className="block text-[17px] leading-tight" style={PIXEL}>
            {title}
          </span>
          <span className="block text-[12.5px] leading-snug" style={{ color: INK_SOFT }}>
            {sub}
          </span>
        </span>
      </li>
    );
    return (
      <>
        {pageHead(1, g('shelves.readTitle'))}
        {body(g('shelves.readIntro'))}
        <div className="flex flex-1 flex-col justify-around gap-2 py-2">
          <ul className="grid gap-[9px]">
            {legend('one', g('shelves.one'), g('shelves.oneNote'))}
            {legend('ten', g('shelves.ten'), g('shelves.tenNote'))}
            {legend('hundred', g('shelves.hundred'), g('shelves.hundredNote'))}
          </ul>
          <div className="px-2.5 py-2" style={{ background: 'rgba(34,27,54,0.07)', boxShadow: 'inset 0 0 0 1px rgba(91,79,110,0.25)' }}>
            <p className="text-[12.5px] font-semibold leading-snug">{real ? g('shelves.example', { shelf: t(mood.labelKey), count: whole(count) }) : g('shelves.exampleDemo', { count: whole(count) })}</p>
            <div className="mt-1.5 flex flex-wrap items-end gap-[5px]" aria-hidden>
              {chips.map((size, index) => (
                <FilmChip key={index} color={mood.color} size={size} scale={0.8} />
              ))}
            </div>
          </div>
          <div>
            <p className="text-[13px]" style={{ ...PIXEL, color: INK_SOFT }}>
              {g('shelves.nine')}
            </p>
            <ul className="mt-1.5 grid grid-cols-3 gap-x-2 gap-y-[6px]">
              {LETTERS.map((letter) => (
                <li key={letter} className="flex min-w-0 items-center gap-1.5">
                  {tile(letter)}
                  <span className="min-w-0 text-[11.5px] font-semibold leading-[1.1]" style={{ overflowWrap: 'break-word' }}>
                    {t(MOOD_BY_LETTER[letter].labelKey)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </>
    );
  };

  // ---- 3. as personalidades: o teclado das nove prateleiras ----
  const KEY_SHADOW = '#0D0919';
  // no computador as teclas crescem para a página ficar cheia
  const keyH = spread ? clamp(Math.floor((innerH - 250) / 3), 44, 76) : tight ? 40 : 46;
  const typedSlot = (index: number) => {
    const letter = typed[index];
    const mood = letter ? MOOD_BY_LETTER[letter] : null;
    return (
      <span
        key={index}
        role="img"
        aria-label={mood ? (t(mood.labelKey) as string) : g('personas.slot')}
        className="grid h-11 w-11 place-items-center text-[24px] leading-none"
        style={mood ? { ...PIXEL, background: INK, color: mood.color, boxShadow: `inset 0 0 0 2px ${mood.color}` } : { ...PIXEL, color: INK_SOFT, background: 'rgba(34,27,54,0.06)', boxShadow: 'inset 0 0 0 2px rgba(91,79,110,0.4)' }}
      >
        {letter ? showLetter(letter) : ''}
      </span>
    );
  };
  const keyboard = () => (
    <div data-no-turn data-guide-keys>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <div className="flex gap-[6px]" role="group" aria-label={g('personas.typed')}>
          {[0, 1, 2].map(typedSlot)}
        </div>
        <div className="ml-auto flex gap-[6px]">
          {/* numa página estreita o "Apagar" fica só com o desenho, para a linha não quebrar */}
          <button type="button" onClick={erase} disabled={typed.length === 0} aria-label={g('personas.erase')} className={PAPER_BUTTON} style={{ background: INK, color: PAPER, boxShadow: `0 3px 0 ${KEY_SHADOW}` }}>
            <Delete className="h-4 w-4" aria-hidden />
            {inner >= 350 && g('personas.erase')}
          </button>
          <button type="button" onClick={() => setTyped([])} disabled={typed.length === 0} className={PAPER_BUTTON} style={{ color: INK, boxShadow: `inset 0 0 0 2px ${INK}` }}>
            {g('personas.clear')}
          </button>
        </div>
      </div>
      <div role="group" aria-label={g('personas.keys')} className="mt-2.5 grid grid-cols-3 gap-x-[6px] gap-y-[8px]">
        {LETTERS.map((letter) => {
          const mood = MOOD_BY_LETTER[letter];
          const on = typed.includes(letter);
          return (
            <button
              key={letter}
              type="button"
              aria-pressed={on}
              onClick={() => press(letter)}
              className={`flex min-w-0 items-center gap-1 px-1.5 text-left transition ${on ? 'translate-y-[2px]' : ''} ${FOCUS_RING}`}
              style={on ? { height: keyH, background: mood.color, color: INK, boxShadow: `inset 0 0 0 2px ${INK}` } : { height: keyH, background: INK, color: PAPER, boxShadow: `0 3px 0 ${KEY_SHADOW}` }}
            >
              <span aria-hidden className="w-[18px] shrink-0 text-center text-[21px] leading-none" style={{ ...PIXEL, color: on ? INK : mood.color }}>
                {showLetter(letter)}
              </span>
              {/* o nome quebra em duas linhas ("Sombrio e / Assustador"); numa página estreita a letra diminui para a palavra maior caber */}
              <span className={`min-w-0 ${inner < 350 ? 'text-[10.5px]' : 'text-[11px]'} font-semibold leading-[1.12]`} style={{ overflowWrap: 'break-word' }}>
                {t(mood.labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
  // 01/12/2026 (Bruno: "falta ainda nas personalidades constar não apenas uma
  // sigla possivel como 'XML', mas todas as possiveis para aquela personalidade
  // que não estão escritas em lugar nenhum"): as seis ordens das três letras.
  // A primeira é a que foi digitada (acesa); cada letra vai na cor da prateleira.
  const codesBlock = (className: string) => (
    <div className={className}>
      <p className="text-[12px] font-semibold leading-tight" style={{ color: INK_SOFT }}>
        {g('personas.codes')}
      </p>
      <ul className="mt-1.5 flex flex-wrap justify-center gap-x-[7px] gap-y-[7px]">
        {ORDERS.map((order, index) => (
          <li key={order.join('')} className={`sg-code${index === 0 ? ' is-on' : ''}`} style={PIXEL} aria-label={showCode(order.map((i) => typed[i]).join(''))}>
            {order.map((i) => (
              <span key={i} aria-hidden style={{ color: MOOD_BY_LETTER[typed[i]]?.color ?? PAPER }}>
                {showLetter(typed[i])}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
  // A personalidade do código digitado: grande (a página ao lado, no
  // computador) ou em linha (embaixo do teclado, no celular).
  const personaFace = (big: boolean) => {
    const missing = 3 - typed.length;
    const showBlurb = innerH >= 560;
    // o retrato grande cabe na altura que sobra depois dos textos
    const cardW = Math.round(clamp((innerH - 44 - 236 - (showBlurb ? 76 : 0) - 44) / 1.25, 92, Math.min(200, inner - 40)));
    if (!found) {
      const line = catalog.length === 0 ? g('personas.loading') : typed.length === 0 ? g('personas.start') : missing > 0 ? g('personas.missing', { count: missing }) : g('personas.unknown');
      if (!big) {
        return (
          <p className="mt-3 px-3 py-3 text-center text-[13.5px] leading-snug" style={{ background: 'rgba(34,27,54,0.07)', color: INK_SOFT }}>
            {line}
          </p>
        );
      }
      return (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <span aria-hidden className="grid place-items-center text-[64px] leading-none" style={{ ...PIXEL, width: cardW, height: Math.round(cardW * 1.25), color: 'rgba(91,79,110,0.45)', background: 'rgba(34,27,54,0.05)', boxShadow: 'inset 0 0 0 2px rgba(91,79,110,0.35)' }}>
            ?
          </span>
          <p className="mt-3 text-[22px] leading-tight" style={PIXEL}>
            {g('personas.who')}
          </p>
          {note(line, 'mt-1.5')}
        </div>
      );
    }
    const text = personaText(found, i18n.language);
    const code = typed.join('');
    const mine = Boolean(st.code) && comboKey(found.code) === comboKey(st.code ?? '');
    const badge = mine ? (isOwn ? (t('oracle.persona.yours') as string) : name ? g('personas.theirs', { name }) : null) : null;
    const open = viewerId ? (
      <button type="button" onClick={() => setPersonaCode(found.code)} className={`${PAPER_BUTTON} ${big ? 'mt-3' : 'mt-1.5 h-9'}`} style={{ background: INK, color: PAPER, boxShadow: `0 3px 0 ${KEY_SHADOW}` }}>
        {g('personas.open')}
      </button>
    ) : null;
    if (!big) {
      return (
        <div data-no-turn className="mt-3 p-2" style={{ background: 'rgba(34,27,54,0.07)', boxShadow: 'inset 0 0 0 1px rgba(91,79,110,0.25)' }}>
          <div className="flex items-center gap-3">
            <span className="block w-[56px] shrink-0">
              <PersonaCard persona={found} code={code} compact eager ring={mine ? HERE : undefined} alt="" />
            </span>
            <div className="min-w-0 flex-1">
              {badge && (
                <p className="text-[12px] font-semibold leading-tight" style={{ color: HERE }}>
                  {badge}
                </p>
              )}
              <p className="text-[17px] leading-[1.1]" style={PIXEL}>
                {text.title}
              </p>
              <p className="mt-[2px] text-[12.5px] leading-snug" style={{ color: INK_SOFT }}>
                {text.sameAsFilm ? text.filmWithYear : text.character}
              </p>
              {open}
            </div>
          </div>
          {codesBlock('mt-2.5 text-center')}
        </div>
      );
    }
    return (
      // (3 px em cima: o aro de "é a sua" passa da borda do retrato e a folha corta o que sai dela)
      <div className="flex flex-1 flex-col items-center justify-center pt-[3px] text-center">
        <span className="block" style={{ width: cardW }}>
          <PersonaCard persona={found} code={code} eager ring={mine ? HERE : undefined} alt="" />
        </span>
        {badge && (
          <p className="mt-2 text-[12.5px] font-semibold leading-tight" style={{ color: HERE }}>
            {badge}
          </p>
        )}
        <p className="mt-2 text-[22px] leading-[1.08]" style={PIXEL}>
          {text.title}
        </p>
        <p className="mt-1 text-[13px] leading-snug">
          <b>{text.sameAsFilm ? text.filmWithYear : text.character}</b>
          {!text.sameAsFilm && <span style={{ color: INK_SOFT }}> {text.filmWithYear}</span>}
        </p>
        {showBlurb && text.blurb && (
          <p className="mt-2 text-[13px] leading-[1.4]" style={{ color: INK_SOFT, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {text.blurb}
          </p>
        )}
        {codesBlock('mt-3')}
        {open}
      </div>
    );
  };
  const personasPage = () => (
    <>
      {pageHead(2, g('personas.title'))}
      {(!tight || spread) && body(g('personas.intro'))}
      <div className={spread ? 'flex flex-1 flex-col justify-center py-2' : 'mt-2.5'}>{keyboard()}</div>
      <p className="sr-only" aria-live="polite">
        {found ? g('personas.result', { code: showCode(typed.join('')), title: personaText(found, i18n.language).title, character: personaText(found, i18n.language).character }) : ''}
      </p>
      {spread ? (
        <div>
          {note(g('personas.beside'))}
          {note(g('personas.codesNote'), 'mt-1')}
        </div>
      ) : faceInline ? (
        personaFace(false)
      ) : found ? (
        // página baixa: quem é, numa linha que leva à página seguinte
        <button type="button" onClick={() => act(page + 1)} className={`mt-3 flex w-full items-center gap-2 px-3 text-left ${FOCUS_RING}`} style={{ background: 'rgba(34,27,54,0.07)', boxShadow: 'inset 0 0 0 1px rgba(91,79,110,0.25)' }}>
          <span className="min-w-0 flex-1 text-[14px] leading-snug">
            <b style={PIXEL}>{showCode(typed.join(''))}</b> {personaText(found, i18n.language).title}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      ) : (
        personaFace(false)
      )}
    </>
  );
  const facePage = () => (
    <>
      {pageHead(2, g('personas.faceTitle'))}
      {personaFace(true)}
    </>
  );
  const pages: { title: string; node: () => React.ReactNode }[] = [
    { title: g('evolutions.title'), node: () => trailPage(0, TRAIL_PAGES[0][pt ? 0 : 1]) },
    { title: g('evolutions.title'), node: () => trailPage(TRAIL, TRAIL_PAGES[1][pt ? 0 : 1]) },
    { title: g('shelves.title'), node: shelfPage },
    { title: g('shelves.readTitle'), node: readPage },
    { title: g('personas.title'), node: personasPage },
    // só no computador: a personalidade, na página ao lado do teclado
    { title: g('personas.faceTitle'), node: facePage },
  ];
  // o assunto de cada parada (o que o leitor de tela anuncia)
  const titles = spread ? [pages[0].title, pages[2].title, pages[4].title] : pages.slice(0, stops).map((entry) => entry.title);
  // em que parada cada capítulo começa, e de que capítulo é a parada à vista
  const chapterStops = spread ? [0, 1, 2] : [0, 2, 4];
  const chapterNow = shown < 0 ? -1 : spread ? shown : shown >= 4 ? 2 : shown >= 2 ? 1 : 0;

  // ---- a capa ----
  const cover = (live: boolean) => (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center rounded-r-[6px] px-8 text-center"
      style={{
        background: 'linear-gradient(150deg, #3B2566 0%, #2B1A4A 55%, #1F1238 100%)',
        boxShadow: `inset 0 0 0 4px #1F1238, inset 0 0 0 6px ${GOLD}, inset 0 0 0 11px ${LEATHER}, inset 0 0 0 12px rgba(244,196,84,0.45)`,
      }}
    >
      {/* a sombra da lombada e os cravos dos cantos */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[9%]" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0.5), transparent)' }} />
      {['left-[18px] top-[18px]', 'right-[18px] top-[18px]', 'left-[18px] bottom-[18px]', 'right-[18px] bottom-[18px]'].map((at) => (
        <span key={at} aria-hidden className={`absolute h-[6px] w-[6px] ${at}`} style={{ background: GOLD, boxShadow: '0 1px 0 #150E26' }} />
      ))}
      <CoverCreature data={data} live={live} />
      <p className={`${spread ? 'text-[36px]' : 'text-[31px]'} mt-6 leading-[1.04]`} style={{ ...PIXEL, color: GOLD, textShadow: '0 2px 0 #150E26' }}>
        {g('title')}
      </p>
      <p className="mt-3 text-[15px] leading-snug" style={{ color: PAPER }}>
        {isOwn ? g('coverOwn') : g('coverOther', { name })}
      </p>
      {page === -1 && !turn && (
        <button type="button" onClick={() => act(0)} className={`absolute bottom-8 inline-flex h-11 items-center rounded-xl border px-5 text-[14px] font-semibold transition hover:bg-white/10 ${FOCUS_RING}`} style={{ color: PAPER, borderColor: 'rgba(244,196,84,0.6)' }}>
          {g('open')}
        </button>
      )}
    </div>
  );

  const paper = (side: Side, content: React.ReactNode, number: number | null) => (
    <Paper side={side} pad={pad} number={number}>
      {content}
    </Paper>
  );
  const leftPage = (index: number) => (index < 0 ? null : paper('left', pages[index * 2].node(), index * 2 + 1));
  const rightPage = (index: number, live: boolean) => (index < 0 ? cover(live) : paper('right', pages[index * 2 + 1].node(), index * 2 + 2));
  const sheet = (index: number, live: boolean) => (index < 0 ? cover(live) : paper('single', pages[index].node(), index + 1));

  // ---- a folha que vira ----
  const lo = turn ? Math.min(turn.from, turn.to) : page;
  const hi = turn ? Math.max(turn.from, turn.to) : page;
  const forward = turn ? turn.to > turn.from : true;
  const seconds = turn && lo === -1 ? 1.15 : spread ? 0.8 : 0.5;
  const ease: [number, number, number, number] = [0.45, 0.05, 0.2, 1];
  const closed = shown === -1;
  const FACE: React.CSSProperties = { position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
  const position = shown < 0 ? g('cover') : g('pageOf', { no: shown + 1, total: stops });
  // Tocar fora do livro (no escuro em volta dele) fecha o guia. Só quando o
  // toque começou e terminou ali: arrastar a folha e soltar fora do livro não fecha.
  const pressedOn = useRef<EventTarget | null>(null);
  const closeOnBackdrop = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget && pressedOn.current === event.currentTarget) onClose();
  };

  return createPortal(
    <LayerScope layer={layer}>
    <div
      ref={dialogRef}
      {...layer.rootProps}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={g('dialogAria')}
      className="fixed inset-0 z-[9996] flex flex-col items-center outline-none"
      style={{ ...layer.style, background: 'radial-gradient(ellipse 70% 60% at 50% 46%, rgba(46,30,84,0.92), rgba(8,5,18,0.96) 70%)' }}
    >
      <motion.div className="flex h-full w-full flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}
        onPointerDownCapture={(event) => {
          pressedOn.current = event.target;
        }}
        onClick={closeOnBackdrop}
      >
        {/* o topo desce abaixo da barra do relógio no celular (site instalado e app) */}
        <header className="w-full max-w-[960px] shrink-0 px-3 sm:px-5" style={{ paddingTop: 'env(safe-area-inset-top)' }} onClick={closeOnBackdrop}>
          <div className="flex h-14 items-center justify-between gap-3" onClick={closeOnBackdrop}>
            <p className="min-w-0 truncate text-[17px]" style={{ ...PIXEL, color: PAPER }}>
              {g('title')}
            </p>
            <button type="button" onClick={onClose} className={CLOSE_BUTTON} style={{ color: PAPER, borderColor: 'rgba(244,196,84,0.7)', background: 'rgba(43,26,74,0.85)' }} aria-label={g('close')}>
              <X className="h-[18px] w-[18px]" aria-hidden />
              {g('closeShort')}
            </button>
          </div>
        </header>

        <div ref={areaRef} className="grid min-h-0 w-full flex-1 place-items-center overflow-hidden" onClick={closeOnBackdrop}>
          <div className="flex flex-col items-center" onClick={closeOnBackdrop}>
          {/* 01/12/2026: as abas dos capítulos, presas no alto do livro: um toque leva direto ao capítulo. Com o livro fechado elas somem. */}
          {tabsH > 0 && (
          <nav className="sg-tabs relative z-[6]" aria-label={g('chapters.nav')} aria-hidden={closed || undefined} style={{ width: spread ? pageW * 2 : pageW, opacity: closed ? 0 : 1, pointerEvents: closed ? 'none' : undefined }}>
            {CHAPTERS.map((chapter, index) => (
              <button
                key={chapter.key}
                type="button"
                className="sg-tab"
                tabIndex={closed ? -1 : undefined}
                aria-current={chapterNow === index ? 'page' : undefined}
                onClick={() => act(chapterStops[index])}
                style={{ ...PIXEL, ['--sg-tab' as string]: chapter.color }}
              >
                <span>{g(`chapters.${chapter.key}`)}</span>
              </button>
            ))}
          </nav>
          )}
          <motion.div
            className="relative cursor-pointer select-none"
            style={{ width: spread ? pageW * 2 : pageW, height: pageH, perspective: spread ? 2400 : 1500, touchAction: 'pan-y' }}
            initial={reduce ? false : { scale: 0.9, y: 24 }}
            animate={{ scale: 1, y: 0, x: spread && closed ? -pageW / 2 : 0 }}
            transition={{ scale: { type: 'spring', stiffness: 220, damping: 22 }, y: { type: 'spring', stiffness: 220, damping: 22 }, x: { duration: reduce ? 0 : seconds, ease } }}
            onClick={onBookClick}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            {/* a luz que sai do livro aberto */}
            <span
              aria-hidden
              className="pointer-events-none absolute -inset-[18%] transition-opacity duration-1000"
              style={{ background: 'radial-gradient(closest-side, rgba(244,196,84,0.22), rgba(244,196,84,0.06) 55%, transparent)', opacity: closed ? 0 : 1 }}
            />
            {/* as capas de couro por baixo das páginas */}
            <span
              aria-hidden
              className="pointer-events-none absolute -inset-y-[7px] -right-[7px] rounded-[9px]"
              style={{ left: spread && closed ? pageW - 7 : -7, background: LEATHER, boxShadow: '0 30px 70px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(244,196,84,0.28)', transition: reduce ? undefined : `left ${seconds}s cubic-bezier(0.45,0.05,0.2,1)` }}
            />

            {spread ? (
              <>
                <div className="absolute inset-y-0 left-0 w-1/2">{leftPage(lo)}</div>
                <div className="absolute inset-y-0 right-0 w-1/2">{rightPage(hi, !turn)}</div>
                {turn && (
                  <motion.div
                    key={`${turn.from}:${turn.to}`}
                    className="absolute inset-y-0 right-0 z-[5] w-1/2"
                    style={{ transformOrigin: 'left center', transformStyle: 'preserve-3d' }}
                    initial={{ rotateY: forward ? 0 : -180 }}
                    animate={{ rotateY: forward ? -180 : 0 }}
                    transition={{ duration: seconds, ease }}
                    onAnimationComplete={finishTurn}
                  >
                    <div style={FACE}>
                      {rightPage(lo, false)}
                      <motion.span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: '#150E26' }} initial={false} animate={{ opacity: forward ? [0, 0.3, 0.3] : [0.3, 0.3, 0] }} transition={{ duration: seconds, times: [0, 0.5, 1] }} />
                    </div>
                    <div style={{ ...FACE, transform: 'rotateY(180deg)' }}>
                      {leftPage(hi)}
                      <motion.span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: '#150E26' }} initial={false} animate={{ opacity: forward ? [0.3, 0.3, 0] : [0, 0.3, 0.3] }} transition={{ duration: seconds, times: [0, 0.5, 1] }} />
                    </div>
                  </motion.div>
                )}
              </>
            ) : (
              <>
                <div className="absolute inset-0">{sheet(hi, !turn)}</div>
                {turn && (
                  <motion.div
                    key={`${turn.from}:${turn.to}`}
                    className="absolute inset-0 z-[5]"
                    style={{ transformOrigin: 'left center' }}
                    initial={{ rotateY: forward ? 0 : -104, opacity: forward ? 1 : 0 }}
                    animate={{ rotateY: forward ? -104 : 0, opacity: forward ? [1, 1, 0] : [0, 1, 1] }}
                    transition={{ rotateY: { duration: seconds, ease }, opacity: { duration: seconds, times: forward ? [0, 0.72, 1] : [0, 0.28, 1] } }}
                    onAnimationComplete={finishTurn}
                  >
                    {sheet(lo, false)}
                  </motion.div>
                )}
              </>
            )}
          </motion.div>
          </div>
        </div>

        <footer className="flex h-16 shrink-0 items-center gap-4 pb-[env(safe-area-inset-bottom)]">
          <button type="button" onClick={() => act(page - 1)} disabled={shown <= -1} className={NAV_BUTTON} style={{ color: PAPER }} aria-label={g('prev')}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <p className="min-w-[92px] text-center text-[15px]" style={{ ...PIXEL, color: PAPER }} aria-hidden>
            {position}
          </p>
          <button type="button" onClick={() => act(page + 1)} disabled={shown >= last} className={NAV_BUTTON} style={{ color: PAPER }} aria-label={g('next')}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </footer>
        <p className="sr-only" aria-live="polite">
          {shown < 0 ? g('cover') : g('pageAria', { no: shown + 1, total: stops, title: titles[shown] })}
        </p>
      </motion.div>

      {/* a ficha de uma personalidade, por cima do livro */}
      {viewerId && (
        <PersonasModal
          isOpen={personaCode !== null}
          onClose={() => setPersonaCode(null)}
          viewerId={viewerId}
          viewerPersonaCode={isOwn ? st.code : null}
          viewerPersonaOrder={isOwn ? st.order : null}
          initialCode={personaCode}
          zIndexClass="z-[9998]"
          onUserClick={(username) => {
            onClose();
            navigate(`/profile/${username}`);
          }}
        />
      )}
    </div>
    </LayerScope>,
    document.body,
  );
};

export default StudioGuide;
