import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, type MotionProps, type Transition } from 'framer-motion';
import { Check, Loader2, Sparkles } from 'lucide-react';
import PosterArt, { EffectTag } from './PosterArt';
import { SerialLine } from './CollectorMark';
import { PAPER, MIST, FOCUS_RING, withAlpha } from '../../lib/oracleTheme';
import { RARITY_META, titleOf, type PosterEffect, type PosterItem, type PosterRarity } from '../../lib/posterJackpot';
import '../../styles/posterJackpot.css';

// A revelação do prêmio do Poster Jackpot: raios na cor da raridade, o
// pôster virando, a raridade em Cinzel Decorative, o Nº, o título, o efeito,
// Equipar e Voltar. 04/11/2026: saiu de dentro do PosterJackpotSheet para a
// roleta e o Mercado Negro da Cobra usarem a MESMA revelação (o contrato só
// troca a faixa de cima, "Contrato da Cobra" no lugar de "Giro da Sorte", e a
// linha de baixo). Assim, qualquer ajuste na revelação vale para os dois.

const SPARK_COLORS = ['#FFE8A3', '#F4C454', '#FF7AD9', '#8FE9FF', '#FFFFFF'];

// 11/12/2026 (Bruno: "Todo pôster que sai na roleta, fica invisível nos
// segundos iniciais até aparecer, faça com que tenham 4 animações para
// aparecer de maneira smooth de acordo com a raridade"). Antes o pôster
// entrava girando de lado (quase de perfil, invisível) enquanto a imagem
// grande ainda baixava. Agora a imagem já vem pronta (preloadPosterArt,
// na roleta e no contrato), o pôster pequeno da fita fica por baixo enquanto
// isso, e cada raridade tem a sua entrada:
//   • comum: sobe devagar, saindo do desfoque;
//   • raro: a carta vira de costas para frente, com um halo azul;
//   • épico: chega girando de longe e pousa com um tranco, uma onda roxa em
//     volta e um brilho que atravessa a capa;
//   • lendário: um vulto dourado acende lá em cima, desce num facho de luz,
//     pousa com um anel de ouro e o brilho passa pela capa.
// `land` é quando o pôster assenta: as faíscas e os textos saem a partir dele.
// Com "reduzir movimento", só aparece (sem mexer).
//
// 11/12/2026, 21h34 (Bruno: alguns comuns ainda apareciam tarde): as entradas
// não usam mais `filter` (desfoque e brilho) no pôster. No celular, animar o
// filtro de um pôster com efeito (holográfico, ultra vermelho) obriga a
// repintar tudo a cada quadro e podia travar a entrada; agora só mexem posição,
// tamanho e opacidade, e o brilho do lendário é uma camada por cima que apaga.
type Entrance = { initial: MotionProps['initial']; animate: MotionProps['animate']; transition: Transition; land: number };
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const ENTRANCE: Record<PosterRarity, Entrance> = {
  common: {
    initial: { opacity: 0, y: 30, scale: 0.9 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: { duration: 0.6, ease: EASE_OUT, opacity: { duration: 0.35 } },
    land: 0.4,
  },
  rare: {
    initial: { rotateY: -180, scale: 0.82, y: 10 },
    animate: { rotateY: 0, scale: 1, y: 0 },
    transition: { rotateY: { type: 'spring', stiffness: 70, damping: 13 }, scale: { duration: 0.8, ease: EASE_OUT }, y: { duration: 0.8, ease: EASE_OUT } },
    land: 0.7,
  },
  epic: {
    initial: { opacity: 0, scale: 0.3, rotate: -18, y: 60 },
    animate: { opacity: 1, scale: 1, rotate: 0, y: 0 },
    transition: { type: 'spring', stiffness: 170, damping: 15, mass: 0.9, opacity: { duration: 0.25 } },
    land: 0.55,
  },
  legendary: {
    initial: { opacity: 0, y: -150, scale: 0.5 },
    animate: {
      opacity: [0, 1, 1, 1],
      y: [-150, -150, 8, 0],
      scale: [0.5, 0.56, 1.06, 1],
    },
    transition: { duration: 1.6, times: [0, 0.3, 0.72, 1], ease: ['easeOut', 'easeIn', 'easeOut'] },
    land: 1.15,
  },
};

const REDUCED: Entrance = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.25 }, land: 0 };

// A luz que atravessa a capa (épico e lendário), por cima do pôster.
const Sweep: React.FC<{ delay: number; color: string }> = ({ delay, color }) => (
  <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
    <motion.span
      className="absolute inset-y-[-20%] w-1/2"
      style={{ background: `linear-gradient(100deg, transparent, ${color}, transparent)` }}
      initial={{ left: '-60%', opacity: 0 }}
      animate={{ left: ['-60%', '120%'], opacity: [0, 1, 0] }}
      transition={{ duration: 0.9, delay, ease: 'easeInOut' }}
    />
  </span>
);

// Um anel que se abre atrás do pôster quando ele pousa.
const Ring: React.FC<{ delay: number; color: string; size?: number }> = ({ delay, color, size = 1.9 }) => (
  <motion.span
    aria-hidden
    className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[120%] rounded-full"
    style={{ x: '-50%', y: '-50%', boxShadow: `0 0 0 3px ${color}, 0 0 30px 6px ${color}` }}
    initial={{ scale: 0.35, opacity: 0 }}
    animate={{ scale: [0.35, 0.35, size], opacity: [0, 0.95, 0] }}
    transition={{ duration: 0.85, delay, times: [0, 0.06, 1], ease: 'easeOut' }}
  />
);
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

export const Twinkle: React.FC<{ className?: string; color?: string }> = ({ className = '', color = '#FFE8A3' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill={color} />
  </svg>
);

const JackpotReveal: React.FC<{
  item: PosterItem;
  effect: PosterEffect;
  reduceMotion: boolean;
  equipping: boolean;
  equipped: boolean;
  onEquip: () => void;
  onClose: () => void;
  backLabel: string;
  // A faixa acima do pôster (Giro da Sorte, Contrato da Cobra).
  ribbon?: React.ReactNode;
  // Uma linha extra sob o efeito (barra da sorte cheia, chance do contrato).
  note?: React.ReactNode;
  // Na roleta a revelação cobre a máquina (absolute); no Mercado Negro ela
  // ocupa o lugar do balcão, no fluxo da gaveta (a aba pode ser mais alta
  // que a tela, e cobrir tudo esconderia o pôster lá embaixo).
  inline?: boolean;
}> = ({ item, effect, reduceMotion, equipping, equipped, onEquip, onClose, backLabel, ribbon = null, note = null, inline = false }) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const meta = RARITY_META[item.rarity];
  const title = titleOf(item, isPt);
  const big = item.rarity === 'legendary' || item.rarity === 'epic';
  const entrance = ENTRANCE[item.rarity];
  const land = reduceMotion ? 0 : entrance.land;

  const sparks = useMemo(() => {
    const count = { common: 14, rare: 20, epic: 28, legendary: 40 }[item.rarity];
    return Array.from({ length: count }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const distance = 90 + Math.random() * (big ? 170 : 110);
      const second = item.rarity === 'legendary' && i % 2 === 1;
      return {
        dx: `${Math.cos(angle) * distance}px`,
        dy: `${Math.sin(angle) * distance}px`,
        s: `${6 + Math.random() * (big ? 12 : 8)}px`,
        c: i % 4 === 0 ? meta.color : pick(SPARK_COLORS),
        d: `${1.1 + Math.random() * 0.8}s`,
        // 11/12/2026: as faíscas saem quando o pôster pousa (o lendário, uma segunda leva logo depois)
        delay: `${ENTRANCE[item.rarity].land + (second ? 0.45 : 0) + Math.random() * 0.25}s`,
      };
    });
  }, [item, big, meta.color]);

  return (
    <motion.div
      key="reveal"
      role="dialog"
      aria-modal="false"
      aria-label={t('jackpot.machine.revealAria', { rarity: t(`jackpot.rarity.${item.rarity}`), title })}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`${inline ? 'relative flex min-h-[460px]' : 'absolute inset-0 z-20'} overflow-hidden rounded-[30px]`}
      style={{ background: `radial-gradient(70% 55% at 50% 40%, ${withAlpha(meta.color, 0.28)}, transparent 70%), linear-gradient(180deg, #0f1645, #0a0e2c 60%, #150a33)` }}
    >
      <span className="pj-stars" aria-hidden />
      <span className="pj-rays" aria-hidden style={{ ['--pj-ray' as string]: withAlpha(meta.color, big ? 0.55 : 0.35) }} />
      {!reduceMotion && <span className="pj-flash" aria-hidden />}
      {!reduceMotion &&
        sparks.map((spark, i) => (
          <span
            key={i}
            aria-hidden
            className="pj-spark"
            style={{ ['--dx' as string]: spark.dx, ['--dy' as string]: spark.dy, ['--s' as string]: spark.s, ['--c' as string]: spark.c, ['--d' as string]: spark.d, ['--delay' as string]: spark.delay }}
          />
        ))}

      <div className={`relative ${inline ? 'flex-1 py-5' : 'h-full overflow-y-auto py-6 sm:py-7'} px-5 flex flex-col items-center justify-center text-center`}>
        {ribbon}
        {/* No fluxo (Mercado Negro) o pôster também acompanha a altura da
            tela, para Equipar e Voltar caberem sem rolar no celular baixo e
            no computador. */}
        <div
          className={`relative ${inline ? 'w-[min(40vw,184px,21dvh)]' : 'w-[min(40vw,184px)]'} shrink-0`}
          style={{ perspective: 900 }}
          data-entrance={item.rarity}
        >
          {/* o lendário desce num facho de luz */}
          {!reduceMotion && item.rarity === 'legendary' && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute left-1/2 -top-[60%] w-[140%] h-[220%]"
              style={{ x: '-50%', background: `radial-gradient(50% 50% at 50% 45%, ${withAlpha(meta.color, 0.5)}, ${withAlpha(meta.color, 0.16)} 60%, transparent)` }}
              initial={{ opacity: 0, scaleX: 0.3 }}
              animate={{ opacity: [0, 0.95, 0.95, 0.3], scaleX: [0.3, 0.6, 1, 1] }}
              transition={{ duration: 1.9, times: [0, 0.3, 0.7, 1], ease: 'easeOut' }}
            />
          )}
          {/* o raro acende um halo azul enquanto vira */}
          {!reduceMotion && item.rarity === 'rare' && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-[-18%] rounded-[40%]"
              style={{ background: `radial-gradient(closest-side, ${withAlpha(meta.color, 0.55)}, transparent)` }}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: [0, 1, 0.45], scale: [0.6, 1.1, 1] }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
            />
          )}
          {!reduceMotion && item.rarity === 'epic' && <Ring delay={land - 0.1} color={withAlpha(meta.color, 0.85)} />}
          {!reduceMotion && item.rarity === 'legendary' && (
            <>
              <Ring delay={land - 0.12} color={withAlpha(meta.color, 0.9)} size={2.2} />
              <Ring delay={land + 0.08} color={withAlpha('#FFFFFF', 0.6)} size={1.6} />
            </>
          )}
          <motion.div
            className="relative"
            style={{ transformStyle: 'preserve-3d' }}
            initial={reduceMotion ? REDUCED.initial : entrance.initial}
            animate={reduceMotion ? REDUCED.animate : entrance.animate}
            transition={reduceMotion ? { duration: 0.25 } : { ...entrance.transition, delay: 0.08 }}
          >
            <div className="relative" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
              <PosterArt
                filePath={item.file_path}
                effect={effect}
                alt={title}
                size="w500"
                placeholderSize="w185"
                loading="eager"
                className="aspect-[2/3] rounded-2xl shadow-[0_24px_50px_-18px_rgba(0,0,0,0.95)]"
                mark={{ rarity: item.rarity, serial: item.serial, size: 'md' }}
              />
              {/* o vulto dourado do lendário: a capa coberta de luz, que apaga ao pousar */}
              {!reduceMotion && item.rarity === 'legendary' && (
                <motion.span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-2xl"
                  style={{ background: 'radial-gradient(90% 70% at 50% 45%, #FFF8E2, #FFD76A 70%, #F4B53A)' }}
                  initial={{ opacity: 0.95 }}
                  animate={{ opacity: [0.95, 0.85, 0.25, 0] }}
                  transition={{ duration: 1.6, delay: 0.08, times: [0, 0.3, 0.72, 1], ease: 'easeOut' }}
                />
              )}
              {!reduceMotion && big && <Sweep delay={land + 0.05} color={item.rarity === 'legendary' ? 'rgba(255,240,190,0.75)' : 'rgba(255,255,255,0.55)'} />}
            </div>
            {/* o verso da carta do raro (aparece enquanto ela vira) */}
            {!reduceMotion && item.rarity === 'rare' && (
              <div
                aria-hidden
                className="absolute inset-0 grid place-items-center rounded-2xl"
                style={{
                  transform: 'rotateY(180deg)',
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  background: `radial-gradient(80% 60% at 50% 40%, ${withAlpha(meta.color, 0.45)}, transparent 70%), linear-gradient(160deg, #1c2a78, #0a0e2c 60%, #15204f)`,
                  boxShadow: `inset 0 0 0 3px ${withAlpha(meta.color, 0.9)}, inset 0 0 0 7px #0a0e2c, inset 0 0 0 8px ${withAlpha(meta.color, 0.5)}`,
                }}
              >
                <Twinkle className="w-1/3" color={meta.color} />
              </div>
            )}
          </motion.div>
        </div>

        <motion.p
          initial={reduceMotion ? false : { opacity: 0, y: 10, letterSpacing: '0.3em' }}
          animate={{ opacity: 1, y: 0, letterSpacing: '0.04em' }}
          transition={{ duration: 0.6, delay: land + 0.05, ease: 'easeOut' }}
          className="pj-display mt-4 text-[26px] sm:text-[32px] font-black leading-none"
          style={{ color: meta.color, textShadow: `0 0 18px ${meta.glow}, 0 2px 0 rgba(0,0,0,0.6)` }}
        >
          {t(`jackpot.rarity.${item.rarity}`)}
        </motion.p>
        <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: land + 0.25 }}>
          <SerialLine rarity={item.rarity} serial={item.serial} className="mt-2 text-[12.5px]" />
          <p className="mt-1.5 text-[15px] font-semibold leading-snug" style={{ color: PAPER }}>
            {title}
            {item.year ? <span className="font-normal" style={{ color: MIST }}> ({item.year})</span> : null}
          </p>
          {effect !== 'none' && <EffectTag effect={effect} className="mt-2" />}
          {note}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onEquip}
              disabled={equipping || equipped}
              className={`pj-spin inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-bold transition disabled:opacity-80 ${FOCUS_RING}`}
            >
              {equipping ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : equipped ? <Check className="w-4 h-4" aria-hidden /> : <Sparkles className="w-4 h-4" aria-hidden />}
              {equipped ? t('jackpot.collection.equipped') : t('jackpot.collection.equip')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-semibold transition hover:bg-white/10 ${FOCUS_RING}`}
              style={{ color: '#FFE8A3', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.7)' }}
            >
              {backLabel}
            </button>
          </div>
          <p className="mt-3 text-xs" style={{ color: MIST }}>
            {equipped ? t('jackpot.collection.equipHint') : t('jackpot.machine.savedHint')}
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
};

export default JackpotReveal;
