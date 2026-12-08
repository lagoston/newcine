import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Check, Loader2, Lock, Sparkles, User } from 'lucide-react';
import { FlipFrame } from '../kitFrames/FlipFrame';
import { LiveBanner } from '../liveBanners/LiveBanner';
import { banners, type BannerId } from '../../lib/banners';
import { frames, type FrameId } from '../../lib/frames';
import { fetchCobraKits, fetchMyLook, kitName, type CobraKit, type CobraKitsState, type MyLook } from '../../lib/cobraKits';
import { useAuth } from '../../lib/auth';
import { PAPER, MIST, NIGHT, FOCUS_RING } from '../../lib/oracleTheme';
import '../../styles/posterJackpot.css';
import '../../styles/posterJackpotVault.css';

// Os kits da Cobra na gaveta do Poster Jackpot (11/11/2026): a prévia do kit
// com a cara da pessoa (o banner com a foto dela dentro da moldura do kit), a
// revelação quando um giro com ficha especial traz um kit e, desde 06/12/2026,
// o cofre da Cobra na aba Contrato (antes uma prateleira na Coleção). Desde
// 08/12/2026 os que faltam também aparecem vivos, com a foto da pessoa.

// a Cobra é o Cypher: o retrato dele em pixel (03/12/2026; a foto padrão é das contas novas)
const COBRA_AVATAR = '/oracles/cypher-v1.png';

// Os kits (com "tenho"), a chance, as revelações pendentes e a cara da
// pessoa (foto, nome, moldura e banner em uso).
export function useCobraKits() {
  const { session } = useAuth();
  const uid = session?.user?.id;
  const [state, setState] = useState<CobraKitsState | null>(null);
  const [look, setLook] = useState<MyLook | null>(null);
  const reload = useCallback(async (): Promise<CobraKitsState | null> => {
    try {
      const next = await fetchCobraKits();
      setState(next);
      return next;
    } catch (error) {
      console.error('Kits da Cobra:', error);
      return null;
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (!uid) return;
    fetchMyLook(uid)
      .then(setLook)
      .catch((error) => console.error('Kits da Cobra (perfil):', error));
  }, [uid]);
  return { state, look, setLook, reload };
}

// O banner do kit com a foto da pessoa na moldura do kit.
export const KitPreview: React.FC<{
  kit: CobraKit;
  avatarUrl: string | null;
  username?: string;
  size?: 'lg' | 'sm';
}> = ({ kit, avatarUrl, username = '', size = 'sm' }) => {
  const banner = banners[kit.banner_id as BannerId];
  const frame = frames[kit.frame_id as FrameId];
  const avatarSize = size === 'lg' ? 84 : 56;
  // 08/12/2026: não existe mais a prévia trancada (a silhueta, o cadeado e a
  // cor apagada). No cofre, os kits que a pessoa não tem também aparecem
  // funcionando e com a foto dela. Sem foto, fica o bonequinho na moldura.
  const avatar = avatarUrl ? (
    <FlipFrame frameId={kit.frame_id} src={avatarUrl} alt="" size={avatarSize} />
  ) : (
    <span className={`block shrink-0 rounded-full overflow-hidden ${frame?.className ?? ''}`} style={{ width: avatarSize, height: avatarSize, background: NIGHT, animation: 'none' }}>
      <span className="w-full h-full grid place-items-center" style={{ color: MIST }}>
        <User style={{ width: avatarSize * 0.42, height: avatarSize * 0.42 }} aria-hidden />
      </span>
    </span>
  );
  return (
    <span className={`relative block w-full overflow-hidden rounded-2xl ${banner?.className ?? ''} ${size === 'lg' ? 'h-36' : 'h-24'}`} aria-hidden>
      {/* 03/12/2026: o aquário e o pântano (de enfeite) */}
      <LiveBanner banner={kit.banner_id} />
      <span className={`relative z-10 flex items-center h-full ${size === 'lg' ? 'gap-3.5 px-5' : 'gap-3 px-4'}`}>
        {avatar}
        {size === 'lg' && username && (
          <span className="min-w-0 text-left text-[15px] font-bold truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]" style={{ color: PAPER }}>
            @{username}
          </span>
        )}
      </span>
    </span>
  );
};

// A revelação: a faixa "Item da Cobra", o kit com a cara da pessoa, o nome,
// Usar o kit e Voltar à roleta. Cobre a máquina, como a do pôster.
export const KitReveal: React.FC<{
  kit: CobraKit;
  avatarUrl: string | null;
  username: string;
  reduceMotion: boolean;
  equipping: boolean;
  equipped: boolean;
  onEquip: () => void;
  onClose: () => void;
}> = ({ kit, avatarUrl, username, reduceMotion, equipping, equipped, onEquip, onClose }) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const name = kitName(kit, isPt);
  return (
    <motion.div
      key="kit-reveal"
      role="dialog"
      aria-modal="false"
      aria-label={t('jackpot.kits.revealAria', { name })}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0 z-20 overflow-hidden rounded-[30px]"
      style={{ background: 'radial-gradient(70% 55% at 50% 42%, rgba(61,220,151,0.2), transparent 70%), linear-gradient(180deg, #0b2a22, #08181a 60%, #120a2a)' }}
    >
      <span className="pj-stars" aria-hidden />
      <div className="relative h-full overflow-y-auto py-6 sm:py-7 px-5 flex flex-col items-center justify-center text-center">
        <motion.span
          initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="pj-contract-ribbon mb-2.5 shrink-0"
        >
          <img src={COBRA_AVATAR} alt="" className="w-[18px] h-[18px] -ml-1 rounded-full" />
          {t('jackpot.kits.ribbon')}
        </motion.span>
        <p className="text-[13px] leading-snug" style={{ color: '#CFE9DA' }}>
          {t('jackpot.kits.revealLead')}
        </p>
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 170, damping: 16, delay: 0.15 }}
          className="mt-4 w-full max-w-[380px] shrink-0 rounded-2xl shadow-[0_24px_50px_-18px_rgba(0,0,0,0.95)]"
        >
          <KitPreview kit={kit} avatarUrl={avatarUrl} username={username} size="lg" />
        </motion.div>
        <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }}>
          <p className="pj-display pj-gold-text mt-4 text-[24px] sm:text-[30px] font-black leading-none">{name}</p>
          <p className="mt-2 text-[13px]" style={{ color: MIST }}>
            {t('jackpot.kits.contents')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onEquip}
              disabled={equipping || equipped}
              className={`pj-spin inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-bold transition disabled:opacity-80 ${FOCUS_RING}`}
            >
              {equipping ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : equipped ? <Check className="w-4 h-4" aria-hidden /> : <Sparkles className="w-4 h-4" aria-hidden />}
              {equipped ? t('jackpot.kits.inUse') : t('jackpot.kits.use')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1.5 h-11 px-5 rounded-full text-sm font-semibold transition hover:bg-white/10 ${FOCUS_RING}`}
              style={{ color: '#FFE8A3', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.7)' }}
            >
              {t('jackpot.machine.back')}
            </button>
          </div>
          <p className="mt-3 text-xs" style={{ color: MIST }}>
            {equipped ? t('jackpot.kits.usedHint') : t('jackpot.kits.savedHint')}
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
};

// O cofre da Cobra (06/12/2026), na aba Contrato, com o contrato lendário
// escolhido. Pedido do Bruno: "Remova os kits da cobra de coleção, e os
// adicione na página do contrato da cobra [...] Mostre de maneira provocativa
// os kits nessa parte para instigar o usuário a fazer o contrato". Uma vitrine
// que corre para o lado.
// 08/12/2026, pedido do Bruno: "vamos deixar os banners ao invés de
// bloqueados, funcionando e com a foto do usuário, para instiga-los, e deixe os
// mais recentes criados por primeiro". Todo kit aparece vivo e com a foto da
// pessoa na moldura dele, seja dela ou não: a diferença fica no rodapé do
// cartão ("No cofre" ou Usar o kit / Em uso). A ordem é a dos kits mais novos
// primeiro: o banco manda na ordem de criação (cobra_kits.sort, 1 = o primeiro
// kit que existiu) e aqui ela é invertida.
export const CobraVault: React.FC<{
  kits: CobraKit[];
  avatarUrl: string | null;
  inUse: (kit: CobraKit) => boolean;
  busyId: string | null;
  onUse: (kit: CobraKit) => void;
}> = ({ kits, avatarUrl, inUse, busyId, onUse }) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const owned = kits.filter((k) => k.owned).length;
  const left = kits.length - owned;
  const ordered = [...kits].reverse();
  const lead = left === 0 ? t('jackpot.kits.vaultLeadAll') : owned === 0 ? t('jackpot.kits.vaultLeadNone', { count: kits.length }) : t('jackpot.kits.vaultLeadSome', { count: left });
  return (
    <section className="pj-vault mt-5" aria-labelledby="pj-vault-title">
      <div className="flex items-end justify-between gap-3">
        <h3 id="pj-vault-title" className="pj-display pj-gold-text text-[19px] sm:text-[21px] font-black leading-none inline-flex items-center gap-2">
          <img src={COBRA_AVATAR} alt="" className="w-6 h-6 rounded-full" />
          {t('jackpot.kits.vaultTitle')}
        </h3>
        <span className="shrink-0 text-[12.5px] tabular-nums" style={{ color: MIST }}>
          {t('jackpot.kits.vaultCount', { owned, total: kits.length })}
        </span>
      </div>
      <p className="pj-vault-lead">{lead}</p>
      <ul className="pj-vault-row">
        {ordered.map((kit) => {
          const using = kit.owned && inUse(kit);
          return (
            <li key={kit.id} className={`pj-vault-card ${kit.owned ? 'is-owned' : 'is-vault'}`}>
              <span className="pj-vault-art relative block">
                <KitPreview kit={kit} avatarUrl={avatarUrl} />
              </span>
              <div className="mt-2 px-1 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[13.5px] font-semibold" style={{ color: kit.owned ? PAPER : '#E9D08A' }}>
                  {kitName(kit, isPt)}
                </span>
                {kit.owned ? (
                  using ? (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: '#A7F3D0' }}>
                      <Check className="w-3.5 h-3.5" aria-hidden />
                      {t('jackpot.kits.inUse')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUse(kit)}
                      disabled={busyId !== null}
                      className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-bold transition hover:bg-white/10 disabled:opacity-60 ${FOCUS_RING}`}
                      style={{ color: '#FFE8A3', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.7)' }}
                    >
                      {busyId === kit.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Sparkles className="w-3.5 h-3.5" aria-hidden />}
                      {t('jackpot.kits.use')}
                    </button>
                  )
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold" style={{ color: '#E9D08A' }}>
                    <Lock className="w-3 h-3" aria-hidden />
                    {t('jackpot.kits.vaultLocked')}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
