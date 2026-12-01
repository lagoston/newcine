import React, { useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowRight, Check, Lock } from 'lucide-react';
import PixelStage from '../pixel/PixelStage';
import { usePatronus } from '../patronus/patronus';
import { PATRONUS_SKY, wispSprite } from '../patronus/sprite';
import { drawMoth, mothScale } from '../personaWorld/draw';
import { PortalSpiral } from '../secretRoom/TerrorPortal';
import { BONE, CANDLE } from '../secretRoom/terrorTheme';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL, withAlpha } from '../../lib/oracleTheme';
import { MOOD_BY_KEY } from '../../lib/moods';
import { EVENT_ROOMS, roomPath } from '../../lib/secretRooms';
import {
  HALLOWEEN_LIST_ANCHOR,
  currentStep,
  daysLeft,
  formatDayMonth,
  lastDayOf,
  stepTextKey,
  type SeasonalEventState,
  type SeasonalStep,
  type SeasonalTheme,
} from '../../lib/seasonalEvents';
import { PUMPKIN_COLORS, ROOM_H, drawHalloweenRoom, roomLayout } from './halloweenArt';
import { useFestArtReady } from '../personaWorld/festArtSlot';
import { TrialBadge, TrialMarkButton, TrialNote } from './DirectorTrialBar';

// O painel de Halloween da home, em pixel (01/12/2026). Pedido do Bruno:
// "Atualize o modal de halloween seguindo o novo padrão que você consolidou
// para o evento de natal e todos os nossos futuros eventos".
//
// O padrão é o do painel de Natal (ChristmasPanel, 28/11):
//   • em cima, a sala da festa em pixel (halloweenArt.ts), que conta o
//     progresso sem texto: as três abóboras, uma por missão, acendem o rosto
//     quando a missão é feita; o portal do Clube do Terror, no nível da
//     edição, acende na 2ª; a mariposa da pessoa paira na sala;
//   • embaixo, as três missões, só com a da vez aberta, o que ela dá e o botão
//     do que fazer agora;
//   • a lista de filmes saiu do painel: é a prateleira "Lista de Halloween" da
//     home (pages/Home.tsx, âncora #lista-de-halloween), logo abaixo.
// O Halloween tem duas coisas que o Natal não tem: a prateleira Sombrio e
// Assustador dos oráculos também conta (bonus_moods), e o botão do Clube do
// Terror fica no pé, durante e depois do ritual.
//
// O painel antigo (SeasonalEventPanel, o de antes de 28/11) saiu do site junto
// com os textos que só ele usava.

const NIGHT = '#140B1F';
const RAIL = '#34224F';
const MOTH_SPAN = 6;

// a sala é a cara do painel: 3× no celular e no tablet, 4× no computador
const roomScale = (width: number) => (width >= 900 ? 4 : 3);

const scrollToList = () => {
  document.getElementById(HALLOWEEN_LIST_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

interface Props {
  event: SeasonalEventState;
  theme: SeasonalTheme;
  userId: string;
}

const HalloweenPanel: React.FC<Props> = ({ event, theme, userId }) => {
  const { t, i18n } = useTranslation();
  const patronus = usePatronus(userId);

  const steps = event.steps;
  const step = currentStep(event);
  const last = steps[steps.length - 1];
  const giftedCount = steps.filter((s) => s.credited).length;
  const bonusMoods = (event.bonus_moods ?? []).map((key) => MOOD_BY_KEY[key]).filter(Boolean);
  const room = EVENT_ROOMS[event.id];
  // as missões do Halloween são todas "avaliar": o resumo conta filmes (1, 2, 3)
  const sameKind = steps.every((s) => s.kind === steps[0]?.kind);
  const summary =
    sameKind && last
      ? t('events.halloween.summary', { done: last.unlocked ? last.count : Math.min(last.progress, last.count), total: last.count })
      : t('events.halloween.missions', { done: steps.filter((s) => s.unlocked).length, total: steps.length });

  const startLabel = formatDayMonth(new Date(event.starts_at), i18n.language);
  const endLabel = formatDayMonth(lastDayOf(event), i18n.language);
  const remaining = daysLeft(event);
  const timeLabel = event.is_preview
    ? t('events.previewWindow', { start: startLabel, end: endLabel })
    : remaining <= 1
      ? t('events.endsToday')
      : t('events.endsIn', { count: remaining });

  // ---------------------------------------------------------------------
  // A sala
  // ---------------------------------------------------------------------
  const scene = useRef({ done: [false, false, false] as [boolean, boolean, boolean], current: -1, level: 1, spec: patronus.spec, settled: patronus.settled });
  scene.current = {
    done: [Boolean(steps[0]?.unlocked), Boolean(steps[1]?.unlocked), Boolean(steps[2]?.unlocked)],
    current: step ? steps.indexOf(step) : -1,
    level: event.level,
    spec: patronus.spec,
    settled: patronus.settled,
  };
  const wisps = useRef<Partial<Record<'on' | 'off', ReturnType<typeof wispSprite>>>>({});
  const paint = useCallback((ctx: CanvasRenderingContext2D, width: number, tick: number, still: boolean) => {
    const now = scene.current;
    drawHalloweenRoom(ctx, width, { done: now.done, current: now.current, level: now.level, tick });
    if (!now.settled) return;
    // a mariposa da pessoa paira acima da prateleira
    const at = roomLayout(width);
    const y = at.mothY + (still ? 0 : Math.round(Math.sin(tick / 3) * 1.2));
    if (now.spec) {
      const flap = still ? 1 : [1, 0.75, 0.5, 0.75][Math.floor(tick / 2) % 4];
      drawMoth(ctx, at.mothX, y, MOTH_SPAN / mothScale(now.spec.stage), now.spec, flap, true);
    } else {
      // sem Persona ainda: a fagulha
      const slot = !still && Math.floor(tick / 3) % 2 === 1 ? 'on' : 'off';
      const sprite = wisps.current[slot] ?? (wisps.current[slot] = wispSprite(slot === 'on', PATRONUS_SKY));
      ctx.drawImage(sprite.canvas, at.mothX - sprite.ax, y - sprite.ay);
    }
  }, []);
  // 01/12/2026: festReady = chegaram os desenhos II e III (sob demanda; festArtSlot.ts)
  const festReady = useFestArtReady();
  const sceneKey = `${scene.current.done.join()}|${scene.current.current}|${event.level}${festReady ? '+' : ''}|${patronus.settled}|${patronus.spec ? JSON.stringify(patronus.spec) : ''}`;

  // ---------------------------------------------------------------------
  // As missões
  // ---------------------------------------------------------------------
  const primary = `inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg text-sm font-semibold transition hover:brightness-110 active:translate-y-px disabled:opacity-60 ${FOCUS_RING}`;
  const quiet = `inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg text-sm font-semibold transition hover:bg-white/10 ${FOCUS_RING}`;

  const missionRow = (s: SeasonalStep, index: number) => {
    const state = s.unlocked ? 'done' : s.available ? 'current' : 'locked';
    const key = stepTextKey(s);
    const color = PUMPKIN_COLORS[index % PUMPKIN_COLORS.length];
    const doneLine = s.credited ? t('events.gifted') : t(`events.halloween.steps.${key}.done`, { defaultValue: t('events.conquered') });
    return (
      <li
        key={s.tag}
        className="rounded-xl px-3 py-2.5"
        style={
          state === 'current'
            ? { background: withAlpha(color, 0.12), boxShadow: `inset 0 0 0 2px ${withAlpha(color, 0.7)}` }
            : { background: 'rgba(0,0,0,0.28)', boxShadow: `inset 0 0 0 2px ${state === 'done' ? withAlpha(color, 0.35) : 'rgba(255,255,255,0.07)'}` }
        }
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className={`grid place-items-center w-11 h-11 shrink-0 rounded-lg text-2xl leading-none ${state === 'locked' ? 'grayscale opacity-45' : ''}`}
            style={{ background: 'rgba(0,0,0,0.4)', boxShadow: `inset 0 0 0 2px ${state === 'locked' ? 'rgba(255,255,255,0.1)' : color}` }}
          >
            {s.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <p style={{ ...PIXEL, color: state === 'locked' ? MIST : PAPER }} className="text-lg leading-none">
              {s.name}
            </p>
            <p className="mt-1 text-[13px] leading-snug" style={{ color: state === 'done' ? theme.accentText : MIST }}>
              {state === 'done' ? doneLine : t(`events.halloween.steps.${key}.task`)}
            </p>
          </div>
          {state === 'done' ? (
            <span className="grid place-items-center w-7 h-7 shrink-0 rounded-md" style={{ background: color, color: INK }}>
              <Check className="w-4 h-4" strokeWidth={3} aria-hidden />
              <span className="sr-only">{t('events.conquered')}</span>
            </span>
          ) : state === 'locked' ? (
            <span className="grid place-items-center w-7 h-7 shrink-0 rounded-md bg-white/10" style={{ color: MIST }}>
              <Lock className="w-3.5 h-3.5" aria-hidden />
              <span className="sr-only">{t('events.locked')}</span>
            </span>
          ) : (
            <span style={{ ...PIXEL, color: PAPER }} className="shrink-0 text-lg leading-none tabular-nums" aria-label={t('events.inProgress')}>
              {Math.min(s.progress, s.count)}/{s.count}
            </span>
          )}
        </div>

        {state === 'current' && (
          <div className="mt-2.5 pl-14">
            <p className="text-xs leading-snug" style={{ color: PAPER }}>
              {t(`events.halloween.steps.${key}.gives`)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button type="button" onClick={scrollToList} className={primary} style={{ background: theme.accent, color: INK, boxShadow: '0 3px 0 rgba(0,0,0,0.35)' }}>
                {t('events.halloween.panel.listAction')}
                <ArrowDown className="w-4 h-4" aria-hidden />
              </button>
              {/* a prateleira dos oráculos que também conta (Sombrio e Assustador) */}
              {bonusMoods.map((mood) => {
                const MoodIcon = mood.icon;
                return (
                  <Link
                    key={mood.key}
                    to={`/oracle/acervo?mood=${mood.key}&type=movie`}
                    className={`inline-flex items-center gap-2 min-h-[44px] pl-2.5 pr-3 rounded-lg text-sm font-semibold hover:bg-white/10 transition ${FOCUS_RING}`}
                    style={{ background: 'rgba(0,0,0,0.28)', color: PAPER, boxShadow: `inset 0 0 0 1px ${withAlpha(mood.color, 0.45)}` }}
                  >
                    <MoodIcon className="w-4 h-4 shrink-0" style={{ color: mood.color }} aria-hidden />
                    {t('events.bonusMoodLink', { mood: t(mood.labelKey) })}
                  </Link>
                );
              })}
            </div>
            {/* o ensaio do diretor: a missão pode ser marcada à mão */}
            {event.is_trial && <TrialMarkButton event={event} step={s} theme={theme} />}
          </div>
        )}
      </li>
    );
  };

  const titleId = 'halloween-panel-title';

  return (
    <section
      id="halloween"
      aria-labelledby={titleId}
      className="relative overflow-hidden rounded-2xl scroll-mt-20"
      style={{ background: NIGHT, border: `2px solid ${RAIL}`, boxShadow: '0 6px 0 rgba(0,0,0,0.35)' }}
    >
      <PixelStage height={ROOM_H} paint={paint} repaintKey={sceneKey} scale={roomScale} />

      <div className="px-4 sm:px-6 pt-4 pb-4 sm:pb-5" style={{ borderTop: `2px solid ${RAIL}` }}>
        {/* ---------- Cabeçalho ---------- */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 id={titleId} style={{ ...PIXEL, color: PAPER }} className="text-[1.75rem] sm:text-4xl leading-none">
              {t('events.halloween.trackTitle')}
            </h2>
            <p className="mt-1.5 text-sm tabular-nums" style={{ color: MIST }}>
              {summary}
            </p>
          </div>
          <p
            className="inline-flex items-center gap-1.5 min-h-[28px] px-2.5 rounded-md text-xs font-semibold"
            style={{ background: withAlpha(theme.accent, 0.18), color: theme.accentText, boxShadow: `inset 0 0 0 1px ${withAlpha(theme.accent, 0.45)}` }}
          >
            <span aria-hidden>{theme.emoji}</span>
            {timeLabel}
            {event.is_trial ? (
              <TrialBadge />
            ) : (
              event.is_preview && (
                <span className="ml-1 px-1.5 rounded bg-white/15 text-[10px]" style={{ color: PAPER }}>
                  {t('events.preview')}
                </span>
              )
            )}
          </p>
        </div>

        {/* ---------- As três missões ---------- */}
        {/* no computador as três ficam lado a lado */}
        <ol className="mt-4 grid gap-2 lg:grid-cols-3 lg:gap-3 lg:items-start">{steps.map(missionRow)}</ol>

        {giftedCount > 0 && (
          <p className="mt-3 text-xs leading-snug" style={{ color: MIST }}>
            🎃 {t('events.giftedNote', { seen: event.pre_rated, size: event.list_size, count: giftedCount })}
          </p>
        )}

        {!step && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0 flex-1 basis-[220px] text-[13px] leading-relaxed" style={{ color: MIST }}>
              <strong className="font-semibold" style={{ color: PAPER }}>
                {t('events.halloween.doneTitle')}.
              </strong>{' '}
              {t('events.halloween.doneText', { tag: last?.name ?? '' })}
            </p>
            <Link to="/profile" className={quiet} style={{ color: theme.accentText }}>
              {t('events.viewProfile')}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        )}

        {/* ---------- O Clube do Terror ---------- */}
        {room && (
          <div className="mt-4 flex justify-center">
            <Link
              to={roomPath(room)}
              className={`group inline-flex items-center gap-3 min-h-[52px] pl-2.5 pr-5 rounded-lg transition hover:brightness-110 ${FOCUS_RING}`}
              style={{ background: '#1E0E1A', boxShadow: `inset 0 0 0 2px ${withAlpha(CANDLE, 0.55)}, 0 3px 0 rgba(0,0,0,0.35)` }}
            >
              <PortalSpiral size={34} embers={false} className="transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none" />
              <span style={{ ...PIXEL, color: BONE }} className="text-xl leading-none whitespace-nowrap">
                {t('secretRoom.terror.name')}
              </span>
              <ArrowRight className="w-[18px] h-[18px] shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: CANDLE }} aria-hidden />
            </Link>
          </div>
        )}
      </div>

      {event.is_trial && (
        <div className="pb-4 -mt-1">
          <TrialNote event={event} />
        </div>
      )}
    </section>
  );
};

export default HalloweenPanel;
