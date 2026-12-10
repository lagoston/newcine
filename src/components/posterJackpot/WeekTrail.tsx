import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { ChipFace } from './Chips';
import { FOCUS_RING, MIST, PAPER, VELVET } from '../../lib/oracleTheme';
import { TRAIL_DAYS, type WeekTrail as Trail } from '../../lib/posterJackpot';
import { useTrailCopy } from './trailCopy';

// A trilha da semana (10/12/2026, no lugar da ficha semanal do Premium). O
// Bruno: um "calendário" que "não deve aparecer por inteiro por ser muita
// informação, talvez uma trilha da semana". Mostra só a semana atual: 7
// passos (a ficha do dia de cada dia seguido) e, no 7º, o prêmio da semana; a
// semana seguinte aparece só numa linha. Fica na aba Missões, logo depois da
// recompensa da ficha do dia ou no lugar do antigo quadro do Premium.

const GOLD = '#FDE68A';
const INK = '#221B36';

export const WeekTrail: React.FC<{
  trail: Trail;
  // A ficha de hoje ainda está lá (a pessoa pode pegar por aqui também).
  canClaim: boolean;
  claiming?: boolean;
  onClaim?: () => void;
}> = ({ trail, canClaim, claiming = false, onClaim }) => {
  const c = useTrailCopy();
  const prize = c.prize(trail.prize);
  const nextWeek = trail.week >= 4 ? 1 : trail.week + 1;
  // O passo de hoje: o próximo da fila enquanto a ficha de hoje não foi pega.
  const todayStep = trail.claimedToday ? null : trail.done + 1;
  const fill = trail.done / (TRAIL_DAYS - 1);

  return (
    <section
      aria-labelledby="pj-trail-title"
      className="rounded-2xl p-3.5 sm:p-4"
      style={{ background: VELVET, boxShadow: 'inset 0 0 0 1px rgba(253,230,138,0.28)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id="pj-trail-title" className="text-[15px] font-semibold leading-snug" style={{ color: PAPER }}>
          {c.title}
        </h3>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums"
          style={{ color: GOLD, background: 'rgba(253,230,138,0.1)', boxShadow: 'inset 0 0 0 1px rgba(253,230,138,0.3)' }}
        >
          {c.weekOf(trail.week)}
        </span>
      </div>

      <ol aria-label={c.listAria(trail.week)} className="relative mt-4 flex items-center justify-between">
        {/* o caminho: cinza inteiro e dourado até o último dia feito */}
        <span aria-hidden className="absolute left-4 right-5 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/10" />
        <span
          aria-hidden
          className="absolute left-4 top-1/2 h-[3px] -translate-y-1/2 rounded-full transition-[width] duration-700"
          style={{ width: `calc((100% - 2.25rem) * ${fill})`, background: GOLD }}
        />
        {Array.from({ length: TRAIL_DAYS }, (_, i) => {
          const day = i + 1;
          const done = day <= trail.done;
          const today = day === todayStep;
          if (day === TRAIL_DAYS) {
            return (
              <li key={day} aria-label={c.prizeAria(prize)} className="relative z-[1] shrink-0">
                <span
                  className={`relative grid place-items-center w-11 h-11 rounded-full ${today ? 'motion-safe:animate-pulse' : ''}`}
                  style={{
                    background: 'radial-gradient(circle at 50% 40%, rgba(253,230,138,0.28), rgba(34,27,54,0.95) 70%)',
                    boxShadow: today ? `0 0 0 2px ${GOLD}, 0 0 18px rgba(253,230,138,0.55)` : 'inset 0 0 0 1px rgba(253,230,138,0.45)',
                  }}
                >
                  <ChipFace kind={trail.prize.kind} className="w-8 h-8" />
                  {trail.prize.amount > 1 && (
                    <span
                      className="absolute -top-1 -right-1 rounded-full px-1.5 text-[11px] font-bold leading-[18px] tabular-nums"
                      style={{ background: GOLD, color: INK }}
                      aria-hidden
                    >
                      ×{trail.prize.amount}
                    </span>
                  )}
                </span>
              </li>
            );
          }
          return (
            <li key={day} aria-label={c.stepAria(day, done ? 'done' : today ? 'today' : 'next')} className="relative z-[1] shrink-0">
              <span
                className={`grid place-items-center w-8 h-8 rounded-full text-[12px] font-semibold tabular-nums ${today ? 'motion-safe:animate-pulse' : ''}`}
                style={
                  done
                    ? { background: GOLD, color: INK }
                    : today
                      ? { background: 'rgba(34,27,54,0.95)', color: GOLD, boxShadow: `0 0 0 2px ${GOLD}` }
                      : { background: 'rgba(34,27,54,0.95)', color: MIST, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.16)' }
                }
              >
                {done ? <Check className="w-4 h-4" strokeWidth={3} aria-hidden /> : today ? <ChipFace className="w-5 h-5" /> : day}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-3.5 text-[14px] leading-snug" style={{ color: PAPER }}>
        {c.progress(trail.done)} {c.seventh(prize)}
      </p>
      <p className="mt-1 text-[13px] leading-snug" style={{ color: MIST }}>
        {c.next(nextWeek, c.prize(trail.nextPrize))}
      </p>
      {trail.broken && !trail.claimedToday && (
        <p className="mt-1.5 text-[13px] leading-snug text-amber-200">{c.broken}</p>
      )}

      {canClaim && onClaim ? (
        <button
          type="button"
          onClick={onClaim}
          disabled={claiming}
          aria-busy={claiming || undefined}
          className={`mt-3 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg text-[13px] font-semibold transition disabled:opacity-60 ${FOCUS_RING}`}
          style={{ background: GOLD, color: INK }}
        >
          {claiming ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ChipFace kind={todayStep === TRAIL_DAYS ? trail.prize.kind : 'normal'} className="w-4 h-4" />}
          {c.claimToday}
        </button>
      ) : trail.claimedToday ? (
        <p className="mt-2 text-[12.5px] leading-snug" style={{ color: MIST }}>
          {c.todayDone}
        </p>
      ) : null}
    </section>
  );
};

export default WeekTrail;
