import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Tv, Film } from 'lucide-react';
import PosterImage from '../PosterImage';
import { MOOD_BY_KEY } from '../../lib/moods';
import { FOCUS_RING, MIST, PAPER, PIXEL, VELVET, ratingTone, withAlpha } from '../../lib/oracleTheme';
import { cardPoster, cardTitle, type DoorCard } from '../../lib/reelDoor';
import type { DoorCopy } from './copy';

// O baralho da porta: o pôster da vez, a régua de 0 a 10 em dois andares e o
// "Não vi". Só desenha: quem decide é a página (ou o modo demonstração, que
// passa `pressed` e pega a posição dos botões em `buttonRef` para a mãozinha).

// Os nomes das notas, os mesmos da gaveta da nota (RatingSliderSheet.tsx).
const RATING_LABELS: Record<number, { pt: string; en: string }> = {
  10: { pt: 'Obra-Prima', en: 'Masterpiece' },
  9: { pt: 'Excepcional', en: 'Exceptional' },
  8: { pt: 'Ótimo', en: 'Great' },
  7: { pt: 'Bom', en: 'Good' },
  6: { pt: 'Razoável', en: 'Decent' },
  5: { pt: 'Mediano', en: 'Average' },
  4: { pt: 'Fraco', en: 'Weak' },
  3: { pt: 'Ruim', en: 'Bad' },
  2: { pt: 'Péssimo', en: 'Awful' },
  1: { pt: 'Doloroso', en: 'Painful' },
  0: { pt: 'Crime Cinematográfico', en: 'Cinematic Crime' },
};

const ROWS = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
];

export const ratingLabel = (rating: number, language: string) => {
  const label = RATING_LABELS[rating];
  return label ? (language.startsWith('pt') ? label.pt : label.en) : '';
};

interface DoorDeckProps {
  card: DoorCard | null;
  language: string;
  copy: DoorCopy;
  // as cores das prateleiras das notas já dadas (a barra de 10)
  filled: string[];
  onRate: (rating: number) => void;
  onSkip: () => void;
  onBack?: () => void;
  // a nota acesa (o toque da vez, ou a mãozinha do modo demonstração)
  pressed?: number | null;
  busy?: boolean;
  buttonRef?: (rating: number, el: HTMLButtonElement | null) => void;
  skipRef?: (el: HTMLButtonElement | null) => void;
}

const DoorDeck: React.FC<DoorDeckProps> = ({ card, language, copy, filled, onRate, onSkip, onBack, pressed = null, busy = false, buttonRef, skipRef }) => {
  const { t } = useTranslation();
  const count = filled.length;
  const title = card ? cardTitle(card, language) : '';
  const mood = card?.moodKey ? MOOD_BY_KEY[card.moodKey] : undefined;
  return (
    <section aria-labelledby="rd-heading" className="flex flex-col">
      <h1 id="rd-heading" className="text-[27px] leading-[1.15]" style={{ ...PIXEL, color: PAPER }}>
        {copy.heading}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MIST }}>
        {copy.lead}
      </p>

      {/* a barra das 10 notas: cada gomo acende na cor da prateleira do título avaliado */}
      <div className="mt-4 flex items-center gap-3" aria-label={copy.progress(count)}>
        <div className="flex flex-1 gap-1" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className="h-2.5 flex-1 rounded-[2px] transition-[background-color] duration-300"
              style={{ background: filled[i] ?? 'rgba(255,255,255,0.1)' }}
            />
          ))}
        </div>
        <span className="text-sm tabular-nums shrink-0" style={{ ...PIXEL, color: PAPER }}>
          {copy.progress(count)}
        </span>
      </div>

      {card && (
        <div key={`${card.mediaType}:${card.tmdbId}`} className="rd-card-in mt-5 flex items-center gap-4">
          <div
            className="relative w-[132px] shrink-0 overflow-hidden rounded-xl"
            style={{ boxShadow: `0 18px 40px -18px rgba(0,0,0,0.9), 0 0 0 1px ${mood ? withAlpha(mood.color, 0.5) : 'rgba(255,255,255,0.12)'}` }}
          >
            <PosterImage path={cardPoster(card, language)} width={132} alt={title} className="w-full aspect-[2/3] object-cover" priority max="w342" />
          </div>
          <div className="min-w-0">
            <p className="text-[20px] font-semibold leading-snug break-words" style={{ color: PAPER }}>
              {title}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm" style={{ color: MIST }}>
              {card.mediaType === 'tv' ? <Tv className="w-4 h-4" aria-hidden /> : <Film className="w-4 h-4" aria-hidden />}
              {card.mediaType === 'tv' ? copy.series : copy.movie}
              {card.year ? ` · ${card.year}` : ''}
            </p>
            {mood && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs" style={{ background: withAlpha(mood.color, 0.14), color: mood.color }}>
                <mood.icon className="w-3.5 h-3.5" aria-hidden />
                {t(mood.labelKey)}
              </p>
            )}
          </div>
        </div>
      )}

      <p className="mt-6 text-sm" style={{ color: MIST }}>
        {copy.askRating}
      </p>
      <div className="mt-2 flex flex-col gap-2" role="group" aria-label={copy.askRating}>
        {ROWS.map((row) => (
          <div key={row[0]} className="flex gap-2">
            {row.map((value) => {
              const tone = ratingTone(value);
              const lit = pressed === value;
              return (
                <button
                  key={value}
                  type="button"
                  ref={buttonRef ? (el) => buttonRef(value, el) : undefined}
                  disabled={busy || !card}
                  onClick={() => onRate(value)}
                  aria-label={`${value}, ${ratingLabel(value, language)}`}
                  className={`flex-1 h-12 rounded-lg text-[22px] leading-none transition-[transform,background-color,box-shadow] duration-150 active:scale-95 disabled:opacity-50 ${FOCUS_RING}`}
                  style={{
                    ...PIXEL,
                    color: lit ? '#120D22' : tone.color,
                    background: lit ? tone.color : VELVET,
                    boxShadow: `inset 0 0 0 1px ${lit ? tone.color : tone.ring}`,
                    transform: lit ? 'scale(0.94)' : undefined,
                  }}
                >
                  {value}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 h-5 text-center text-sm" style={{ ...PIXEL, color: pressed !== null ? ratingTone(pressed).color : 'transparent' }} aria-live="polite">
        {pressed !== null ? ratingLabel(pressed, language) : '·'}
      </p>

      <div className="mt-3 flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className={`h-12 px-4 rounded-xl inline-flex items-center gap-1.5 text-sm disabled:opacity-50 ${FOCUS_RING}`}
            style={{ color: MIST, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.14)' }}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden />
            {copy.back}
          </button>
        )}
        <button
          type="button"
          ref={skipRef}
          onClick={onSkip}
          disabled={busy || !card}
          className={`h-12 flex-1 rounded-xl text-[15px] font-semibold disabled:opacity-50 ${FOCUS_RING}`}
          style={{ color: PAPER, background: 'rgba(255,255,255,0.06)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.16)' }}
        >
          {copy.notSeen}
        </button>
      </div>
    </section>
  );
};

export default DoorDeck;
