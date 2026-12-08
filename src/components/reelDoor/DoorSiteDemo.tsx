import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bell, Clapperboard, Eye, Home, Library, Link2, Search, User, Users } from 'lucide-react';
import { LogoLockup, LogoMark, LogoWordmark } from '../Logo';
import PosterArt, { RarityTag } from '../posterJackpot/PosterArt';
import { ChipFace } from '../posterJackpot/Chips';
import { HAND_ROWS, HAND_SCALE } from './DoorDemo';
import { INK, MIST, ORACLE_BY_ID, PAPER, PIXEL, ratingTone, withAlpha } from '../../lib/oracleTheme';
import { RARITY_META } from '../../lib/posterJackpot';
import { tmdbImage } from '../../lib/tmdbImage';
import { cardPoster, cardTitle, type DoorCard, type ReelDoor } from '../../lib/reelDoor';
import type { DoorCopy } from './copy';

// O passeio pelo site (08/12/2026): o fundo do reel QUERO.
//
// Pedido do Bruno: no fim do clipe, a narração diz o que o CineOracle é ("Todo
// dia você recebe indicações feitas pro seu gosto, coleciona pôsteres e
// encontra pessoas com o gosto parecido com o seu. Link na bio, ou comenta
// QUERO…"), e o fundo mostra o site funcionando no mesmo ritmo. É o modo
// demonstração da porta com demo_scene 'site' (cineoracle.com/quero?demo=1) ou
// de qualquer porta com &cena=site. Um laço de 19 s, no tempo da narração do
// ElevenLabs (~2,9 palavras por segundo):
//    0,0 s  a biblioteca: pôsteres com as notas, a mãozinha rola
//    3,4 s  a marca: o logotipo e as cartas dos três oráculos
//    6,9 s  "Do oráculo para você": Bogart e depois Fincher indicam, com a nota
//           prevista (a mãozinha passa de um para o outro)
//   10,2 s  o Poster Jackpot: a mãozinha gira, sai um pôster lendário
//   12,1 s  os stories dos amigos, com a % de conexão
//   14,9 s  "comenta QUERO", o link da bio e o convite especial
// Os pôsteres são os do baralho da porta (títulos muito conhecidos). Tudo é
// desenhado num quadro fixo de 390 × 694 e ampliado para a tela, para a cena
// ser a mesma em qualquer tamanho; o tempo sai de um relógio só (sem animação
// de CSS), então o mesmo instante dá sempre o mesmo quadro.
// Parâmetros (os mesmos da demo da porta): &ritmo=0.5 a 2, &topo=1 (tudo na
// metade de cima, sem a barra de baixo), &palavra=, e &t=12.4 (para no segundo
// 12,4: serve para conferir um quadro).

const W = 390;
const H = 694;
const FADE = 200;
export const SITE_DEMO_MS = 19000;

const T = {
  brand: 3400,
  rec: 6900,
  recSwap: 8250,
  jackpot: 10200,
  spinTap: 10260,
  spinStart: 10380,
  spinStop: 11050,
  stories: 12100,
  storyOpen: 12420,
  storyNext: 13700,
  end: 14900,
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x: number) => {
  const v = clamp01(x);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};
const easeBack = (x: number) => {
  const v = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2);
};
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;

// opacidade de uma cena com a passagem cruzada entre as vizinhas
const sceneAlpha = (t: number, start: number, end: number) => {
  const a = start <= 0 ? 1 : clamp01((t - (start - FADE)) / (2 * FADE));
  const b = end >= SITE_DEMO_MS ? 1 : clamp01((end + FADE - t) / (2 * FADE));
  return Math.min(a, b);
};

// ---- a mãozinha: onde a ponta do dedo está em cada instante ----
type HandKey = { at: number; x: number; y: number; down?: boolean };
const HAND_PATHS: HandKey[][] = [
  // a biblioteca: arrasta para cima
  [
    { at: 1900, x: 336, y: 640 },
    { at: 2250, x: 292, y: 520 },
    { at: 2350, x: 292, y: 520, down: true },
    { at: 3050, x: 292, y: 372, down: true },
    { at: 3250, x: 306, y: 400 },
  ],
  // os oráculos: desliza para o próximo palpite
  [
    { at: 7700, x: 360, y: 650 },
    { at: 8150, x: 300, y: 330 },
    { at: T.recSwap, x: 300, y: 330, down: true },
    { at: 8600, x: 96, y: 330, down: true },
    { at: 8800, x: 120, y: 372 },
  ],
  // o Jackpot: toca em Girar
  [
    { at: 9900, x: 330, y: 650 },
    { at: 10230, x: 196, y: 448 },
    { at: T.spinTap, x: 196, y: 448, down: true },
    { at: T.spinStart, x: 196, y: 448 },
    { at: 10650, x: 318, y: 640 },
  ],
  // os stories: abre o do primeiro amigo e passa para o próximo
  [
    { at: 11950, x: 250, y: 420 },
    { at: 12230, x: 53, y: 152 },
    { at: 12260, x: 53, y: 152, down: true },
    { at: T.storyOpen, x: 53, y: 152 },
    { at: 13450, x: 322, y: 356 },
    { at: 13600, x: 322, y: 356, down: true },
    { at: T.storyNext, x: 322, y: 356 },
    { at: 13950, x: 384, y: 560 },
  ],
];

const handAt = (t: number): { x: number; y: number; down: boolean; alpha: number; ripple: number | null } | null => {
  for (const keys of HAND_PATHS) {
    const first = keys[0];
    const last = keys[keys.length - 1];
    if (t < first.at - 150 || t > last.at + 150) continue;
    const alpha = Math.min(seg(t, first.at - 150, first.at + 50), 1 - seg(t, last.at - 50, last.at + 150));
    let x = first.x;
    let y = first.y;
    let down = false;
    for (let k = 0; k < keys.length; k += 1) {
      const a = keys[k];
      const b = keys[k + 1];
      if (!b) {
        x = a.x;
        y = a.y;
        break;
      }
      if (t < a.at) break;
      if (t <= b.at) {
        const p = easeInOut(seg(t, a.at, b.at));
        x = lerp(a.x, b.x, p);
        y = lerp(a.y, b.y, p);
        down = Boolean(a.down);
        break;
      }
    }
    // o círculo do toque: nasce quando o dedo desce
    let ripple: number | null = null;
    for (let k = 0; k < keys.length; k += 1) {
      if (keys[k].down && !keys[k - 1]?.down && t >= keys[k].at && t < keys[k].at + 420) ripple = (t - keys[k].at) / 420;
    }
    return { x, y, down, alpha, ripple };
  }
  return null;
};

const HAND_W = HAND_ROWS[0].length * HAND_SCALE;
const HAND_H = HAND_ROWS.length * HAND_SCALE;
const HAND_TIP = 4.5 * HAND_SCALE;

const PixelHand: React.FC<{ x: number; y: number; down: boolean; alpha: number; ripple: number | null }> = ({ x, y, down, alpha, ripple }) => (
  <>
    {ripple !== null && (
      <span
        className="absolute rounded-full"
        style={{
          left: x - 28,
          top: y - 28,
          width: 56,
          height: 56,
          boxShadow: `0 0 0 2px ${withAlpha('#F3EAD3', 0.85 * (1 - ripple))}`,
          transform: `scale(${0.3 + ripple * 0.9})`,
          opacity: alpha,
          zIndex: 20,
        }}
      />
    )}
    <span
      className="absolute"
      style={{
        left: 0,
        top: 0,
        transform: `translate(${x - HAND_TIP}px, ${y - 2}px)`,
        opacity: alpha,
        filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.55))',
        zIndex: 21,
      }}
    >
      <svg
        width={HAND_W}
        height={HAND_H}
        viewBox={`0 0 ${HAND_ROWS[0].length} ${HAND_ROWS.length}`}
        shapeRendering="crispEdges"
        style={{ transform: down ? 'scale(0.86) translateY(3px)' : 'none', transformOrigin: `${HAND_TIP}px 4px` }}
      >
        {HAND_ROWS.flatMap((row, ry) =>
          row.split('').map((c, rx) => (c === '.' ? null : <rect key={`${rx}:${ry}`} x={rx} y={ry} width={1} height={1} fill={c === 'K' ? '#2B1A4A' : '#F3EAD3'} />)),
        )}
      </svg>
    </span>
  </>
);

// ---- os títulos que aparecem ----
const WALL_RATINGS = [10, 9, 8, 10, 7, 9, 8, 10, 9, 6, 8, 9];
const REC_IDS = [157336, 550]; // Interestelar (Bogart), Clube da Luta (Fincher)
const REC_SCORES = [9.4, 9.1];
const JACKPOT_ID = 603; // Matrix
const STORY_IDS = [278, 155]; // Um Sonho de Liberdade, Batman: O Cavaleiro das Trevas
const FRIENDS = [
  { name: 'marina.cine', avatar: '/avatar-raposa.webp' },
  { name: 'leo_filmes', avatar: '/avatar-sapo.webp' },
  { name: 'duda.assiste', avatar: '/avatar-cobra.webp' },
  { name: 'bia.series', avatar: null },
  { name: 'joao.cine', avatar: null },
];
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
  const dist = 120 + ((i * 37) % 60);
  return { dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist, size: 6 + ((i * 13) % 7), color: i % 3 === 0 ? '#FFC83D' : i % 3 === 1 ? '#FFE8A3' : '#F472B6' };
});

const big = (card: DoorCard | null, language: string) => {
  const path = card ? cardPoster(card, language) : null;
  return path ? tmdbImage(path, 'w500') : '';
};
const small = (card: DoorCard | null, language: string) => {
  const path = card ? cardPoster(card, language) : null;
  return path ? tmdbImage(path, 'w342') : '';
};

interface DoorSiteDemoProps {
  door: ReelDoor;
  word: string;
  speed: number;
  top?: boolean;
  language: string;
  copy: DoorCopy;
  // as fichas especiais do convite (o bilhete do fim)
  reward: number;
  // para num instante (ms), para conferir um quadro
  freezeAt?: number | null;
}

const DoorSiteDemo: React.FC<DoorSiteDemoProps> = ({ door, word, speed, top = false, language, copy, reward, freezeAt = null }) => {
  const pt = language.startsWith('pt');
  const fmt = (n: number) => (pt ? n.toFixed(1).replace('.', ',') : n.toFixed(1));

  // ---- os títulos ----
  const picks = useMemo(() => {
    const deck = door.deck;
    const at = (i: number): DoorCard | null => (deck.length ? deck[i % deck.length] : null);
    const byId = (id: number, fallback: number) => deck.find((c) => c.tmdbId === id) ?? at(fallback);
    const recs = REC_IDS.map((id, i) => byId(id, 3 + i * 6));
    const jackpot = byId(JACKPOT_ID, 18);
    const stories = STORY_IDS.map((id, i) => byId(id, 4 + i));
    const special = new Set([...recs, jackpot, ...stories].filter(Boolean).map((c) => `${c!.mediaType}:${c!.tmdbId}`));
    const rest = deck.filter((c) => !special.has(`${c.mediaType}:${c.tmdbId}`));
    const wall = Array.from({ length: 12 }, (_, i) => rest[i] ?? at(i));
    const strip = [...wall.slice(2, 10).reverse(), jackpot];
    return { recs, jackpot, stories, wall, strip };
  }, [door.deck]);

  // ---- carregar as imagens antes de começar (para a gravação não pegar buracos) ----
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const urls = new Set<string>([
      ...picks.wall.map((c) => small(c, language)),
      ...picks.strip.map((c) => big(c, language)),
      ...picks.recs.map((c) => big(c, language)),
      ...picks.stories.map((c) => big(c, language)),
      ...['bogart', 'fincher', 'cypher'].map((id) => ORACLE_BY_ID[id as 'bogart'].img),
      ORACLE_BY_ID.bogart.avatar,
      ORACLE_BY_ID.fincher.avatar,
      ...FRIENDS.map((f) => f.avatar || ''),
    ]);
    urls.delete('');
    let alive = true;
    const loads = [...urls].map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = src;
        }),
    );
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 6000));
    void Promise.race([Promise.all(loads).then(() => undefined), timeout]).then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [picks, language]);

  // ---- o relógio ----
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!ready) return undefined;
    if (freezeAt !== null) {
      setNow(Math.max(0, Math.min(SITE_DEMO_MS - 1, freezeAt)));
      return undefined;
    }
    const start = performance.now();
    let id = 0;
    const tick = () => {
      setNow(((performance.now() - start) * speed) % SITE_DEMO_MS);
      id = window.requestAnimationFrame(tick);
    };
    id = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(id);
  }, [ready, speed, freezeAt]);

  // ---- o quadro de 390 × 694, ampliado para a tela ----
  const frame = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ scale: 1, left: 0, top: 0 });
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return undefined;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (top) {
        const scale = Math.min(w / W, (h * 0.5) / 600);
        setBox({ scale, left: (w - W * scale) / 2, top: 0 });
      } else {
        const scale = Math.min(w / W, h / H);
        setBox({ scale, left: (w - W * scale) / 2, top: (h - H * scale) / 2 });
      }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    window.addEventListener('resize', fit);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [top]);

  const t = now;
  const hand = ready ? handAt(t) : null;

  // as cenas
  const aLib = sceneAlpha(t, 0, T.brand);
  const aBrand = sceneAlpha(t, T.brand, T.rec);
  const aRec = sceneAlpha(t, T.rec, T.jackpot);
  const aJack = sceneAlpha(t, T.jackpot, T.stories);
  const aStory = sceneAlpha(t, T.stories, T.end);
  const aEnd = sceneAlpha(t, T.end, SITE_DEMO_MS);
  const aChrome = Math.max(aLib, sceneAlpha(t, T.rec, T.end));

  // a lente da barra de baixo: Biblioteca → Oráculo → Início (Jackpot) → Social
  const lens = (() => {
    if (t < T.jackpot - 120) return t < T.brand ? 1 : 2;
    if (t < T.stories - 120) return lerp(2, 0, easeInOut(seg(t, T.jackpot - 120, T.jackpot + 200)));
    return lerp(0, 3, easeInOut(seg(t, T.stories - 120, T.stories + 220)));
  })();

  const background =
    'radial-gradient(ellipse 90% 55% at 70% 0%, rgba(139,92,246,0.22), transparent 62%), radial-gradient(ellipse 80% 45% at 10% 100%, rgba(217,70,239,0.14), transparent 60%), #120D22';

  return (
    <div className="rd-demo-stage fixed inset-0 z-[60] grid place-items-center bg-black" aria-hidden>
      <div ref={frame} className="rd-demo-frame relative overflow-hidden" style={{ background }}>
        {ready && (
          <div
            className="absolute"
            style={{ left: box.left, top: box.top, width: W, height: H, transform: `scale(${box.scale})`, transformOrigin: 'top left' }}
          >
            {/* luz que passeia ao fundo */}
            <span
              className="absolute rounded-full"
              style={{
                left: 40 + Math.sin(t / 2600) * 60,
                top: 180 + Math.cos(t / 3100) * 50,
                width: 320,
                height: 320,
                background: 'radial-gradient(circle, rgba(139,92,246,0.18), transparent 65%)',
                pointerEvents: 'none',
              }}
            />

            {aLib > 0 && <LibraryScene t={t} alpha={aLib} copy={copy} wall={picks.wall} language={language} />}
            {aBrand > 0 && <BrandScene t={t} alpha={aBrand} />}
            {aRec > 0 && <OracleScene t={t} alpha={aRec} copy={copy} recs={picks.recs} language={language} fmt={fmt} />}
            {aJack > 0 && <JackpotScene t={t} alpha={aJack} copy={copy} strip={picks.strip} target={picks.jackpot} language={language} />}
            {aStory > 0 && <StoriesScene t={t} alpha={aStory} copy={copy} stories={picks.stories} language={language} />}
            {aEnd > 0 && <EndScene t={t} alpha={aEnd} copy={copy} word={word} reward={reward} />}

            {aChrome > 0 && <Chrome alpha={aChrome} lens={lens} dock={!top} />}

            {hand && <PixelHand {...hand} />}
          </div>
        )}
      </div>
    </div>
  );
};

// ---- a moldura do site: a barra de cima e a de baixo ----
const ORACLE_RING = `conic-gradient(${ORACLE_BY_ID.bogart.color}, ${ORACLE_BY_ID.fincher.color}, ${ORACLE_BY_ID.cypher.color}, ${ORACLE_BY_ID.bogart.color})`;
const TABS = [Home, Library, Eye, Users, User];

const Chrome: React.FC<{ alpha: number; lens: number; dock: boolean }> = ({ alpha, lens, dock }) => (
  <div className="absolute inset-0" style={{ opacity: alpha, pointerEvents: 'none', zIndex: 10 }}>
    <div className="absolute flex items-center justify-between" style={{ left: 16, right: 16, top: 12, height: 40 }}>
      <LogoMark className="h-7 w-auto" />
      <span className="absolute left-1/2 -translate-x-1/2">
        <LogoWordmark className="h-[15px] w-auto" />
      </span>
      <span className="flex items-center gap-4" style={{ color: PAPER }}>
        <Clapperboard className="w-[22px] h-[22px]" strokeWidth={1.9} />
        <Bell className="w-[22px] h-[22px]" strokeWidth={1.9} />
      </span>
    </div>
    {dock && (
      <>
        <div
          className="absolute rounded-full"
          style={{
            left: 12,
            top: 614,
            width: 292,
            height: 64,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.1), rgba(255,255,255,0.03) 55%), rgba(26,19,48,0.9)',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12), 0 10px 30px rgba(0,0,0,0.45)',
          }}
        >
          <span
            className="absolute rounded-full"
            style={{
              left: 8 + lens * 55.2,
              top: 6,
              width: 52,
              height: 52,
              background: 'linear-gradient(180deg, rgba(167,139,250,0.34), rgba(139,92,246,0.2))',
              boxShadow: 'inset 0 0 0 1px rgba(196,181,253,0.35), inset 0 1px 0 rgba(255,255,255,0.12)',
            }}
          />
          {TABS.map((Icon, i) => {
            const active = Math.abs(lens - i) < 0.5;
            return (
              <span key={i} className="absolute grid place-items-center" style={{ left: 8 + i * 55.2, top: 6, width: 52, height: 52 }}>
                <Icon className="w-6 h-6" strokeWidth={active ? 2.4 : 1.9} style={{ color: active ? PAPER : MIST }} />
              </span>
            );
          })}
        </div>
        <div
          className="absolute grid place-items-center rounded-full"
          style={{
            left: 314,
            top: 614,
            width: 64,
            height: 64,
            color: PAPER,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.1), rgba(255,255,255,0.03) 55%), rgba(26,19,48,0.9)',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12), 0 10px 30px rgba(0,0,0,0.45)',
          }}
        >
          <span
            className="absolute rounded-full"
            style={{
              inset: 3,
              opacity: 0.8,
              background: ORACLE_RING,
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px))',
            }}
          />
          <Search className="relative w-6 h-6" strokeWidth={2.2} />
        </div>
      </>
    )}
  </div>
);

// o anel dos stories, desenhado aqui (o StoryRing de verdade mora no pedaço
// da home: importá-lo daqui o separaria num arquivo a mais na abertura)
const STORY_GRADIENT = 'conic-gradient(from 210deg, #FCD34D, #FB923C, #F472B6, #C084FC, #FCD34D)';
const STORY_GOLD = 'conic-gradient(from 210deg, #A8741A, #F4C454, #FFF1BF, #F4C454, #B8841F, #A8741A)';
const Ring: React.FC<{ size: number; avatar: string | null; name: string; gold?: boolean; width?: number }> = ({ size, avatar, name, gold = false, width = 3 }) => (
  <span className="relative grid place-items-center rounded-full" style={{ width: size + width * 4, height: size + width * 4, background: gold ? STORY_GOLD : STORY_GRADIENT }}>
    <span className="grid place-items-center rounded-full" style={{ width: size + width * 2, height: size + width * 2, background: '#120D22' }}>
      {avatar ? (
        <img src={avatar} alt="" draggable={false} className="rounded-full object-cover" style={{ width: size, height: size }} />
      ) : (
        <span className="grid place-items-center rounded-full text-[18px]" style={{ ...PIXEL, width: size, height: size, background: '#1C1433', color: PAPER }}>
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  </span>
);

const SectionTitle: React.FC<{ children: React.ReactNode; color?: string; y?: number }> = ({ children, color = PAPER, y = 72 }) => (
  <p className="absolute text-[22px] leading-none" style={{ ...PIXEL, color, left: 18, top: y }}>
    {children}
  </p>
);

const RatingDot: React.FC<{ rating: number; scale: number }> = ({ rating, scale }) => {
  const tone = ratingTone(rating);
  return (
    <span
      className="absolute grid place-items-center rounded-full text-[13px]"
      style={{
        ...PIXEL,
        left: 6,
        bottom: 6,
        width: 30,
        height: 30,
        color: tone.color,
        background: 'rgba(18,13,34,0.9)',
        boxShadow: `inset 0 0 0 2px ${tone.ring}`,
        transform: `scale(${scale})`,
      }}
    >
      {rating}
    </span>
  );
};

// ---- 1. a biblioteca ----
const LibraryScene: React.FC<{ t: number; alpha: number; copy: DoorCopy; wall: (DoorCard | null)[]; language: string }> = ({ t, alpha, copy, wall, language }) => {
  const scroll = -168 * easeInOut(seg(t, 2350, 3050));
  const colW = (354 - 20) / 3;
  const rowH = colW * 1.5;
  const shelves = ['10 ★', '9', '8', '7', '6'];
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <div className="absolute inset-x-0 overflow-hidden" style={{ top: 152, bottom: 0 }}>
        <div className="absolute" style={{ left: 18, top: 10 + scroll, width: 354 }}>
          {wall.map((card, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const appear = 120 + i * 95;
            const p = easeBack(seg(t, appear, appear + 380));
            const dot = easeBack(seg(t, appear + 260, appear + 560));
            return (
              <span
                key={i}
                className="absolute block overflow-hidden rounded-xl"
                style={{
                  left: col * (colW + 10),
                  top: row * (rowH + 10),
                  width: colW,
                  height: rowH,
                  background: '#1C1433',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.08)',
                  opacity: clamp01(p * 1.2),
                  transform: `translateY(${(1 - p) * 26}px) scale(${0.9 + 0.1 * p})`,
                }}
              >
                {card && <img src={small(card, language)} alt="" className="h-full w-full object-cover" draggable={false} />}
                <RatingDot rating={WALL_RATINGS[i % WALL_RATINGS.length]} scale={dot} />
              </span>
            );
          })}
        </div>
      </div>
      <div className="absolute inset-x-0" style={{ top: 56, height: 100, background: 'linear-gradient(180deg, #140F27 70%, rgba(20,15,39,0))' }} />
      <SectionTitle>{copy.siteLibrary}</SectionTitle>
      <div className="absolute flex gap-2" style={{ left: 18, top: 108 }}>
        {shelves.map((label, i) => (
          <span
            key={label}
            className="grid place-items-center rounded-full px-3 text-[13px]"
            style={{
              ...PIXEL,
              height: 30,
              minWidth: 44,
              color: i === 0 ? '#120D22' : PAPER,
              background: i === 0 ? '#F9A8D4' : 'rgba(255,255,255,0.06)',
              boxShadow: i === 0 ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,0.14)',
            }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
};

// ---- 2. a marca ----
const BrandScene: React.FC<{ t: number; alpha: number }> = ({ t, alpha }) => {
  const logo = easeOut(seg(t, T.brand, T.brand + 600));
  const cards = (['bogart', 'fincher', 'cypher'] as const).map((id, i) => ({ id, oracle: ORACLE_BY_ID[id], p: easeBack(seg(t, T.brand + 500 + i * 160, T.brand + 1050 + i * 160)) }));
  const fan = [
    { r: -13, x: -78, y: 14 },
    { r: 0, x: 0, y: 0 },
    { r: 13, x: 78, y: 14 },
  ];
  const float = Math.sin((t - T.brand) / 520) * 4;
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <span
        className="absolute rounded-full"
        style={{ left: 45, top: 250, width: 300, height: 300, background: 'radial-gradient(circle, rgba(67,211,195,0.26) 0%, rgba(139,92,246,0.26) 42%, transparent 70%)' }}
      />
      <div className="absolute inset-x-0 flex justify-center" style={{ top: 150, opacity: logo, transform: `scale(${0.86 + 0.14 * logo})` }}>
        <LogoLockup markClassName="h-14 w-auto" wordClassName="h-[30px] w-auto" />
      </div>
      {cards.map(({ id, oracle, p }, i) => (
        <img
          key={id}
          src={oracle.img}
          alt=""
          draggable={false}
          className="absolute rounded-xl"
          style={{
            left: 195 - 62 + fan[i].x,
            top: 300 + fan[i].y + (i === 1 ? float : -float * 0.6),
            width: 124,
            height: 186,
            objectFit: 'cover',
            opacity: clamp01(p * 1.3),
            transform: `translateY(${(1 - p) * 70}px) rotate(${fan[i].r * p}deg)`,
            transformOrigin: '50% 100%',
            boxShadow: `0 16px 34px rgba(0,0,0,0.5), 0 0 0 1px ${withAlpha(oracle.color, 0.5)}`,
            zIndex: i === 1 ? 2 : 1,
          }}
        />
      ))}
      <p className="absolute inset-x-0 flex justify-center gap-3 text-[16px]" style={{ ...PIXEL, top: 528, opacity: easeOut(seg(t, T.brand + 1300, T.brand + 1800)) }}>
        {cards.map(({ id, oracle }) => (
          <span key={id} style={{ color: oracle.color }}>
            {oracle.name}
          </span>
        ))}
      </p>
    </div>
  );
};

// ---- 3. os oráculos indicam ----
const OracleScene: React.FC<{ t: number; alpha: number; copy: DoorCopy; recs: (DoorCard | null)[]; language: string; fmt: (n: number) => string }> = ({ t, alpha, copy, recs, language, fmt }) => {
  const swap = easeInOut(seg(t, T.recSwap, T.recSwap + 350));
  const oracles = [ORACLE_BY_ID.bogart, ORACLE_BY_ID.fincher];
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <SectionTitle>{copy.siteForYou}</SectionTitle>
      <span className="absolute rounded-full px-2.5 py-1 text-[11px] uppercase tracking-[0.16em]" style={{ ...PIXEL, left: 18, top: 104, color: MIST, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.16)' }}>
        {copy.siteToday}
      </span>
      <div className="absolute inset-x-0 overflow-hidden" style={{ top: 134, height: 470 }}>
        {[0, 1].map((i) => {
          const start = i === 0 ? T.rec : T.recSwap + 120;
          const x = i === 0 ? -W * swap : W * (1 - swap);
          if ((i === 0 && swap >= 1) || (i === 1 && swap <= 0)) return null;
          const oracle = oracles[i];
          const card = recs[i];
          const bubble = easeBack(seg(t, start + 250, start + 600));
          const fill = easeOut(seg(t, start + 650, start + 1300));
          const score = REC_SCORES[i] * fill;
          return (
            <div key={i} className="absolute inset-0" style={{ transform: `translateX(${x}px)` }}>
              <div className="absolute flex items-center gap-2.5" style={{ left: 18, top: 6 }}>
                <img src={oracle.avatar} alt="" draggable={false} className="rounded-full" style={{ width: 52, height: 52, imageRendering: 'pixelated', boxShadow: `0 0 0 2px ${oracle.color}` }} />
                <span className="text-[18px]" style={{ ...PIXEL, color: oracle.color }}>
                  {oracle.name}
                </span>
              </div>
              <div
                className="absolute rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug"
                style={{
                  left: 160,
                  top: 4,
                  maxWidth: 212,
                  background: PAPER,
                  color: INK,
                  transform: `scale(${bubble})`,
                  transformOrigin: '0% 60%',
                  opacity: clamp01(bubble * 1.4),
                  boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                }}
              >
                {copy.siteOracleLines[i] ?? copy.siteOracleLines[0]}
              </div>
              <div className="absolute overflow-hidden rounded-2xl" style={{ left: 100, top: 74, width: 190, height: 285, background: '#1C1433', boxShadow: `0 18px 40px rgba(0,0,0,0.55), 0 0 0 1px ${withAlpha(oracle.color, 0.45)}` }}>
                {card && <img src={big(card, language)} alt="" className="h-full w-full object-cover" draggable={false} />}
              </div>
              <p className="absolute inset-x-0 text-center text-[17px] leading-tight" style={{ ...PIXEL, top: 370, color: PAPER, padding: '0 24px' }}>
                {card ? cardTitle(card, language) : ''}
              </p>
              <div className="absolute rounded-2xl" style={{ left: 40, right: 40, top: 404, height: 62, background: 'rgba(28,20,51,0.85)', boxShadow: 'inset 0 0 0 1px rgba(196,181,253,0.35)' }}>
                <span className="absolute text-[12px]" style={{ left: 14, top: 9, color: MIST }}>
                  {copy.sitePredicted}
                </span>
                <span className="absolute text-[30px] leading-none" style={{ ...PIXEL, right: 14, top: 15, color: '#C4B5FD' }}>
                  {fmt(score)}
                </span>
                <span className="absolute rounded-full" style={{ left: 14, top: 34, width: 180, height: 8, background: 'rgba(255,255,255,0.08)' }}>
                  <span className="block h-full rounded-full" style={{ width: `${(score / 10) * 100}%`, background: 'linear-gradient(90deg, #8B5CF6, #D946EF)' }} />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---- 4. o Poster Jackpot ----
const SLOT_H = 270;
const SLOT_GAP = 12;
const JackpotScene: React.FC<{ t: number; alpha: number; copy: DoorCopy; strip: (DoorCard | null)[]; target: DoorCard | null; language: string }> = ({ t, alpha, copy, strip, target, language }) => {
  const gold = RARITY_META.legendary.color;
  const spin = easeOut(seg(t, T.spinStart, T.spinStop));
  const travel = (strip.length - 1) * (SLOT_H + SLOT_GAP);
  const offset = -travel * spin;
  const landed = t >= T.spinStop;
  const pop = easeBack(seg(t, T.spinStop, T.spinStop + 420));
  const burst = seg(t, T.spinStop, T.spinStop + 900);
  const count = t < T.spinStop + 350 ? 24 : 25;
  const countPop = easeBack(seg(t, T.spinStop + 350, T.spinStop + 650));
  const pressed = t >= T.spinTap && t < T.spinStart;
  const path = target ? cardPoster(target, language) : null;
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <SectionTitle color={gold}>{copy.siteJackpot}</SectionTitle>
      <div
        className="absolute rounded-[30px]"
        style={{
          left: 40,
          top: 108,
          width: 310,
          height: 430,
          background: 'radial-gradient(70% 55% at 50% 40%, rgba(255,200,61,0.12), transparent 70%), linear-gradient(180deg, #0f1645, #0a0e2c 60%, #150a33)',
          boxShadow: `inset 0 0 0 2px ${withAlpha(gold, 0.55)}, 0 20px 50px rgba(0,0,0,0.55)`,
        }}
      />
      {/* a janela da roleta */}
      <div
        className="absolute overflow-hidden rounded-2xl"
        style={{
          left: 105,
          top: 132,
          width: 180,
          height: SLOT_H,
          background: '#0a0e2c',
          boxShadow: landed ? `0 0 0 2px ${gold}, 0 0 ${30 * pop}px ${withAlpha(gold, 0.7)}` : `inset 0 0 0 1px ${withAlpha(gold, 0.4)}`,
        }}
      >
        {!landed ? (
          <div className="absolute inset-x-0" style={{ top: 0, transform: `translateY(${offset}px)` }}>
            {strip.map((card, i) => (
              <span key={i} className="absolute block overflow-hidden" style={{ left: 0, top: i * (SLOT_H + SLOT_GAP), width: 180, height: SLOT_H }}>
                {card && <img src={big(card, language)} alt="" className="h-full w-full object-cover" draggable={false} />}
              </span>
            ))}
          </div>
        ) : (
          path && (
            <span className="absolute inset-0" style={{ transform: `scale(${0.94 + 0.06 * pop})` }}>
              <PosterArt filePath={path} effect="holo" size="w500" loading="eager" className="absolute inset-0 h-full w-full" mark={{ rarity: 'legendary', serial: 7, size: 'md' }} />
            </span>
          )
        )}
        {!landed && spin > 0 && spin < 1 && (
          <span className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(10,14,44,0.7), transparent 22%, transparent 78%, rgba(10,14,44,0.7))' }} />
        )}
      </div>
      {/* faíscas do lendário */}
      {landed &&
        burst < 1 &&
        SPARKS.map((s, i) => (
          <span
            key={i}
            className="absolute rounded-[2px]"
            style={{
              left: 195 - s.size / 2,
              top: 267 - s.size / 2,
              width: s.size,
              height: s.size,
              background: s.color,
              opacity: 1 - burst,
              transform: `translate(${s.dx * easeOut(burst)}px, ${s.dy * easeOut(burst)}px) rotate(${burst * 180}deg)`,
              zIndex: 3,
            }}
          />
        ))}
      {/* Girar → Lendário */}
      <div className="absolute inset-x-0 flex justify-center" style={{ top: 420 }}>
        {!landed ? (
          <span
            className="inline-flex items-center gap-2 rounded-full px-6 text-[17px] font-semibold"
            style={{
              height: 50,
              color: '#120D22',
              background: `linear-gradient(180deg, #FFE8A3, ${gold})`,
              boxShadow: '0 8px 20px rgba(0,0,0,0.4)',
              transform: pressed ? 'scale(0.94)' : 'none',
            }}
          >
            <ChipFace kind="special" className="w-6 h-6" />
            {language.startsWith('pt') ? 'Girar' : 'Spin'}
          </span>
        ) : (
          <span style={{ transform: `scale(${pop})` }}>
            <RarityTag rarity="legendary" className="text-[15px] px-3.5 py-1.5" />
          </span>
        )}
      </div>
      <p className="absolute inset-x-0 text-center text-[15px]" style={{ ...PIXEL, top: 492, color: PAPER }}>
        <span style={{ display: 'inline-block', transform: `scale(${count === 25 ? 0.9 + 0.1 * countPop : 1})`, color: count === 25 ? gold : PAPER }}>{copy.siteCollection(count)}</span>
      </p>
    </div>
  );
};

// ---- 5. os stories dos amigos ----
const StoriesScene: React.FC<{ t: number; alpha: number; copy: DoorCopy; stories: (DoorCard | null)[]; language: string }> = ({ t, alpha, copy, stories, language }) => {
  const open = easeOut(seg(t, T.storyOpen, T.storyOpen + 260));
  const second = t >= T.storyNext;
  const bar1 = second ? 1 : seg(t, T.storyOpen + 200, T.storyNext);
  const bar2 = second ? seg(t, T.storyNext, T.end) : 0;
  const friend = FRIENDS[second ? 1 : 0];
  const card = stories[second ? 1 : 0];
  const start = second ? T.storyNext : T.storyOpen + 200;
  const content = easeBack(seg(t, start, start + 380));
  const chip = easeBack(seg(t, start + 380, start + 700));
  const path = card ? cardPoster(card, language) : null;
  const pct = second ? 87 : 92;
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <SectionTitle>{copy.siteStories}</SectionTitle>
      <div className="absolute" style={{ left: 18, top: 116, width: 372, height: 100, overflow: 'hidden', opacity: 1 - open }}>
        {FRIENDS.map((f, i) => (
          <div key={f.name} className="absolute flex flex-col items-center" style={{ left: i * 78, top: 0, width: 70 }}>
            <Ring size={58} avatar={f.avatar} name={f.name} gold={i === 1} />
            <span className="mt-1 w-full truncate text-center text-[11px]" style={{ color: MIST }}>
              {f.name}
            </span>
          </div>
        ))}
      </div>
      {open > 0 && (
        <div
          className="absolute overflow-hidden rounded-[22px]"
          style={{
            left: 12,
            top: 60,
            width: 366,
            height: 540,
            transformOrigin: '41px 92px',
            transform: `scale(${0.12 + 0.88 * open})`,
            opacity: clamp01(open * 1.6),
            background: second
              ? 'radial-gradient(70% 50% at 50% 35%, rgba(255,200,61,0.22), transparent 70%), linear-gradient(180deg, #1a1440, #0d0a24)'
              : 'radial-gradient(70% 50% at 50% 35%, rgba(244,114,182,0.2), transparent 70%), linear-gradient(180deg, #221846, #0d0a24)',
            boxShadow: '0 24px 60px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.1)',
            zIndex: 5,
          }}
        >
          <div className="absolute flex gap-1.5" style={{ left: 14, right: 14, top: 12 }}>
            {[bar1, bar2].map((v, i) => (
              <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.25)' }}>
                <span className="block h-full" style={{ width: `${v * 100}%`, background: PAPER }} />
              </span>
            ))}
          </div>
          <div className="absolute flex items-center gap-2.5" style={{ left: 14, top: 26 }}>
            <Ring size={30} avatar={friend.avatar} name={friend.name} gold={second} width={2} />
            <span className="text-[14px] font-semibold" style={{ color: PAPER }}>
              {friend.name}
            </span>
            <span className="text-[12px]" style={{ color: MIST }}>
              {language.startsWith('pt') ? 'agora' : 'now'}
            </span>
          </div>
          <div className="absolute overflow-hidden rounded-2xl" style={{ left: 98, top: 82, width: 170, height: 255, transform: `scale(${0.85 + 0.15 * content})`, opacity: clamp01(content * 1.4) }}>
            {second && path ? (
              <PosterArt filePath={path} effect="gold" size="w500" loading="eager" className="absolute inset-0 h-full w-full" mark={{ rarity: 'legendary', serial: 3, size: 'sm' }} />
            ) : (
              card && <img src={big(card, language)} alt="" className="h-full w-full object-cover" draggable={false} />
            )}
          </div>
          <div className="absolute inset-x-0 flex flex-col items-center px-6 text-center" style={{ top: 350, opacity: clamp01(content * 1.4) }}>
            {second ? (
              <>
                <RarityTag rarity="legendary" className="text-[13px] px-3 py-1" />
                <p className="mt-2 text-[17px] leading-snug" style={{ ...PIXEL, color: PAPER }}>
                  {copy.siteGotLegendary}
                </p>
              </>
            ) : (
              <>
                <span className="text-[44px] leading-none" style={{ ...PIXEL, color: ratingTone(10).color }}>
                  10
                </span>
                <p className="mt-2 text-[16px] leading-snug" style={{ ...PIXEL, color: PAPER }}>
                  {copy.siteRated(card ? cardTitle(card, language) : '', 10)}
                </p>
              </>
            )}
          </div>
          <div className="absolute flex items-center justify-between gap-2" style={{ left: 14, right: 14, bottom: 16, transform: `translateY(${(1 - chip) * 20}px)`, opacity: clamp01(chip * 1.4) }}>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold"
              style={{ height: 36, color: '#120D22', background: 'linear-gradient(90deg, #FCD34D, #F472B6)' }}
            >
              <Link2 className="w-4 h-4" strokeWidth={2.4} />
              {copy.siteConnection(pct)}
            </span>
            <span className="inline-flex items-center rounded-full px-4 text-[13px] font-semibold" style={{ height: 36, color: PAPER, boxShadow: 'inset 0 0 0 1.5px rgba(243,234,211,0.6)' }}>
              {copy.siteFollow}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// ---- 6. comenta QUERO ----
const EndScene: React.FC<{ t: number; alpha: number; copy: DoorCopy; word: string; reward: number }> = ({ t, alpha, copy, word, reward }) => {
  const head = easeOut(seg(t, T.end, T.end + 420));
  const letters = word.split('');
  const ticket = easeBack(seg(t, T.end + 1100, T.end + 1600));
  const fontSize = letters.length > 7 ? 60 : 84;
  return (
    <div className="absolute inset-0" style={{ opacity: alpha }}>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: 110, opacity: head }}>
        <LogoLockup markClassName="h-9 w-auto" wordClassName="h-[19px] w-auto" />
      </div>
      <p className="absolute inset-x-0 text-center text-[26px]" style={{ ...PIXEL, top: 240, color: MIST, opacity: head }}>
        {copy.demoComment}
      </p>
      <p className="absolute inset-x-0 flex justify-center leading-none" style={{ ...PIXEL, top: 280, fontSize }}>
        {letters.map((ch, i) => {
          const p = easeBack(seg(t, T.end + 200 + i * 90, T.end + 560 + i * 90));
          return (
            <span
              key={i}
              className="rd-word"
              style={{
                display: 'inline-block',
                opacity: clamp01(p * 1.3),
                transform: `translateY(${(1 - p) * 30}px) scale(${0.7 + 0.3 * p})`,
                backgroundSize: `${letters.length * 100}% 100%`,
                backgroundPosition: `${letters.length > 1 ? (i / (letters.length - 1)) * 100 : 0}% 0`,
              }}
            >
              {ch}
            </span>
          );
        })}
      </p>
      <p className="absolute inset-x-0 text-center text-[18px]" style={{ ...PIXEL, top: 392, color: PAPER, opacity: easeOut(seg(t, T.end + 800, T.end + 1200)) }}>
        {copy.siteOrBio}
      </p>
      <div
        className="absolute flex items-center gap-4 rounded-2xl"
        style={{
          left: 45,
          top: 460,
          width: 300,
          height: 104,
          padding: '0 20px',
          background: PAPER,
          color: INK,
          opacity: clamp01(ticket * 1.3),
          transform: `translateY(${(1 - ticket) * 40}px) rotate(${(1 - ticket) * -4}deg)`,
          boxShadow: '0 18px 40px rgba(0,0,0,0.5)',
          WebkitMask: 'radial-gradient(circle 12px at 0 50%, transparent 98%, #000) left / 51% 100% no-repeat, radial-gradient(circle 12px at 100% 50%, transparent 98%, #000) right / 51% 100% no-repeat',
          mask: 'radial-gradient(circle 12px at 0 50%, transparent 98%, #000) left / 51% 100% no-repeat, radial-gradient(circle 12px at 100% 50%, transparent 98%, #000) right / 51% 100% no-repeat',
        }}
      >
        <span className="relative shrink-0" style={{ width: 66, height: 44 }}>
          {Array.from({ length: Math.min(3, Math.max(1, reward)) }, (_, i) => (
            <span key={i} className="absolute" style={{ left: i * 11, top: 0 }}>
              <ChipFace kind="special" className="w-11 h-11" />
            </span>
          ))}
        </span>
        <span className="min-w-0">
          <span className="block text-[17px] uppercase leading-tight" style={PIXEL}>
            {copy.siteInviteTitle}
          </span>
          <span className="mt-1 block text-[14px] leading-snug" style={{ color: '#4B3F6B' }}>
            {copy.siteInviteLead(reward)}
          </span>
        </span>
      </div>
    </div>
  );
};

export default DoorSiteDemo;
