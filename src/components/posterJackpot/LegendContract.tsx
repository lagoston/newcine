import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Check, ChevronRight, Loader2, Sparkles } from 'lucide-react';
import PosterArt from './PosterArt';
import { RarityGem } from './CollectorMark';
import { ChipFace } from './Chips';
import { KitPreview } from './CobraKits';
import WaxSeal from './WaxSeal';
import { FOCUS_RING, MIST, PAPER } from '../../lib/oracleTheme';
import { titleOf, type ContractPoster, type LegendContractInfo, type LegendContractResult } from '../../lib/posterJackpot';
import { kitName, type CobraKit } from '../../lib/cobraKits';
import '../../styles/posterJackpot.css';
import '../../styles/posterJackpotVault.css';

// ===========================================================================
// O contrato lendário da Cobra (01/12/2026), as peças de tela.
//
// Pedido do Bruno: "vamos dar um upgrade no mercado negro/contrato da cobra no
// modal jackpot. Agora uma nova modalidade de contrato será possível, contrato
// de dois pôsteres lendários pode dar um dos kits, uma ficha lendária (…) Mais
// itens, kits, entre outras coisas serão adicionadas futuramente a esse
// contrato lendário da cobra no mercado negro."
//
// A lógica (o que está escolhido, assinar, a revelação) mora em ContractPanel,
// junto com o contrato de sempre: é a mesma aba, o mesmo balcão e a mesma
// barra de assinar. Aqui ficam só as três peças próprias dele:
//   • LegendOffer: a oferta. Desde 08/12/2026 é o quarto botão da grade dos
//     contratos, igual aos outros três ("Contrato Lendário": 2 lendários › 1
//     item da Cobra);
//   • LegendPaper: o contrato, com as duas vagas, o cofre e a lista do que a
//     Cobra pode entregar. A lista é feita para crescer (cada prêmio é uma
//     linha), porque outros itens vão entrar no cofre;
//   • LegendReveal: o que saiu do cofre, um kit ou a ficha lendária.
// ===========================================================================

// a Cobra é o Cypher: o retrato dele em pixel (03/12/2026; a foto padrão é das contas novas)
const COBRA_AVATAR = '/oracles/cypher-v1.png';
const keyOf = (p: { id: number; effect: string; copy?: number }) => `${p.id}:${p.effect}:${p.copy ?? 0}`;

// 08/12/2026, pedido do Bruno: "o lendário está muito 'complexo' e nem parece
// fazer parte da mesma situação [...] Repense esses 4 botões para ficarem
// proporcionais." O cartão grande de 06/12 (as fichas dos kits, a provocação e
// o botão dourado "Abrir o cofre") saiu: o contrato lendário é a mesma peça dos
// outros três (TierPicker, em ContractPanel). Quem provoca agora é o cofre da
// Cobra (CobraVault), que aparece com ele escolhido e mostra os kits
// funcionando, com a foto da pessoa.
export const LegendOffer: React.FC<{
  on: boolean;
  disabled: boolean;
  size: number;
  onPick: () => void;
}> = ({ on, disabled, size, onPick }) => {
  const { t } = useTranslation();
  const give = t('jackpot.contract.legend.give', { count: size });
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onPick}
      data-contract="legendary"
      aria-label={`${t('jackpot.contract.names.legendary')}: ${t('jackpot.contract.terms', { give, get: t('jackpot.contract.legend.get') })}`}
      className={`pj-contract-tier ${on ? 'is-on' : ''} ${FOCUS_RING}`}
    >
      <span className="pj-contract-tier-name">{t('jackpot.contract.names.legendary')}</span>
      <span className="pj-tier-deal" aria-hidden>
        <span className="pj-tier-deal-side">
          <RarityGem rarity="legendary" glint={on} />
          <span>{give}</span>
        </span>
        <ChevronRight className="pj-tier-deal-arrow" />
        <span className="pj-tier-deal-side">
          <img src={COBRA_AVATAR} alt="" className="pj-tier-deal-cobra" draggable={false} />
          <span>{t('jackpot.contract.legend.getShort')}</span>
        </span>
      </span>
    </button>
  );
};

// Uma linha do que a Cobra pode entregar.
const Prize: React.FC<{ icon: React.ReactNode; name: string; hint: string; pct: number | null }> = ({ icon, name, hint, pct }) => (
  <li className="pj-legend-prize">
    <span className="pj-legend-prize-icon" aria-hidden>
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="pj-legend-prize-name">{name}</span>
      <span className="pj-legend-prize-hint">{hint}</span>
    </span>
    {pct !== null && <span className="pj-legend-prize-pct">{pct}%</span>}
  </li>
);

export const LegendPaper = React.forwardRef<
  HTMLDivElement,
  {
    info: LegendContractInfo;
    picked: ContractPoster[];
    sealing: boolean;
    reduceMotion: boolean;
    onRemove: (poster: ContractPoster) => void;
  }
>(({ info, picked, sealing, reduceMotion, onRemove }, ref) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const kitPct = info.kitsLeft > 0 ? Math.round(info.kitChance * 100) : 0;
  return (
    <div ref={ref} className={`pj-contract-paper pj-legend-paper ${sealing ? 'is-sealing' : ''}`}>
      <div className="pj-contract-paper-head">
        <h4 className="pj-display pj-contract-paper-title">{t('jackpot.contract.legend.paperTitle')}</h4>
        <p className="pj-contract-terms">
          <RarityGem rarity="legendary" className="w-3.5 h-3.5" />
          {t('jackpot.contract.terms', { give: t('jackpot.contract.legend.give', { count: info.size }), get: t('jackpot.contract.legend.get') })}
        </p>
      </div>

      <div className="pj-legend-deal">
        <ul className="pj-legend-slots">
          {Array.from({ length: info.size }, (_, i) => {
            const poster = picked[i];
            return (
              <li key={poster ? keyOf(poster) : `empty-${i}`}>
                {poster ? (
                  <motion.button
                    type="button"
                    onClick={() => onRemove(poster)}
                    disabled={sealing}
                    aria-label={t('jackpot.contract.slotRemove', { title: titleOf(poster, isPt) })}
                    initial={reduceMotion ? false : { scale: 0.86, opacity: 0 }}
                    animate={sealing && !reduceMotion ? { scale: 0.92, opacity: 0.35 } : { scale: 1, opacity: 1 }}
                    transition={{ duration: sealing ? 0.6 : 0.2 }}
                    className={`pj-legend-slot is-filled ${FOCUS_RING}`}
                  >
                    <PosterArt filePath={poster.file_path} effect={poster.effect} alt="" size="w185" animated={false} className="aspect-[2/3] w-full" mark={{ rarity: poster.rarity, serial: poster.serial, size: 'xs' }} />
                  </motion.button>
                ) : (
                  <span className="pj-legend-slot" role="img" aria-label={t('jackpot.contract.legend.slotEmpty')}>
                    <RarityGem rarity="legendary" className="w-5 h-5 opacity-50" />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <ChevronRight className="pj-legend-arrow" aria-hidden />
        {/* O cofre: fechado até assinar; o selo da Cobra bate na assinatura. */}
        <div className="pj-legend-vault" aria-hidden>
          <span className="pj-legend-vault-door">
            {sealing ? (
              <motion.span initial={reduceMotion ? false : { scale: 1.8, opacity: 0, rotate: -18 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.45 }}>
                <WaxSeal className="w-9 h-9" />
              </motion.span>
            ) : (
              <span className="pj-legend-vault-q">?</span>
            )}
          </span>
        </div>
      </div>

      <div className="pj-legend-prizes">
        <p className="pj-legend-prizes-title">{t('jackpot.contract.legend.prizesTitle')}</p>
        <ul>
          {info.kitsLeft > 0 && (
            <Prize
              icon={<img src={COBRA_AVATAR} alt="" className="w-7 h-7 rounded-full" draggable={false} />}
              name={t('jackpot.contract.legend.prizeKit')}
              hint={t('jackpot.contract.legend.prizeKitHint')}
              pct={kitPct}
            />
          )}
          <Prize
            icon={<ChipFace kind="legend" className="w-7 h-7" />}
            name={t('jackpot.contract.legend.prizeChip')}
            hint={t('jackpot.contract.legend.prizeChipHint')}
            pct={100 - kitPct}
          />
        </ul>
        <p className="pj-contract-fine mt-2">{info.kitsLeft > 0 ? t('jackpot.contract.legend.finePrint') : t('jackpot.contract.legend.allKits')}</p>
      </div>
    </div>
  );
});
LegendPaper.displayName = 'LegendPaper';

// O que saiu do cofre. Fica no lugar do balcão, no fluxo da gaveta (como a
// revelação do contrato de sempre).
export const LegendReveal: React.FC<{
  result: LegendContractResult;
  avatarUrl: string | null;
  username: string;
  reduceMotion: boolean;
  equipping: boolean;
  equipped: boolean;
  onEquip: () => void;
  onClose: () => void;
  // Vai para a roleta com a ficha lendária na frente.
  onSpin?: () => void;
}> = ({ result, avatarUrl, username, reduceMotion, equipping, equipped, onEquip, onClose, onSpin }) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const kit: CobraKit | null = result.kit ? { ...result.kit, owned: true, won_at: null } : null;
  const title = kit ? kitName(kit, isPt) : t('jackpot.contract.legend.chipTitle');
  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-label={kit ? t('jackpot.kits.revealAria', { name: title }) : title}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className="pj-legend-reveal"
    >
      <span className="pj-stars" aria-hidden />
      <div className="relative flex flex-col items-center text-center">
        <motion.span
          initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="pj-contract-ribbon mb-2.5 shrink-0"
        >
          <WaxSeal className="w-[18px] h-[18px] -ml-1" />
          {t('jackpot.contract.legend.ribbon')}
        </motion.span>
        <p className="max-w-[340px] text-[13px] leading-snug" style={{ color: '#CFE9DA' }}>
          {kit ? t('jackpot.kits.revealLeadContract') : t('jackpot.contract.legend.chipLead')}
        </p>

        {kit ? (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 170, damping: 16, delay: 0.15 }}
            className="mt-4 w-full max-w-[380px] shrink-0"
          >
            <KitPreview kit={kit} avatarUrl={avatarUrl} username={username} size="lg" />
          </motion.div>
        ) : (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.6, rotate: -40 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 150, damping: 13, delay: 0.15 }}
            className="pj-legend-chip-stage mt-5 shrink-0"
          >
            <span className="pj-legend-chip-rays" aria-hidden />
            <ChipFace kind="legend" className="relative w-[112px] h-[112px]" />
          </motion.div>
        )}

        <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }}>
          <p className="pj-display pj-gold-text mt-4 text-[24px] sm:text-[30px] font-black leading-none">{title}</p>
          <p className="mt-2 mx-auto max-w-[340px] text-[13px] leading-snug" style={{ color: MIST }}>
            {kit ? t('jackpot.kits.contents') : t('jackpot.contract.legend.chipBody')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {kit ? (
              <button
                type="button"
                onClick={onEquip}
                disabled={equipping || equipped}
                className={`pj-spin inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-bold transition disabled:opacity-80 ${FOCUS_RING}`}
              >
                {equipping ? <Loader2 className="relative w-4 h-4 animate-spin" aria-hidden /> : equipped ? <Check className="relative w-4 h-4" aria-hidden /> : <Sparkles className="relative w-4 h-4" aria-hidden />}
                <span className="relative">{equipped ? t('jackpot.kits.inUse') : t('jackpot.kits.use')}</span>
              </button>
            ) : onSpin ? (
              <button type="button" onClick={onSpin} className={`pj-spin inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-bold ${FOCUS_RING}`}>
                <ChipFace kind="legend" className="relative w-4 h-4" />
                <span className="relative">{t('jackpot.contract.legend.spinNow')}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-semibold transition hover:bg-white/10 ${FOCUS_RING}`}
              style={{ color: '#FFE8A3', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.7)' }}
            >
              {t('jackpot.contract.reveal.back')}
            </button>
          </div>
          <p className="mt-3 text-xs" style={{ color: kit ? MIST : PAPER }}>
            {kit ? (equipped ? t('jackpot.kits.usedHint') : t('jackpot.kits.savedHint')) : t('jackpot.contract.legend.chipCount', { count: Math.max(1, result.legendTickets) })}
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
};
