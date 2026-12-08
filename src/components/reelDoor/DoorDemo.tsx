import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LogoLockup } from '../Logo';
import { PersonaCard, PersonaCode } from '../PersonaBits';
import DoorDeck from './DoorDeck';
import { MOOD_BY_KEY } from '../../lib/moods';
import { personaText, type PersonaEntry } from '../../lib/persona';
import { MIST, PAPER, PIXEL } from '../../lib/oracleTheme';
import type { ReelDoor } from '../../lib/reelDoor';
import type { DoorCopy } from './copy';

// O modo demonstração da porta (05/12/2026): o fundo dos reels.
//
// cineoracle.com/<palavra>?demo=1 roda sozinho, em vertical, num laço de uns
// 18 segundos (o tamanho do monólogo): a mãozinha dá 10 notas no baralho de
// verdade (pula um título no caminho), os oráculos "leem", passam as cartas de
// alguns personagens das 84 e fecha com "comenta PALAVRA". É para gravar a
// tela e pôr atrás da apresentadora; serve para qualquer reel: a palavra é a
// da própria porta (cineoracle.com/portal?demo=1 fecha com "comenta PORTAL" e
// cineoracle.com/portal), e os personagens vêm do endereço:
//   ?demo=1                    liga o modo
//   &personas=CRL,ZRF,MAF,MAZ  os personagens que passam (padrão: Forrest
//                              Gump, Mulan, Marty McFly e Neo); o código como
//                              aparece na tela (S para Sensorial)
//   &ritmo=1.2                 mais rápido (>1) ou mais devagar (<1), 0,5 a 2
//   &palavra=AMANHÃ            a palavra do fim com acento (só vale se levar
//                              a esta mesma porta; outra palavra é ignorada)
//   &topo=1                    tudo na metade de cima da tela (para a
//                              apresentadora ficar na de baixo sem cobrir nada)
// Nada é gravado e nada é medido. No computador, a cena fica num quadro 9:16
// no meio da tela, pronto para recortar.

export const DEMO_PERSONAS = ['CRL', 'ZRF', 'MAF', 'MAZ'];

type Action = { kind: 'rate'; value: number } | { kind: 'skip' };

// As ações do baralho e quanto cada uma dura (ms, no ritmo 1): começa calmo e
// acelera, como quem pega o jeito.
const ACTIONS: { action: Action; ms: number }[] = [
  { action: { kind: 'rate', value: 9 }, ms: 1300 },
  { action: { kind: 'rate', value: 10 }, ms: 1050 },
  { action: { kind: 'rate', value: 7 }, ms: 850 },
  { action: { kind: 'skip' }, ms: 750 },
  { action: { kind: 'rate', value: 8 }, ms: 620 },
  { action: { kind: 'rate', value: 10 }, ms: 540 },
  { action: { kind: 'rate', value: 6 }, ms: 480 },
  { action: { kind: 'rate', value: 9 }, ms: 440 },
  { action: { kind: 'rate', value: 8 }, ms: 420 },
  { action: { kind: 'rate', value: 7 }, ms: 400 },
  { action: { kind: 'rate', value: 10 }, ms: 400 },
];
const DECK_MS = ACTIONS.reduce((sum, a) => sum + a.ms, 0);
const READING_MS = 1200;
const PERSONA_MS = 1500;
const END_MS = 4200;

// A mãozinha de pixel (a mesma do Guia dos Oráculos).
export const HAND_ROWS = [
  '....KK.....',
  '...KWWK....',
  '...KWWK....',
  '...KWWK....',
  '...KWWKKK..',
  '...KWWKWWKK',
  '.KKKWWWWWWK',
  'KWWKWWWWWWK',
  'KWWWWWWWWWK',
  '.KWWWWWWWWK',
  '..KWWWWWWWK',
  '...KWWWWWK.',
  '...KWWWWWK.',
  '...KKKKKKK.',
];
export const HAND_SCALE = 4;
const HAND_TIP_X = 4.5 * HAND_SCALE;

type Phase =
  | { kind: 'deck'; slot: number; progress: number }
  | { kind: 'reading' }
  | { kind: 'reveal'; index: number }
  | { kind: 'end' };

const phaseAt = (t: number, personaCount: number): Phase => {
  let rest = t;
  for (let slot = 0; slot < ACTIONS.length; slot += 1) {
    if (rest < ACTIONS[slot].ms) return { kind: 'deck', slot, progress: rest / ACTIONS[slot].ms };
    rest -= ACTIONS[slot].ms;
  }
  if (rest < READING_MS) return { kind: 'reading' };
  rest -= READING_MS;
  const revealMs = PERSONA_MS * Math.max(1, personaCount);
  if (rest < revealMs) return { kind: 'reveal', index: Math.min(personaCount - 1, Math.floor(rest / PERSONA_MS)) };
  return { kind: 'end' };
};

interface DoorDemoProps {
  door: ReelDoor;
  personas: PersonaEntry[];
  word: string;
  speed: number;
  // tudo na metade de cima (a apresentadora fica na de baixo)
  top?: boolean;
  language: string;
  copy: DoorCopy;
}

const DoorDemo: React.FC<DoorDemoProps> = ({ door, personas, word, speed, top = false, language, copy }) => {
  const total = DECK_MS + READING_MS + PERSONA_MS * Math.max(1, personas.length) + END_MS;
  const [now, setNow] = useState(0);
  const start = useRef(performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(((performance.now() - start.current) * speed) % total), 50);
    return () => window.clearInterval(id);
  }, [speed, total]);

  const phase = phaseAt(now, personas.length);

  // o estado do baralho no instante: a carta da vez, as notas já dadas e o botão aceso
  const deckState = useMemo(() => {
    const slot = phase.kind === 'deck' ? phase.slot : ACTIONS.length;
    const filled: string[] = [];
    let cardIndex = 0;
    for (let i = 0; i < slot; i += 1) {
      const card = door.deck[cardIndex % Math.max(1, door.deck.length)];
      if (ACTIONS[i].action.kind === 'rate') filled.push((card?.moodKey && MOOD_BY_KEY[card.moodKey]?.color) || '#A78BFA');
      cardIndex += 1;
    }
    const action = phase.kind === 'deck' ? ACTIONS[phase.slot].action : null;
    const pressing = phase.kind === 'deck' && phase.progress > 0.55 && phase.progress < 0.92;
    return {
      card: door.deck.length ? door.deck[cardIndex % door.deck.length] : null,
      filled: filled.slice(0, 10),
      pressed: pressing && action?.kind === 'rate' ? action.value : null,
      target: action,
      pressing,
    };
  }, [phase, door.deck]);

  // onde a mãozinha aponta: o botão da nota (ou o "Não vi") da ação da vez
  const frame = useRef<HTMLDivElement | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const skip = useRef<HTMLButtonElement | null>(null);
  const [hand, setHand] = useState<{ x: number; y: number } | null>(null);
  const targetKey = phase.kind === 'deck' ? `${phase.slot}` : phase.kind;
  useEffect(() => {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return;
    if (phase.kind !== 'deck' || !deckState.target) {
      setHand(null);
      return;
    }
    const el = deckState.target.kind === 'skip' ? skip.current : buttons.current.get(deckState.target.value) ?? null;
    const r = el?.getBoundingClientRect();
    if (!r) return;
    setHand({ x: r.left - box.left + r.width / 2 - HAND_TIP_X, y: r.top - box.top + r.height * 0.55 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  const persona = phase.kind === 'reveal' ? personas[phase.index] : null;
  // onde a cena se apoia: no meio da tela, ou no alto (?topo=1)
  const place = top ? 'justify-start pt-2' : 'justify-center';
  const shown = persona ? personaText(persona, language) : null;

  return (
    <div className="rd-demo-stage fixed inset-0 z-[60] grid place-items-center bg-black" aria-hidden>
      <div ref={frame} className="rd-demo-frame relative overflow-hidden" style={{ background: 'radial-gradient(ellipse 90% 55% at 70% 0%, rgba(139,92,246,0.22), transparent 62%), radial-gradient(ellipse 80% 45% at 10% 100%, rgba(217,70,239,0.14), transparent 60%), #120D22' }}>
        <div className="relative z-[1] flex h-full flex-col px-6 pt-10 pb-8">
          <div className="flex flex-col items-center gap-2">
            <LogoLockup markClassName="h-8 w-auto" wordClassName="h-[17px] w-auto" />
            {door.label && (
              <span className="rounded-md px-2.5 py-1 text-[11px] uppercase tracking-[0.18em]" style={{ ...PIXEL, color: MIST, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.16)' }}>
                {door.label}
              </span>
            )}
          </div>

          <div className="mt-6 flex-1 min-h-0">
            {phase.kind === 'deck' && (
              <div className="pointer-events-none" style={top ? { transform: 'scale(0.8)', transformOrigin: 'top center' } : undefined}>
                <DoorDeck
                  card={deckState.card}
                  language={language}
                  copy={copy}
                  filled={deckState.filled}
                  onRate={() => undefined}
                  onSkip={() => undefined}
                  pressed={deckState.pressed}
                  buttonRef={(value, el) => {
                    if (el) buttons.current.set(value, el);
                  }}
                  skipRef={(el) => {
                    skip.current = el;
                  }}
                />
              </div>
            )}

            {phase.kind === 'reading' && (
              <div className={`flex h-full flex-col items-center text-center ${place}`}>
                <div className="flex gap-2" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="rd-dot h-3 w-3 rounded-[2px]" style={{ background: ['#F472B6', '#38BDF8', '#FACC15'][i], animationDelay: `${i * 160}ms` }} />
                  ))}
                </div>
                <p className="mt-5 text-[22px] leading-snug" style={{ ...PIXEL, color: PAPER }}>
                  {copy.demoReading}
                </p>
              </div>
            )}

            {phase.kind === 'reveal' && persona && shown && (
              <div className={`flex h-full flex-col items-center text-center ${place}`}>
                <p className="text-[16px] italic" style={{ color: MIST }}>
                  {copy.demoMaybe}
                </p>
                <div key={persona.code} className="rd-card-pop mt-4 flex flex-col items-center">
                  <PersonaCard persona={persona} code={persona.code} alt={shown.character} foot={false} large eager className={top ? 'w-[170px]' : 'w-[210px]'} />
                  <p className="mt-5 text-[30px] leading-tight" style={{ ...PIXEL, color: PAPER }}>
                    {shown.character}
                  </p>
                  <PersonaCode code={persona.code} className="mt-2 block text-4xl leading-none" />
                  <p className="mt-2 text-[15px]" style={{ color: MIST }}>
                    {shown.title}
                  </p>
                </div>
              </div>
            )}

            {phase.kind === 'end' && (
              <div className={`rd-reveal-in flex h-full flex-col items-center text-center ${place}`}>
                <p className="text-[24px]" style={{ ...PIXEL, color: MIST }}>
                  {copy.demoComment}
                </p>
                <p className="rd-word mt-2 break-all text-[64px] leading-none" style={PIXEL}>
                  {word}
                </p>
                <p className="mt-6 text-[18px]" style={{ ...PIXEL, color: PAPER }}>
                  cineoracle.com/{door.slug}
                </p>
              </div>
            )}
          </div>
        </div>

        {hand && phase.kind === 'deck' && (
          <div
            className={`rd-hand ${deckState.pressing ? 'is-pressing' : ''}`}
            style={{ transform: `translate(${hand.x}px, ${hand.y}px)` }}
          >
            <svg width={HAND_ROWS[0].length * HAND_SCALE} height={HAND_ROWS.length * HAND_SCALE} viewBox={`0 0 ${HAND_ROWS[0].length} ${HAND_ROWS.length}`} shapeRendering="crispEdges">
              {HAND_ROWS.flatMap((row, y) =>
                row.split('').map((c, x) => (c === '.' ? null : <rect key={`${x}:${y}`} x={x} y={y} width={1} height={1} fill={c === 'K' ? '#2B1A4A' : '#F3EAD3'} />)),
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

export default DoorDemo;
