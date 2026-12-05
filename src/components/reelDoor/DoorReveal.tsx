import React from 'react';
import { Share2 } from 'lucide-react';
import { PersonaCard, PersonaCode, MoodChip } from '../PersonaBits';
import { MOOD_BY_LETTER, withMoodAlpha } from '../../lib/moods';
import { personaOrder, personaText, topMoodKeys, type UserPersona } from '../../lib/persona';
import { FOCUS_RING, MIST, PAPER, PIXEL, VELVET } from '../../lib/oracleTheme';
import type { DoorCopy } from './copy';

// A revelação na porta: a carta do personagem, o código na ordem da pessoa,
// o título, o filme, as três prateleiras e o texto. A mesma carta da revelação
// do site (PersonalityCompletionModal), sem a gaveta: aqui ela é a página.

interface DoorRevealProps {
  persona: UserPersona;
  language: string;
  copy: DoorCopy;
  onShare?: () => void;
  children?: React.ReactNode;
}

const DoorReveal: React.FC<DoorRevealProps> = ({ persona, language, copy, onShare, children }) => {
  if (!persona.code || !persona.persona) return null;
  const text = personaText(persona.persona, language);
  const order = personaOrder(persona) ?? persona.code;
  const glow = MOOD_BY_LETTER[order.charAt(0)];
  return (
    <section aria-labelledby="rd-reveal" className="rd-reveal-in flex flex-col items-center text-center">
      <p className="text-[15px] italic" style={{ color: MIST }}>
        {copy.revealKicker}
      </p>
      <div
        className="mt-4 w-full rounded-2xl px-5 pt-6 pb-5"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 50% 0%, ${glow ? withMoodAlpha(glow, 0.2) : 'rgba(139,92,246,0.18)'}, transparent 70%), ${VELVET}`,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
        }}
      >
        <PersonaCard persona={persona.persona} code={order} alt={text.character} foot={false} large eager className="rd-card-pop mx-auto w-[168px]" />
        <PersonaCode code={order} className="mt-5 block text-6xl leading-none" />
        <h2 id="rd-reveal" className="mt-3 text-[24px] leading-tight" style={{ ...PIXEL, color: PAPER }}>
          {text.title}
        </h2>
        <p className="mt-1.5 text-[15px]" style={{ color: MIST }}>
          {text.sameAsFilm ? text.filmWithYear : copy.characterIn(text.character, text.filmWithYear)}
        </p>
        <ul className="mt-4 flex flex-wrap justify-center gap-1.5">
          {topMoodKeys(persona).map((key, i) => (
            <li key={key}>
              <MoodChip moodKey={key} rank={i + 1} size="sm" />
            </li>
          ))}
        </ul>
        {text.blurb && (
          <p className="mt-4 text-sm leading-relaxed text-left" style={{ color: MIST }}>
            {text.blurb}
          </p>
        )}
        {onShare && (
          <button
            type="button"
            onClick={onShare}
            className={`mt-5 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold ${FOCUS_RING}`}
            style={{ color: PAPER, background: 'rgba(255,255,255,0.08)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)' }}
          >
            <Share2 className="w-4 h-4" aria-hidden />
            {copy.share}
          </button>
        )}
      </div>
      {children}
    </section>
  );
};

export default DoorReveal;
