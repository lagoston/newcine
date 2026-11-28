import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Snowflake } from 'lucide-react';
import OracleSheet from '../OracleSheet';
import UserAvatar from '../UserAvatar';
import { ChipFace } from '../posterJackpot/Chips';
import { overlays } from '../../overlays';
import { emit } from '../../lib/bus';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL } from '../../lib/oracleTheme';
import { SCRATCH_CELLS, prizeText, type ScratchCell, type ScratchPrize, type SecretPerson } from '../../lib/secretFriend';

// A raspadinha de Natal (28/11/2026). Pedido do Bruno: "Uma raspadinha de
// Natal que poderá dar até 3 fichas especiais, e com um mínimo de 2 fichas
// comuns."
//
// 28/11 (tarde), outro pedido dele: "Remova o escrito '2 fichas garantidas', e
// ao invés de dar fichas garantidas ao leo, faça com que elas estejam dentro da
// raspadinha, mantendo o padrão com floco de neve para 'nada', e agregando as
// fichas comuns a raspadinha mantendo todas as odds atuais."
//
// O bilhete tem seis casas cobertas de tinta prateada. Embaixo de cada uma há
// uma ficha comum, uma ficha especial ou um floco de neve (nada). As chances
// são as de sempre: as 2 fichas comuns continuam saindo em toda raspadinha, só
// que agora é preciso raspar para achá-las. O sorteio é do banco e só acontece
// no primeiro gesto de raspar: abrir e fechar a gaveta sem raspar não gasta a
// raspadinha.
//
// A mesma gaveta serve às duas raspadinhas: a do amigo secreto (que no fim
// conta quem deu) e o presente que a árvore de latinha dá todo dia 25
// (lib/treeGift.ts). Quem chama passa `scratch`, a função que pede o sorteio.
//
// Raspar é com o dedo ou o mouse; "Raspar tudo" faz o mesmo para quem usa
// teclado ou leitor de tela.

const GOLD = '#F5C451';
const WINE = '#6E1826';
const COAT = '#B9BEC9';
const COAT_LINE = '#9EA4B2';
const WINDOW_PX = 84;
// raspou mais da metade: a casa abre sozinha
const OPEN_AT = 0.5;

interface WindowProps {
  index: number;
  // o que há embaixo (null = o banco ainda não respondeu)
  cell: ScratchCell | null;
  open: boolean;
  onStart: () => void;
  onOpen: (index: number) => void;
}

const LABEL: Record<ScratchCell, string> = {
  chip: 'events.christmas.scratch.windowChip',
  special: 'events.christmas.scratch.windowSpecial',
  none: 'events.christmas.scratch.windowEmpty',
};

const ScratchWindow: React.FC<WindowProps> = ({ index, cell, open, onStart, onOpen }) => {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const down = useRef(false);
  const moves = useRef(0);

  // a tinta prateada, com riscos na diagonal
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = WINDOW_PX * ratio;
    canvas.height = WINDOW_PX * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = COAT;
    ctx.fillRect(0, 0, WINDOW_PX, WINDOW_PX);
    ctx.fillStyle = COAT_LINE;
    for (let d = -WINDOW_PX; d < WINDOW_PX; d += 8) {
      for (let y = 0; y < WINDOW_PX; y += 2) ctx.fillRect(d + y, y, 3, 2);
    }
  }, []);

  const scratchAt = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WINDOW_PX;
    const y = ((event.clientY - box.top) / box.height) * WINDOW_PX;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    moves.current += 1;
    if (moves.current % 6 !== 0) return;
    // quanto já saiu: uma grade de 10 × 10 amostras
    const ratio = canvas.width / WINDOW_PX;
    let clear = 0;
    for (let gy = 0; gy < 10; gy += 1) {
      for (let gx = 0; gx < 10; gx += 1) {
        const pixel = ctx.getImageData(Math.floor((gx * 8.4 + 4) * ratio), Math.floor((gy * 8.4 + 4) * ratio), 1, 1).data;
        if (pixel[3] < 40) clear += 1;
      }
    }
    if (clear / 100 >= OPEN_AT) onOpen(index);
  };

  const label = !open || !cell ? t('events.christmas.scratch.windowCovered', { n: index + 1 }) : t(LABEL[cell], { n: index + 1 });

  return (
    <div
      role="img"
      aria-label={label}
      className="relative overflow-hidden rounded-lg"
      style={{ width: WINDOW_PX, height: WINDOW_PX, background: PAPER, boxShadow: `inset 0 0 0 2px ${WINE}` }}
    >
      <div className="absolute inset-0 grid place-items-center">
        {cell === null ? (
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: WINE }} aria-hidden />
        ) : cell === 'none' ? (
          <Snowflake className="w-9 h-9" style={{ color: '#9DB7D6' }} strokeWidth={1.8} aria-hidden />
        ) : (
          <ChipFace kind={cell === 'special' ? 'special' : 'normal'} className="w-12 h-12" />
        )}
      </div>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full transition-opacity duration-300"
        style={{ touchAction: 'none', cursor: open ? 'default' : 'grab', opacity: open ? 0 : 1, pointerEvents: open ? 'none' : 'auto' }}
        onPointerDown={(event) => {
          down.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          onStart();
          scratchAt(event);
        }}
        onPointerMove={(event) => {
          if (down.current) scratchAt(event);
        }}
        onPointerUp={() => {
          down.current = false;
        }}
        onPointerCancel={() => {
          down.current = false;
        }}
      />
    </div>
  );
};

// Uma raspadinha já raspada (reabrir mostra o resultado, sem sortear de novo).
export interface KnownScratch {
  tickets: number;
  special: number;
  cells: ScratchCell[];
  from?: SecretPerson | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  // pede o sorteio ao banco (null = não deu)
  scratch: () => Promise<ScratchPrize | null>;
  known: KnownScratch | null;
  // raspou agora: quem chamou relê o estado
  onScratched: () => void;
  // uma linha a mais embaixo do resultado (o presente da árvore diz quando vem o próximo)
  note?: string;
}

const closedCells = (count: number): boolean[] => Array.from({ length: count }, () => false);

const ScratchCardSheet: React.FC<Props> = ({ open, onClose, scratch, known, onScratched, note }) => {
  const { t } = useTranslation();
  const [prize, setPrize] = useState<ScratchPrize | null>(null);
  const [opened, setOpened] = useState<boolean[]>(closedCells(SCRATCH_CELLS));
  const [failed, setFailed] = useState(false);
  const asked = useRef(false);

  // cada vez que a gaveta abre: o bilhete coberto, ou o resultado já conhecido
  useEffect(() => {
    if (!open) return;
    setFailed(false);
    if (known) {
      asked.current = true;
      setPrize({ tickets: known.tickets, special: known.special, cells: known.cells, from: known.from ?? null });
      setOpened(known.cells.map(() => true));
    } else {
      asked.current = false;
      setPrize(null);
      setOpened(closedCells(SCRATCH_CELLS));
    }
    // só ao abrir: `known` muda quando quem chamou relê o estado depois da raspada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // o primeiro gesto de raspar: o banco sorteia e credita
  const ask = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    setFailed(false);
    scratch().then((result) => {
      if (!result) {
        asked.current = false;
        setFailed(true);
        return;
      }
      setPrize(result);
      if (!result.trial) emit('jackpot:chips', {});
      onScratched();
    });
  }, [scratch, onScratched]);

  const count = Math.max(SCRATCH_CELLS, prize?.cells.length ?? 0);
  const openWindow = useCallback((index: number) => setOpened((current) => (current[index] ? current : Array.from({ length: Math.max(current.length, index + 1) }, (_, i) => Boolean(current[i]) || i === index))), []);
  const openAll = () => {
    ask();
    setOpened(Array.from({ length: count }, () => true));
  };

  const cells = Array.from({ length: count }, (_, index) => (prize ? (prize.cells[index] ?? 'none') : null));
  const done = Boolean(prize) && cells.every((_, index) => opened[index]);
  const total = prize ? prizeText(t, prize.tickets, prize.special) : '';

  return (
    <OracleSheet open={open} onClose={onClose} title={t('events.christmas.scratch.title')} size="md">
      <div className="flex flex-col items-center">
        {/* o bilhete */}
        <div className="w-full max-w-[320px] rounded-2xl p-[3px]" style={{ background: GOLD }}>
          <div className="rounded-[13px] px-3.5 pt-3.5 pb-3.5" style={{ background: WINE }}>
            <p style={{ ...PIXEL, color: GOLD }} className="text-center text-[22px] leading-none">
              {t('events.christmas.scratch.ticketTitle')}
            </p>
            <p className="mt-1.5 text-center text-xs" style={{ color: '#F3C9CE' }}>
              {t('events.christmas.scratch.instruction')}
            </p>
            <div className="mt-3 mx-auto grid grid-cols-3 gap-2.5" style={{ width: WINDOW_PX * 3 + 20 }}>
              {cells.map((cell, index) => (
                <ScratchWindow key={`${open ? 'on' : 'off'}-${index}`} index={index} cell={cell} open={Boolean(opened[index])} onStart={ask} onOpen={openWindow} />
              ))}
            </div>
          </div>
        </div>

        {failed && (
          <p className="mt-3 text-sm text-center" style={{ color: '#FCA5A5' }} role="alert">
            {t('events.christmas.scratch.failed')}
          </p>
        )}

        {!done ? (
          <button
            type="button"
            onClick={openAll}
            className={`mt-4 inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl text-sm font-semibold border border-white/20 hover:bg-white/10 transition ${FOCUS_RING}`}
            style={{ color: PAPER }}
          >
            {t('events.christmas.scratch.all')}
          </button>
        ) : (
          prize && (
            <div className="mt-4 w-full max-w-[320px] text-center" aria-live="polite">
              <p style={{ ...PIXEL, color: GOLD }} className="text-2xl leading-tight">
                {t('events.christmas.scratch.won', { prize: total })}
              </p>
              {prize.from && (
                <p className="mt-3 inline-flex items-center justify-center gap-2 text-sm" style={{ color: PAPER }}>
                  <UserAvatar user={prize.from} size={28} />
                  <span>{t('events.christmas.scratch.from', { name: `@${prize.from.username ?? ''}` })}</span>
                </p>
              )}
              {note && !prize.trial && (
                <p className="mt-3 text-sm" style={{ color: MIST }}>
                  {note}
                </p>
              )}
              {prize.trial && (
                <p className="mt-3 text-xs" style={{ color: MIST }}>
                  {t('events.christmas.scratch.trial')}
                </p>
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                {!prize.trial && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      overlays.open('jackpot', { tab: 'machine' });
                    }}
                    className={`inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl text-sm font-semibold transition hover:brightness-110 ${FOCUS_RING}`}
                    style={{ background: GOLD, color: INK }}
                  >
                    {t('events.christmas.scratch.toJackpot')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className={`inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl text-sm font-semibold border border-white/20 hover:bg-white/10 transition ${FOCUS_RING}`}
                  style={{ color: PAPER }}
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </OracleSheet>
  );
};

export default ScratchCardSheet;
