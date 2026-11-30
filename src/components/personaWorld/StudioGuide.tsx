import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, ChevronRight, Delete, Hourglass, MapPin, X } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { MOOD_BY_LETTER, showCode, showLetter } from '../../lib/moods';
import { mapPersonaEntry, personaText, PERSONA_THRESHOLD, type PersonaEntry } from '../../lib/persona';
import { FURNITURE, LEVEL_AT, LETTERS, MAX_LEVEL, levelText, worldState, type PersonaWorld, type WorldState } from '../../lib/personaWorld';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL } from '../../lib/oracleTheme';
import PersonasModal from '../PersonasModal';
import { LayerScope, useLayerEntry } from '../../overlays';
import { PersonaCard } from '../PersonaBits';
import { drawLarva, drawMoth, drawRoom, filmTones, GOLD, mothSpec, NO_IMAGES, paintFrame, RH, RW, studioSpots, type FilmSize, type MothSpec } from './draw';
import { LEVEL_ITEMS, MOVABLE, NO_EXTRAS, type ItemId, type StudioExtras } from './studio';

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

// as tintas sobre o papel (todas com contraste de leitura sobre o creme)
const INK_SOFT = '#5B4F6E';
const GOLD_INK = '#9A6A12';
const HERE = '#B5179E';
const PAST = '#256B41';
const FUTURE = '#655A7A';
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
  posters: [],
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
const roomOf = (st: WorldState, world: PersonaWorld, extras: StudioExtras): HTMLCanvasElement => {
  const canvas = canvasOf(RW, RH);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) drawRoom(ctx, st, world, NO_IMAGES, extras);
  return canvas;
};

// Recorta um pedaço da sala em volta de um ponto. Com `lit` (o que acendeu),
// o resto fica na penumbra, com um halo curto em volta do que acendeu.
function crop(source: HTMLCanvasElement, cx: number, cy: number, w: number, h: number, lit?: Uint8Array): HTMLCanvasElement {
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

// O quadrinho de cada passo da evolução: 40 × 28 pixels do estúdio (o ovo, a
// lagarta e o nível 1) e um menor para os níveis de 2 a 10, que dividem uma
// página só (e para a mesa de pôquer, ao lado da poltrona do nível 2).
const ITEM = { w: 40, h: 28 };
const ROW = { w: 32, h: 22 };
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
      const out = canvasOf(ITEM.w, ITEM.h);
      const ctx = out.getContext('2d');
      if (!ctx) return out;
      ctx.fillStyle = `rgb(${SHADE.join(',')})`;
      ctx.fillRect(0, 0, ITEM.w, ITEM.h);
      if (key === 'egg') drawLarva(ctx, ITEM.w / 2, ITEM.h / 2, 3, EMPTY);
      else drawLarva(ctx, ITEM.w / 2, ITEM.h / 2 - 2, 1, data.larvaWorld);
      return out;
    }
    // a estante dos filmes, sem nenhum objeto que a pessoa tenha posto na frente
    if (key === 'shelves') return crop(roomOf(st, catalogRoom(world), extras), 112, 50, SHELVES.w, SHELVES.h);
    if (key === 'table') {
      // A mesa de pôquer (30/11/2026: a foto que acompanha a poltrona no nível
      // 2), recortada da sala de catálogo com as luzes acesas (um quadro parado
      // da cena). Aparece mesmo para quem olha sem o pôquer liberado: é o guia.
      // Veste o conjunto de cartas do dono, como no estúdio.
      const full: StudioExtras = { ...extras, poker: true };
      const shown = catalogRoom(world, ['table']);
      const scene = canvasOf(RW, RH);
      const ctx = scene.getContext('2d', { willReadFrequently: true });
      if (ctx) paintFrame(ctx, roomOf(st, shown, full), st, shown, data.spec, 0, true, full);
      const spot = studioSpots(shown, st, full).find((entry) => entry.kind === 'poker');
      return spot ? crop(scene, spot.x + spot.w / 2, spot.y + spot.h / 2 - 1, ROW.w, ROW.h) : crop(scene, 120, 100, ROW.w, ROW.h);
    }
    // um nível: a sala com ele e sem ele; o objeto que chegou fica aceso
    const stage = Number(key);
    const size = stage >= 3 ? ROW : ITEM;
    const now = levelRoom(stage);
    const changed = whatChanged(now, levelRoom(stage - 1));
    return changed ? crop(now, changed.cx, changed.cy, size.w, size.h, changed.lit) : crop(now, 72, 80, size.w, size.h);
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
// estante, do pé para a tampa (draw.ts, filmTones). `gold` = a tampa dourada
// de quem levou nota 9 ou 10.
const FilmChip: React.FC<{ color: string; size: FilmSize; gold?: boolean }> = ({ color, size, gold = false }) => {
  const tones = filmTones(color, size);
  return (
    <span aria-hidden className="grid h-[30px] w-[20px] shrink-0 grid-rows-3 overflow-hidden rounded-[2px]" style={{ boxShadow: `0 0 0 2px ${DARK}` }}>
      <span style={{ background: gold ? GOLD : tones.lid }} />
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

const PAGE_PAPER = 'radial-gradient(120% 90% at 50% 38%, #F8F1DE 0%, #F3EAD3 55%, #E8DBBC 100%)';
// o pé da folha, onde fica o número da página
const FOOT = 16;

// Uma página de papel. side: de que lado da lombada ela fica ('single' = a
// página única do celular).
//
// 30/11/2026: a página NÃO rola (o Bruno: "ele é um livro horizontal que além
// de passar páginas para o lado esta possibilitando 'scrollar' as páginas para
// baixo, o que não faz muito sentido"). O conteúdo de cada página foi escrito
// para caber; como rede de segurança, se ele ficar mais alto que a folha (tela
// muito baixa, letra do aparelho aumentada, um texto que quebrou em mais
// linhas), a folha o encolhe por igual até caber, sem cortar nada. Saíram a
// rolagem por dentro e a seta "há mais para baixo".
type Side = 'left' | 'right' | 'single';
const Paper: React.FC<{ side: Side; pad: number; number: number | null; children: React.ReactNode }> = ({ side, pad, number, children }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const measure = () => {
      // scrollHeight é a altura de verdade do conteúdo (o transform não muda)
      const room = box.clientHeight;
      const need = inner.scrollHeight;
      const next = need > room + 1 ? Math.max(0.45, room / need) : 1;
      setFit((now) => (Math.abs(now - next) < 0.004 ? now : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      className={`relative h-full w-full overflow-hidden ${side === 'left' ? 'rounded-l-[5px]' : side === 'right' ? 'rounded-r-[5px]' : 'rounded-[5px]'}`}
      style={{ background: PAGE_PAPER, color: INK, boxShadow: side === 'left' ? '-1px 0 0 #D9CDAE, -3px 0 0 #EADFC3, -4px 0 0 #CFC2A0' : '1px 0 0 #D9CDAE, 3px 0 0 #EADFC3, 4px 0 0 #CFC2A0' }}
    >
      <div ref={boxRef} data-guide-page className="absolute overflow-hidden" style={{ top: pad, left: pad, right: pad, bottom: pad + (number !== null ? FOOT : 0) }}>
        <div ref={innerRef} data-guide-fit={fit < 1 ? fit.toFixed(3) : undefined} style={fit < 1 ? { transform: `scale(${fit})`, transformOrigin: 'top center' } : undefined}>
          {children}
        </div>
      </div>
      {/* a sombra da lombada */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 w-[9%] ${side === 'left' ? 'right-0' : 'left-0'}`}
        style={{ background: `linear-gradient(${side === 'left' ? 270 : 90}deg, rgba(34,27,54,${side === 'single' ? 0.12 : 0.17}), rgba(34,27,54,0.04) 50%, transparent)` }}
      />
      {number !== null && (
        <span aria-hidden className={`pointer-events-none absolute bottom-[8px] text-[12px] ${side === 'left' ? 'left-4' : 'right-4'}`} style={{ color: INK_SOFT }}>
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
  const pageH = Math.max(220, spread ? Math.min(640, room - 28) : Math.min(720, room - 20));
  const pad = spread ? 28 : vw < 360 ? 14 : 18;
  const inner = pageW - pad * 2;
  // a altura útil de uma página (sem as margens e o pé do número) e se ela é
  // das baixas: nas baixas saem as frases de apoio e os espaços encolhem
  const innerH = pageH - pad * 2 - FOOT;
  const tight = innerH < 480;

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
  const stops = spread ? 3 : 5;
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
  const onPersonas = shown === last;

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
  const heading = (text: string) => (
    <h3 className={`${spread ? 'text-[26px]' : 'text-[23px]'} leading-[1.05]`} style={PIXEL}>
      {text}
    </h3>
  );
  const body = (text: string, className = '') => <p className={`text-[14.5px] leading-[1.45] ${className}`}>{text}</p>;
  const note = (text: string, className = '') => (
    <p className={`text-[13px] leading-[1.45] ${className}`} style={{ color: INK_SOFT }}>
      {text}
    </p>
  );
  // o quadrinho escuro de um item, com o desenho dentro
  const frame = (key: string, label?: string) => (
    <span className="block shrink-0 rounded-[3px] p-[3px]" style={{ background: DARK, boxShadow: `0 0 0 1.5px ${GOLD_INK}` }}>
      <Pixels source={art(key)} k={2} label={label} />
    </span>
  );
  const tile = (letter: string | null) => (
    <span aria-hidden className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[4px] text-[12px] leading-none" style={{ ...PIXEL, color: letter ? (MOOD_BY_LETTER[letter]?.color ?? MIST) : PAPER, background: INK }}>
      {letter ? showLetter(letter) : '+'}
    </span>
  );

  // ---- 1. as evoluções: o ovo, a lagarta e os dez níveis do estúdio ----
  // (estágio 0 = ovo, 1 = lagarta; do 2 em diante, o nível é o estágio − 1)
  const statusOf = (stage: number): Status => (st.stage > stage ? 'past' : st.stage === stage ? 'here' : 'future');
  const stageRow = (stage: number) => {
    const level = stage - 1;
    const key = stage === 0 ? 'egg' : stage === 1 ? 'larva' : `level${level}`;
    const status = statusOf(stage);
    const color = status === 'past' ? PAST : status === 'here' ? HERE : FUTURE;
    const Icon = status === 'past' ? Check : status === 'here' ? MapPin : Hourglass;
    const needs = stage === 0 ? g('needs.egg') : stage === 1 ? g('needs.larva') : level === 1 ? g('needs.born') : g('needs.titles', { n: whole(LEVEL_AT[level]) });
    const brings = stage === 0 ? g('brings.egg') : stage === 1 ? g('brings.larva') : g(level === 1 ? 'brings.born' : 'brings.item', { item: t(`personaWorld.furniture.${FURNITURE[level]}`) });
    const left = status === 'future' && st.hasTrio && level >= 2 ? Math.max(1, LEVEL_AT[level] - st.rated) : null;
    const state = status === 'past' ? g('status.past') : status === 'here' ? (isOwn ? g('status.hereOwn') : g('status.hereOther', { name })) : left ? g('status.left', { count: left, left: whole(left) }) : g('status.future');
    return (
      <li key={key} className={`flex items-center gap-3 rounded-[6px] ${level >= 2 ? 'p-[3px]' : 'p-[5px]'}`} style={status === 'here' ? { background: 'rgba(181,23,158,0.09)', boxShadow: `inset 0 0 0 1.5px ${HERE}` } : undefined}>
        {frame(stage >= 2 ? String(stage) : key)}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={`${level >= 2 ? 'text-[16px]' : 'text-[17px]'} leading-tight`} style={PIXEL}>
              {level >= 2 ? t('personaWorld.level.short', { n: level }) : levelText(t, { level: Math.max(0, level), stage })}
            </span>
            <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold leading-tight" style={{ color }}>
              <Icon className="h-[13px] w-[13px] shrink-0" aria-hidden />
              {state}
            </span>
          </p>
          <p className={`${level >= 2 ? 'text-[12.5px]' : 'mt-[2px] text-[13px]'} leading-snug`} style={{ color: INK_SOFT }}>
            {needs}
          </p>
          <p className={`${level >= 2 ? 'text-[13px]' : 'text-[13.5px]'} font-semibold leading-snug`}>{brings}</p>
        </div>
      </li>
    );
  };
  const todayBox = () => {
    const threshold = world.persona?.threshold || PERSONA_THRESHOLD;
    const line =
      st.stage === 0
        ? g('today.egg')
        : st.stage === 1
          ? g('today.larva', { counted: world.counted, threshold })
          : st.nextAt
            ? g('today.level', { count: st.toNext, level: st.level, rated: whole(st.rated), left: whole(st.toNext), next: st.level + 1 })
            : g('today.max', { level: st.level, rated: whole(st.rated) });
    const bar = st.stage === 0 ? 0 : st.levelBar;
    return (
      <div className="mt-3 rounded-[6px] px-3 py-2.5" style={{ background: 'rgba(34,27,54,0.07)' }}>
        <p className="text-[12.5px] font-semibold" style={{ color: HERE }}>
          {isOwn ? g('today.labelOwn') : g('today.labelOther', { name })}
        </p>
        <p className="mt-[2px] text-[14px] leading-snug">{line}</p>
        <div className="mt-2 h-[6px] overflow-hidden rounded-full" style={{ background: 'rgba(34,27,54,0.14)' }} aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${Math.round(bar * 100)}%`, background: HERE }} />
        </div>
      </div>
    );
  };

  // ---- 2. do nível 2 ao 10: um quadro por nível, de dois em dois ----
  // O nível 2 ocupa a linha inteira: traz a poltrona e a mesa de pôquer (duas fotos).
  const levelCell = (level: number) => {
    const stage = level + 1;
    const status = statusOf(stage);
    const both = level === 2;
    const brings = both ? g('evolutions.and', { a: t('personaWorld.furniture.armchair'), b: t('studio.items.table') }) : t(`personaWorld.furniture.${FURNITURE[level]}`);
    return (
      <li
        key={level}
        className={`flex min-w-0 items-center gap-2 rounded-[6px] p-[3px] ${both ? 'col-span-2' : ''}`}
        style={status === 'here' ? { background: 'rgba(181,23,158,0.09)', boxShadow: `inset 0 0 0 1.5px ${HERE}` } : undefined}
      >
        {frame(String(stage))}
        {both && frame('table')}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[15px] leading-tight" style={PIXEL}>
            {t('personaWorld.level.short', { n: level })}
            {status === 'past' && <Check className="h-[13px] w-[13px] shrink-0" style={{ color: PAST }} role="img" aria-label={g('status.past')} />}
            {status === 'here' && <MapPin className="h-[13px] w-[13px] shrink-0" style={{ color: HERE }} role="img" aria-label={isOwn ? g('status.hereOwn') : g('status.hereOther', { name })} />}
          </p>
          <p className="text-[12px] leading-snug" style={{ color: INK_SOFT }}>
            {g('needs.short', { n: whole(LEVEL_AT[level]) })}
          </p>
          <p className="text-[12.5px] font-semibold leading-[1.25] first-letter:uppercase">{brings}</p>
        </div>
      </li>
    );
  };

  // ---- 4. o gráfico das nove prateleiras ----
  const chart = () => {
    const strongest = Math.max(1, ...st.rank.map((letter) => st.score[letter]));
    return (
      <ul className={`grid ${tight ? 'mt-2 gap-[2px]' : 'mt-3 gap-[7px]'}`}>
        {st.rank.map((letter) => {
          const mood = MOOD_BY_LETTER[letter];
          const position = st.trio.indexOf(letter);
          return (
            <li key={letter} className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-2 text-[13.5px]">
              {tile(letter)}
              <span className="min-w-0 truncate font-semibold">
                {t(mood.labelKey)}
                {position >= 0 && (
                  <span className="ml-1.5 text-[12px] font-normal" style={{ color: INK_SOFT }}>
                    {t('personaWorld.always.trioRank', { rank: position + 1 })}
                  </span>
                )}
              </span>
              <span className="text-[12.5px] tabular-nums" style={{ color: INK_SOFT }}>
                {t('oracle.persona.films', { count: st.films[letter] })}
              </span>
              <span className="col-span-2 col-start-2 block h-[8px] overflow-hidden rounded-[2px]" style={{ background: 'rgba(34,27,54,0.12)' }} aria-hidden>
                <span className="block h-full" style={{ width: `${(st.score[letter] / strongest) * 100}%`, background: mood.color, boxShadow: 'inset 0 0 0 1px rgba(34,27,54,0.45)' }} />
              </span>
            </li>
          );
        })}
      </ul>
    );
  };
  // ---- 5. as personalidades: o teclado das nove prateleiras ----
  const KEY_SHADOW = '#0D0919';
  const typedSlot = (index: number) => {
    const letter = typed[index];
    const mood = letter ? MOOD_BY_LETTER[letter] : null;
    return (
      <span
        key={index}
        role="img"
        aria-label={mood ? (t(mood.labelKey) as string) : g('personas.slot')}
        className="grid h-11 w-11 place-items-center rounded-[5px] text-[24px] leading-none"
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
              className={`flex ${tight ? 'h-[40px]' : 'h-[46px]'} min-w-0 items-center gap-1 rounded-[5px] px-1.5 text-left transition ${on ? 'translate-y-[2px]' : ''} ${FOCUS_RING}`}
              style={on ? { background: mood.color, color: INK, boxShadow: `inset 0 0 0 2px ${INK}` } : { background: INK, color: PAPER, boxShadow: `0 3px 0 ${KEY_SHADOW}` }}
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
  // A personalidade do código digitado: grande (a página ao lado, no
  // computador) ou em linha (embaixo do teclado, no celular).
  const personaFace = (big: boolean) => {
    const missing = 3 - typed.length;
    // o retrato grande cabe na altura que sobra depois dos textos
    const cardW = Math.round(clamp((innerH - (tight ? 200 : 290) - 44) / 1.25, 104, Math.min(210, inner - 40)));
    if (!found) {
      const line = catalog.length === 0 ? g('personas.loading') : typed.length === 0 ? g('personas.start') : missing > 0 ? g('personas.missing', { count: missing }) : g('personas.unknown');
      if (!big) {
        return (
          <p className="mt-3 rounded-[6px] px-3 py-3 text-center text-[13.5px] leading-snug" style={{ background: 'rgba(34,27,54,0.07)', color: INK_SOFT }}>
            {line}
          </p>
        );
      }
      return (
        <div className="flex flex-col items-center text-center">
          <span aria-hidden className="grid place-items-center rounded-[14px] text-[64px] leading-none" style={{ ...PIXEL, width: cardW, height: Math.round(cardW * 1.25), color: 'rgba(91,79,110,0.45)', background: 'rgba(34,27,54,0.05)', boxShadow: 'inset 0 0 0 2px rgba(91,79,110,0.35)' }}>
            ?
          </span>
          <div className="mt-3">{heading(g('personas.who'))}</div>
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
        <div data-no-turn className="mt-3 flex items-center gap-3 rounded-[6px] p-2" style={{ background: 'rgba(34,27,54,0.07)' }}>
          <span className="block w-[68px] shrink-0">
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
      );
    }
    return (
      // (3 px em cima: o aro de "é a sua" passa da borda do retrato e a folha corta o que sai dela)
      <div className="flex flex-col items-center pt-[3px] text-center">
        <span className="block" style={{ width: cardW }}>
          <PersonaCard persona={found} code={code} eager ring={mine ? HERE : undefined} alt="" />
        </span>
        {badge && (
          <p className="mt-2 text-[12.5px] font-semibold leading-tight" style={{ color: HERE }}>
            {badge}
          </p>
        )}
        <h3 className="mt-2 text-[22px] leading-[1.08]" style={PIXEL}>
          {text.title}
        </h3>
        {!text.sameAsFilm && <p className="mt-1 text-[13.5px] font-semibold leading-snug">{text.character}</p>}
        <p className={`${text.sameAsFilm ? 'mt-1 font-semibold' : ''} text-[13px] leading-snug`} style={text.sameAsFilm ? undefined : { color: INK_SOFT }}>
          {text.filmWithYear}
        </p>
        {!tight && text.blurb && (
          <p className="mt-2 text-[13px] leading-[1.45]" style={{ color: INK_SOFT, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {text.blurb}
          </p>
        )}
        {open}
      </div>
    );
  };

  // ---- as páginas, uma a uma ----
  const evolutionsPage = () => (
    <>
      {heading(g('evolutions.title'))}
      {!tight && body(g('evolutions.intro'), 'mt-2')}
      {todayBox()}
      <ul className={`mt-3 grid ${tight ? 'gap-[2px]' : 'gap-[6px]'}`}>{[0, 1, 2].map(stageRow)}</ul>
    </>
  );
  const levelsPage = () => (
    <>
      {heading(g('evolutions.levels'))}
      {/* as cinco linhas se espalham pela altura que a página tem (sem passar dela) */}
      <ul className="mt-2.5 grid grid-cols-2 gap-x-2" style={{ rowGap: clamp(Math.floor((innerH - 34 - 5 * 84) / 5), 2, 20) }}>
        {Array.from({ length: MAX_LEVEL - 1 }, (_, i) => i + 2).map(levelCell)}
      </ul>
    </>
  );
  const shelvesPage = () => {
    // Com altura, a estante fica grande no meio e a legenda embaixo; numa
    // página baixa, a estante menor e a legenda ao lado.
    const stacked = innerH >= 500;
    const k = stacked ? clamp(Math.floor((innerH - 250) / SHELVES.h), 2, Math.min(3, Math.floor((inner - 8) / SHELVES.w))) : 2;
    const mood = MOOD_BY_LETTER[st.rank[0]] ?? MOOD_BY_LETTER.M;
    const row = (chip: React.ReactNode, text: string) => (
      <li className="flex items-center gap-2.5">
        {chip}
        <span className="text-[13px] leading-snug">{text}</span>
      </li>
    );
    const legend = (
      <ul className={stacked ? 'mt-3 grid grid-cols-2 gap-x-3 gap-y-[9px]' : 'grid min-w-0 flex-1 gap-[9px]'}>
        {row(<FilmChip color={mood.color} size="one" />, g('shelves.one'))}
        {row(<FilmChip color={mood.color} size="ten" />, g('shelves.ten'))}
        {row(<FilmChip color={mood.color} size="hundred" />, g('shelves.hundred'))}
        {row(<FilmChip color={mood.color} size="one" gold />, g('shelves.lid'))}
      </ul>
    );
    const photo = (
      <span className="block shrink-0 rounded-[3px] p-1" style={{ background: DARK, boxShadow: `0 0 0 2px ${GOLD_INK}` }}>
        <Pixels source={art('shelves')} k={k} label={g('shelves.caption')} />
      </span>
    );
    return (
      <>
        {heading(g('shelves.title'))}
        {body(g('shelves.intro'), 'mt-2')}
        {stacked ? (
          <>
            <div className="mt-3 flex justify-center">{photo}</div>
            {legend}
          </>
        ) : (
          <div className="mt-3 flex items-center gap-3">
            {photo}
            {legend}
          </div>
        )}
        {note(g('shelves.frame'), 'mt-3')}
        {!tight && note(g(isOwn ? 'shelves.room' : 'shelves.roomOther'), 'mt-1')}
      </>
    );
  };
  const keptPage = () => (
    <>
      {heading(g('kept.title'))}
      {body(t('personaWorld.always.lead', { count: st.rated }), tight ? 'mt-1' : 'mt-2')}
      {chart()}
      {st.out > 0 && note(t('personaWorld.always.outside', { count: st.out }), tight ? 'mt-1.5' : 'mt-3')}
    </>
  );
  const personasPage = () => (
    <>
      {heading(g('personas.title'))}
      {(!tight || spread) && body(g('personas.intro'), 'mt-2')}
      <div className="mt-3">{keyboard()}</div>
      <p className="sr-only" aria-live="polite">
        {found ? g('personas.result', { code: showCode(typed.join('')), title: personaText(found, i18n.language).title, character: personaText(found, i18n.language).character }) : ''}
      </p>
      {spread ? (
        <>
          {note(g('personas.beside'), 'mt-3')}
          {!tight && note(g('personas.born'), 'mt-2')}
        </>
      ) : (
        personaFace(false)
      )}
    </>
  );
  const pages: { title: string; node: () => React.ReactNode }[] = [
    { title: g('evolutions.title'), node: evolutionsPage },
    { title: g('evolutions.levels'), node: levelsPage },
    { title: g('shelves.title'), node: shelvesPage },
    { title: g('kept.title'), node: keptPage },
    { title: g('personas.title'), node: personasPage },
    // só no computador: a personalidade, na página ao lado do teclado
    { title: g('personas.title'), node: () => personaFace(true) },
  ];
  // o assunto de cada parada (o que o leitor de tela anuncia)
  const titles = spread ? [pages[0].title, pages[2].title, pages[4].title] : pages.slice(0, 5).map((entry) => entry.title);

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
