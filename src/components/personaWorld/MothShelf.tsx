import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Film } from 'lucide-react';
import { MOOD_BY_LETTER } from '../../lib/moods';
import { ambientInterval } from '../../lib/motion';
import type { PersonaWorld, WorldState, WorldTitle } from '../../lib/personaWorld';
import { FOCUS_RING, MIST, PAPER, PIXEL, ratingTone } from '../../lib/oracleTheme';
import EquippedCover from '../EquippedCover';
import { GOLD, drawLarva, drawMoth, fmtRating, mothSpec, type EyeHit, type MothEye } from './draw';
import { mixHex, paintHabitat } from './moodSkin';
import { Sigil } from './bits';

// A mariposa e a prateleira dos olhos (05/12/2026).
//
// Pedido do Bruno: "a borboleta está muito desconectada dos títulos que são a
// legenda dos 'olhos' desenhados nas asas […] faça toda uma brincadeirinha do
// como pode 'conectar', identificar os títulos com o modal anterior, mas claro
// dando um toque especial nessa tabelinha prateleirinhas habbo." E, no lugar
// da frase que explicava os olhos: "TÍTULOS QUE TE DEFINEM HOJE".
//
// Até aqui a mariposa ficava num quadro, as barras (Sempre, Agora, Evolução)
// vinham embaixo e só depois, com uma frase de explicação, a fileira dos
// pôsteres. Nada dizia qual olho era qual título.
//
// Agora é um palco só:
//   • a mariposa, com o céu da prateleira mais forte atrás (moodSkin.ts);
//   • de cada olho desce um FIO pontilhado, na cor da prateleira do título,
//     até uma conta igual ao olho (o aro dourado é nota 10; o creme, nota 9)
//     pousada em cima do quadro daquele título. Os fios acompanham o bater
//     das asas;
//   • os quadros ficam de pé numa prateleira de madeira, na ordem em que os
//     olhos aparecem na asa, da esquerda para a direita (assim os fios nunca
//     se cruzam), com a plaquinha "Títulos que te definem hoje";
//   • a brincadeira: de tempos em tempos uma centelha desce por um dos fios,
//     do olho até o quadro, que se ergue um pouco quando ela chega; passar o
//     mouse, tocar ou focar um quadro acende o fio e o olho dele na hora.
// Tocar num olho ou num quadro abre o título, como antes. Com "reduzir
// movimento" (e no modo economia, com metade dos quadros) os fios ficam
// parados e nada desce por eles.

// o desenho da mariposa (o mesmo de antes) e a folga para os fios
const MOTH_H = 80;
const MOTH_CY = 42;
const MOTH_HALF = 46;
const THREADS_H = 26;
const FRAME_MS = 125;
// a centelha: 16 quadros por fio (2 s): 10 descendo, 6 com o quadro aceso
const SPARK_TICKS = 16;
const SPARK_TRAVEL = 10;
const EDGE = '#150E26';

interface MothShelfProps {
  world: PersonaWorld;
  state: WorldState;
  onOpenTitle: (title: WorldTitle) => void;
  openingKey?: string | null;
  // o nome de um título, na língua de quem olha
  titleName: (title: WorldTitle) => string;
  // para o leitor de tela: "A mariposa de perto…" (ou o ovo, a lagarta)
  label: string;
  // a plaquinha da prateleira
  heading: string;
  // a letra da pele (a prateleira mais forte), para o céu e o sinal
  skin: string | null;
}

const moodColor = (letter: string): string => MOOD_BY_LETTER[letter]?.color ?? MIST;

// os pontos de uma reta em pixels inteiros (Bresenham)
const line = (x0: number, y0: number, x1: number, y1: number): [number, number][] => {
  const points: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < 600; guard += 1) {
    points.push([x, y]);
    if (x === x1 && y === y1) break;
    const twice = 2 * error;
    if (twice >= dy) {
      error += dy;
      x += sx;
    }
    if (twice <= dx) {
      error += dx;
      y += sy;
    }
  }
  return points;
};

const MothShelf: React.FC<MothShelfProps> = ({ world, state, onOpenTitle, openingKey = null, titleName, label, heading, skin }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<EyeHit[]>([]);
  const tickRef = useRef(0);
  const hotRef = useRef<number | null>(null);
  const litRef = useRef(-1);
  const frameRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const paintRef = useRef<() => void>(() => undefined);
  const reduceMotion = useReducedMotion();
  const headingId = useId();
  const spec = useMemo(() => mothSpec(state, world), [state, world]);

  // a escala inteira do desenho e a largura do palco em pixels do desenho (par)
  const [box, setBox] = useState({ k: 3, w: 116 });
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      if (!width) return;
      const k = Math.max(1, Math.min(3, Math.floor(width / 100)));
      const w = Math.floor(width / k / 2) * 2;
      setBox((current) => (current.k === k && current.w === w ? current : { k, w }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const { k, w: W } = box;

  // A ordem dos quadros, para os fios nunca se cruzarem nem passarem por cima
  // de outro olho. Em cada asa (draw.ts, drawMoth) os olhos são: o da asa da
  // frente, o da asa de trás e, com seis títulos, um segundo na asa da frente,
  // perto do corpo. Da ponta da asa para o corpo, os quadros seguem: frente,
  // frente-perto-do-corpo, trás. A asa esquerda fica com os olhos pares.
  const shelf = useMemo((): MothEye[] => {
    if (!spec) return [];
    const eye = (side: 0 | 1, spot: number) => spec.eyes[spot * 2 + side];
    return [eye(0, 0), eye(0, 2), eye(0, 1), eye(1, 1), eye(1, 2), eye(1, 0)].filter((item): item is MothEye => Boolean(item));
  }, [spec]);
  const n = shelf.length;
  const H = MOTH_H + (n > 0 ? THREADS_H : 0);

  // a prateleira, em pixels da tela: a largura de cada quadro e o vão (múltiplos de k)
  const gap = 2 * k;
  const pad = 2 * k;
  const slot = n > 0 ? Math.max(8 * k, Math.min(22 * k, Math.floor((W * k - 2 * pad - gap * (n - 1)) / n / k) * k)) : 0;
  // o meio de cada quadro, em pixels do desenho
  const beadX = useCallback((index: number) => Math.round(W / 2 + ((index - (n - 1) / 2) * (slot + gap)) / k), [W, n, slot, gap, k]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = Boolean(reduceMotion);
    const cx = W / 2;
    const order = new Map(shelf.map((eye, index) => [eye, index]));

    const setLit = (index: number) => {
      if (litRef.current === index) return;
      frameRefs.current[litRef.current]?.removeAttribute('data-lit');
      frameRefs.current[index]?.setAttribute('data-lit', '');
      litRef.current = index;
    };

    const paint = () => {
      const tick = still ? 0 : tickRef.current;
      ctx.clearRect(0, 0, W, H);
      paintHabitat(ctx, spec ? skin : null, W, H, cx, MOTH_CY, tick);
      ctx.globalAlpha = 1;
      if (!spec) {
        hitsRef.current = [];
        drawLarva(ctx, cx, MOTH_CY, world.rated === 0 ? 4 : 2, world);
        return;
      }
      const hits = drawMoth(ctx, cx, MOTH_CY, MOTH_HALF, spec, still ? 1 : [1, 0.9, 0.78, 0.9][(tick >> 1) % 4]);
      hitsRef.current = hits;
      if (n === 0) return;

      // quem está aceso: o quadro sob o mouse/foco; senão, a vez da centelha
      const hot = hotRef.current;
      const turn = Math.floor(tick / SPARK_TICKS) % n;
      const phase = tick % SPARK_TICKS;
      const active = hot ?? (still ? -1 : turn);
      setLit(hot ?? (!still && phase >= SPARK_TRAVEL ? turn : -1));

      hits.forEach((hit) => {
        const index = order.get(hit.eye);
        if (index === undefined) return;
        const color = moodColor(hit.eye.letter);
        const ring = hit.eye.gold ? GOLD : PAPER;
        const bx = beadX(index);
        const by = H - 3;
        const on = index === active;
        // o fio: do pé do olho até a conta
        const points = line(hit.x, Math.round(hit.y + hit.r - 1), bx, by - 3);
        const bright = mixHex(color, PAPER, 0.45);
        points.forEach(([x, y], step) => {
          if (on && hot !== null) {
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = bright;
            ctx.fillRect(x, y, 1, 1);
          } else if (step % 2 === 0) {
            ctx.globalAlpha = on ? 0.9 : 0.6;
            ctx.fillStyle = on ? bright : color;
            ctx.fillRect(x, y, 1, 1);
          }
        });
        // a centelha descendo (só na vez dela, e sem ninguém aceso à mão)
        if (on && hot === null && phase < SPARK_TRAVEL) {
          const at = Math.min(points.length - 1, Math.floor((points.length - 1) * (phase / (SPARK_TRAVEL - 1))));
          [0, 1, 2].forEach((back) => {
            const point = points[at - back * 2];
            if (!point) return;
            ctx.globalAlpha = [1, 0.6, 0.3][back];
            ctx.fillStyle = PAPER;
            ctx.fillRect(point[0], point[1], 1, 1);
          });
        }
        // o olho aceso: quatro brilhos em cruz, em volta dele
        if (on && (hot !== null || phase < 4)) {
          const reach = Math.round(hit.r);
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = PAPER;
          [
            [0, -reach],
            [reach, 0],
            [0, reach],
            [-reach, 0],
          ].forEach(([ox, oy]) => ctx.fillRect(hit.x + ox, hit.y + oy, 1, 1));
        }
        // a conta em cima do quadro: o mesmo olho, pequeno
        const glow = index === litRef.current;
        ctx.globalAlpha = 1;
        for (let yy = -2; yy <= 2; yy += 1) {
          for (let xx = -2; xx <= 2; xx += 1) {
            const q = Math.abs(xx) + Math.abs(yy);
            if (q > 2) continue;
            ctx.fillStyle = q === 2 ? (glow ? mixHex(ring, '#FFFFFF', 0.5) : ring) : q === 1 ? color : EDGE;
            ctx.fillRect(bx + xx, by + yy, 1, 1);
          }
        }
      });
      ctx.globalAlpha = 1;
    };
    paintRef.current = paint;
    paint();
    if (still || !spec) return;
    return ambientInterval(
      canvas,
      (steps) => {
        tickRef.current = steps === 1 ? tickRef.current + 1 : ((tickRef.current >> 1) + 1) << 1;
        paint();
      },
      FRAME_MS,
    );
  }, [spec, shelf, world, reduceMotion, skin, W, H, n, beadX]);

  // um quadro sob o mouse, o dedo ou o foco: o fio e o olho dele acendem na hora
  const setHot = (index: number | null) => {
    if (hotRef.current === index) return;
    hotRef.current = index;
    paintRef.current();
  };

  // o olho mais perto do ponteiro, com uma folga (o olho é pequeno para o dedo)
  const eyeAt = (event: React.MouseEvent<HTMLCanvasElement>): MothEye | null => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    let best: EyeHit | null = null;
    let bestDistance = Infinity;
    hitsRef.current.forEach((hit) => {
      const distance = Math.hypot(x - hit.x, y - hit.y);
      if (distance <= hit.r + 4 && distance < bestDistance) {
        best = hit;
        bestDistance = distance;
      }
    });
    return best ? (best as EyeHit).eye : null;
  };
  const pick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const eye = eyeAt(event);
    if (eye) onOpenTitle(eye.title);
  };
  // o mouse em cima de um olho: o fio e o quadro dele acendem (o caminho de volta)
  const hover = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const eye = eyeAt(event);
    const index = eye ? shelf.indexOf(eye) : -1;
    event.currentTarget.style.cursor = index >= 0 ? 'pointer' : '';
    setHot(index >= 0 ? index : null);
  };

  return (
    <div className="pw-stage" data-persona-moth>
      <div ref={wrapRef} className="grid place-items-center">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          role="img"
          aria-label={label}
          onClick={n > 0 ? pick : undefined}
          onMouseMove={n > 0 ? hover : undefined}
          onMouseLeave={n > 0 ? () => setHot(null) : undefined}
          className="block max-w-full"
          style={{ width: W * k, height: H * k, imageRendering: 'pixelated' }}
        />
      </div>
      {n > 0 && (
        <>
          <ul className="flex justify-center" style={{ gap }} aria-labelledby={headingId} data-eye-shelf>
            {shelf.map((eye, index) => {
              const title = eye.title;
              const key = `${title.type}:${title.id}`;
              const name = titleName(title);
              const tone = ratingTone(Math.round(title.rating));
              return (
                <li key={key} className="min-w-0" style={{ width: slot }}>
                  <button
                    type="button"
                    ref={(el) => {
                      frameRefs.current[index] = el;
                    }}
                    onClick={() => onOpenTitle(title)}
                    onPointerEnter={() => setHot(index)}
                    onPointerDown={() => setHot(index)}
                    onPointerLeave={() => setHot(null)}
                    onFocus={() => setHot(index)}
                    onBlur={() => setHot(null)}
                    className={`pw-frame ${FOCUS_RING}`}
                    style={{ '--pw-f': moodColor(eye.letter) } as React.CSSProperties}
                    aria-label={`${name}, ${fmtRating(title.rating)}`}
                    title={name}
                    data-eye={key}
                  >
                    <span className="pw-frame-art">
                      {title.poster ? (
                        <EquippedCover id={title.id} type={title.type} size="w185">
                          <img src={`https://image.tmdb.org/t/p/w185${title.poster}`} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" />
                        </EquippedCover>
                      ) : (
                        <span className="absolute inset-0 grid place-items-center" style={{ color: MIST }}>
                          <Film className="w-5 h-5" aria-hidden />
                        </span>
                      )}
                      <span
                        className="absolute bottom-[3px] right-[3px] h-[18px] min-w-[18px] px-[3px] grid place-items-center text-[12px] leading-none"
                        style={{ ...PIXEL, background: 'rgba(18,13,34,0.88)', color: tone.color, boxShadow: `inset 0 0 0 1px ${tone.ring}` }}
                      >
                        {fmtRating(title.rating)}
                      </span>
                      {openingKey === key && <span className="absolute inset-0 bg-black/50 animate-pulse" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="pw-plank" aria-hidden>
            <i />
            <i />
          </div>
          <h3 id={headingId} className="pw-plaque" style={PIXEL}>
            <Sigil letter={skin} size={14} />
            <span>{heading}</span>
            <Sigil letter={skin} size={14} />
          </h3>
        </>
      )}
    </div>
  );
};

export default MothShelf;
