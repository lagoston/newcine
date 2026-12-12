import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Check, Copy, Gift, Heart, Loader2, Share2, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import OracleSheet, { SheetFade } from '../OracleSheet';
import PosterArt from './PosterArt';
import { preloadPosterArt } from './posterArtPreload';
import { RarityGem } from './CollectorMark';
import ChipRack, { ChipFace, type ChipKind } from './Chips';
import LuckyMeter from './LuckyMeter';
import JackpotReel, { reelKey, type JackpotReelHandle, type ReelCard } from './JackpotReel';
import JackpotReveal, { Twinkle } from './JackpotReveal';
import ContractPanel from './ContractPanel';
import { KitReveal, useCobraKits } from './CobraKits';
import { ackCobraKitDrops, equipCobraKit, kitName, kitUseErrorKey, type CobraKit, type CobraKitDrop } from '../../lib/cobraKits';
import { MOOD_BY_KEY } from '../../lib/moods';
import { ORACLE_BY_ID, PAPER, MIST, FOCUS_RING, VELVET, type OracleId } from '../../lib/oracleTheme';
import {
  EFFECTS,
  RARITY_META,
  EFFECT_META,
  LUCKY_ODDS,
  claimDailyChip,
  claimMission,
  equipPoster,
  fetchJackpotCatalog,
  peekJackpotCatalog,
  getContractBoard,
  loadJackpotFont,
  loadMyPosters,
  notifyPostersChanged,
  refreshMyPosters,
  pullErrorCode,
  pullJackpot,
  specialFields,
  titleOf,
  unequipPoster,
  type CatalogPoster,
  type ContractBoard,
  type JackpotMission,
  type DailyReward,
  type JackpotState,
  type OwnedPoster,
  type PosterEffect,
  type PosterRarity,
  type PullResult,
} from '../../lib/posterJackpot';
import { isJackpotMuted, playReveal, primeJackpotAudio, setJackpotMuted } from '../../lib/jackpotSound';
import { INVITE_REWARD, copyInvite, getMyInvite, shareInvite, type MyInvite } from '../../lib/invite';
import { getMyTrades, type PosterTrade } from '../../lib/posterTrades';
import { useBus } from '../../lib/bus';
import PosterTradesPanel from './PosterTradesPanel';
import PosterInfoSheet from './PosterInfoSheet';
import { DailyChipReward } from './DailyChip';
import WeekTrail from './WeekTrail';
import { useTrailCopy } from './trailCopy';
import { supabase } from '../../lib/supabase';
import '../../styles/pixelSheet.css';
import '../../styles/pixelUi.css';
import '../../styles/posterJackpot.css';

// O menu expandido do título mora na PosterInfoSheet desde 15/11/2026.

// Poster Jackpot: a roleta do Oracle Hub. Um palco de parque encantado
// (céu estrelado, moldura dourada em arco, lâmpadas de letreiro correndo)
// com a fita de pôsteres do estilo CS:GO, a revelação do prêmio com raios
// na cor da raridade e faíscas, a coleção (só os pôsteres) e as missões.

// 03/11/2026 (tarde), pedido do Bruno: o pôquer virou um jogo à parte (Pôster
// Poker, botão próprio na home) e a aba Pôquer saiu da gaveta. Voltam as 4 abas.
// 04/11/2026: a 5ª aba, Contrato (o Mercado Negro da Cobra), logo depois da
// Coleção — é de lá que saem os pôsteres que entram no contrato.
export type JackpotTab = 'machine' | 'collection' | 'contract' | 'trades' | 'missions';
type Tab = JackpotTab;

const RARITY_ASC: PosterRarity[] = ['common', 'rare', 'epic', 'legendary'];
const ARCH_BULBS = 17;
const BASE_BULBS = 13;

// 04/11/2026 (piscada ao voltar para a Roleta): a Roleta remontada abria um
// quadro com o "carregando" (e a janela da fita 20 px mais baixa) antes da
// fita, a cada troca de aba. Com o catálogo à mão, a fita já sai no primeiro
// quadro. 18/11/2026 (Reborn, onda 2a): o "à mão" era uma cópia guardada neste
// arquivo (catalogMemo); agora é a leitura na hora da camada de dados
// (peekJackpotCatalog), a mesma consulta que fetchJackpotCatalog alimenta.

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const weighted = <T,>(list: T[], weight: (value: T) => number): T => {
  const total = list.reduce((sum, value) => sum + weight(value), 0);
  let roll = Math.random() * total;
  for (const value of list) {
    roll -= weight(value);
    if (roll <= 0) return value;
  }
  return list[list.length - 1];
};

// Monta o sorteador da fita: só versões que ainda podem sair para a pessoa
// com esta ficha, nas mesmas chances do banco. Com o bônus do Giro da Sorte a
// fita só mostra raros, épicos e lendários (20/50/30, sem comuns); os efeitos
// seguem a ficha (a especial sempre tem efeito).
const makeFiller = (catalog: CatalogPoster[], owned: Set<string>, kind: ChipKind, luckyBonus: boolean) => {
  const versions: PosterEffect[] = kind === 'special' ? EFFECTS : ['none', ...EFFECTS];
  const open = (item: CatalogPoster) => versions.filter((effect) => !owned.has(`${item.id}:${effect}`));
  const obtainable = catalog.filter((item) => open(item).length > 0);
  const lucky = luckyBonus ? obtainable.filter((item) => LUCKY_ODDS[item.rarity]) : [];
  // A ficha lendária (01/12/2026): a fita só mostra lendários.
  const legend = kind === 'legend' ? obtainable.filter((item) => item.rarity === 'legendary') : [];
  const pool = legend.length ? legend : lucky.length ? lucky : obtainable.length ? obtainable : catalog;
  const odds = (r: PosterRarity) => (luckyBonus && LUCKY_ODDS[r]) || RARITY_META[r].odds;
  return (want?: PosterRarity): ReelCard | null => {
    if (!pool.length) return null;
    let rarity = want;
    if (rarity && !pool.some((item) => item.rarity === rarity)) return null;
    if (!rarity) {
      const present = RARITY_ASC.filter((r) => pool.some((item) => item.rarity === r));
      rarity = weighted(present, odds);
    }
    const item = pick(pool.filter((p) => p.rarity === rarity));
    const free = open(item);
    const effects = (free.length ? free : versions).filter((effect) => effect !== 'none');
    const plain = kind !== 'special' && (free.length ? free : versions).includes('none');
    // efeito da ficha comum: 5% dos giros, como no banco (03/12/2026: foi a 3%
    // e voltou a 5% a pedido do Bruno, "Pode manter então")
    const effect: PosterEffect =
      plain && (Math.random() > 0.05 || !effects.length)
        ? 'none'
        : effects.length
          ? weighted(effects, (e) => EFFECT_META[e as Exclude<PosterEffect, 'none'>].odds)
          : 'none';
    return { key: reelKey(), item, effect };
  };
};

// ---------------------------------------------------------------------------
// Peças do palco
// ---------------------------------------------------------------------------

// Ângulos das lâmpadas do arco, espaçadas pelo comprimento do arco (e não
// pelo ângulo, que juntaria lâmpadas nas pontas).
const ARCH_ANGLES = (() => {
  const a = 4;
  const steps = 400;
  const lengths = [0];
  for (let k = 1; k <= steps; k++) {
    const t0 = Math.PI - ((k - 1) / steps) * Math.PI;
    const t1 = Math.PI - (k / steps) * Math.PI;
    lengths.push(lengths[k - 1] + Math.hypot(a * (Math.cos(t1) - Math.cos(t0)), Math.sin(t1) - Math.sin(t0)));
  }
  const total = lengths[steps];
  return Array.from({ length: ARCH_BULBS }, (_, i) => {
    const target = (total * i) / (ARCH_BULBS - 1);
    const k = lengths.findIndex((len) => len >= target - 1e-9);
    return Math.PI - (Math.max(0, k) / steps) * Math.PI;
  });
})();

// Lâmpadas correndo pelo arco da moldura e na base.
const Marquee: React.FC<{ fast: boolean }> = ({ fast }) => (
  <div aria-hidden className={`absolute inset-0 pointer-events-none ${fast ? 'pj-fast' : ''}`}>
    {ARCH_ANGLES.map((angle, i) => {
      return (
        <span
          key={`a${i}`}
          className="pj-bulb absolute"
          style={{ left: `calc(${50 + Math.cos(angle) * 45.5}% - 3.5px)`, top: `${10 + (1 - Math.sin(angle)) * 50}px`, ['--i' as string]: i }}
        />
      );
    })}
    <div className="absolute inset-x-6 bottom-2.5 flex justify-between">
      {Array.from({ length: BASE_BULBS }, (_, i) => (
        <span key={`b${i}`} className="pj-bulb" style={{ ['--i' as string]: ARCH_BULBS + i }} />
      ))}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// A roleta
// ---------------------------------------------------------------------------

const Machine: React.FC<{
  state: JackpotState;
  owned: OwnedPoster[] | null;
  onState: (patch: Partial<JackpotState>) => void;
  onCollectionChanged: () => void;
  onInvite: () => void;
  // A fita parada guardada entre as trocas de aba (ver JackpotReel).
  reelParkId: number;
}> = ({ state, owned, onState, onCollectionChanged, onInvite, reelParkId }) => {
  // (A ficha lendária, 01/12/2026, entra aqui como mais um tipo de ficha: ver
  // Chips.tsx. Ela sai por jackpot_pull_legend e não usa o Giro da Sorte.)
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const reduceMotion = !!useReducedMotion();
  const reelRef = useRef<JackpotReelHandle>(null);
  const [catalog, setCatalog] = useState<CatalogPoster[] | null>(() => peekJackpotCatalog());
  // A ficha escolhida no porta-fichas.
  const [kind, setKind] = useState<ChipKind>(state.legendTickets > 0 ? 'legend' : state.tickets > 0 || !state.specialAvailable ? 'normal' : 'special');
  // Um giro com o bônus do Giro da Sorte em andamento (do toque em girar até
  // fechar a revelação).
  const [luckyRun, setLuckyRun] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'landed' | 'revealed'>('idle');
  const [result, setResult] = useState<PullResult | null>(null);
  const [winnerKey, setWinnerKey] = useState<string | null>(null);
  const [equipping, setEquipping] = useState(false);
  const [equipped, setEquipped] = useState(false);
  const [muted, setMuted] = useState(isJackpotMuted);
  // A casa da barra que acabou de acender.
  const [freshCell, setFreshCell] = useState<number | null>(null);
  const busyRef = useRef(false);
  // Kits da Cobra (11/11/2026): 20% dos giros com ficha especial traziam um
  // kit (moldura + banner) JUNTO com o pôster. 01/12/2026, pedido do Bruno:
  // "Vamos remover os 'kits da cobra' de serem ganhos com fichas especiais em
  // 20% dos lançamentos" — os kits agora vêm do contrato lendário da Cobra
  // (aba Contrato) e a chance no banco é 0. O letreiro e a pergunta ao banco
  // depois do giro só voltam se a chance voltar a ser maior que zero; a
  // revelação pendente (um kit ganho antes e ainda não visto) continua.
  const cobra = useCobraKits();
  const [kitDrop, setKitDrop] = useState<CobraKitDrop | null>(null);
  const [showKit, setShowKit] = useState(false);
  const [kitEquipping, setKitEquipping] = useState(false);
  const [kitEquipped, setKitEquipped] = useState(false);
  const kitOf = (drop: CobraKitDrop | null): CobraKit | null => (drop && cobra.state?.kits.find((k) => k.id === drop.kit_id)) || null;
  const kitsMissing = cobra.state ? cobra.state.kits.some((k) => !k.owned) : false;
  const kitPct = Math.round((cobra.state?.chance ?? 0) * 100);
  const kitOnSpin = kitsMissing && kitPct > 0;
  // Uma revelação que ficou para trás (a gaveta fechou antes de ver) aparece
  // uma vez, quando a roleta abre de novo.
  const pendingCheckedRef = useRef(false);
  useEffect(() => {
    if (pendingCheckedRef.current || !cobra.state) return;
    pendingCheckedRef.current = true;
    const first = cobra.state.unseen[0];
    if (first && phase === 'idle') {
      setKitDrop(first);
      setShowKit(true);
    }
  }, [cobra.state, phase]);

  const closeKit = () => {
    const drop = kitDrop;
    setShowKit(false);
    setKitDrop(null);
    setKitEquipped(false);
    if (drop) {
      ackCobraKitDrops([drop.id])
        .catch((error) => console.error('Kits da Cobra (visto):', error))
        .finally(() => cobra.reload());
    }
  };

  const equipKit = async () => {
    const kit = kitOf(kitDrop);
    if (!kit) return;
    setKitEquipping(true);
    try {
      const used = await equipCobraKit(kit.id);
      setKitEquipped(true);
      cobra.setLook((look) => (look ? { ...look, frame: used.frameId, banner: used.bannerId } : look));
      toast.success(t('jackpot.kits.usedToast', { name: kitName(kit, isPt) }));
    } catch (error) {
      console.error('Kits da Cobra (usar):', error);
      toast.error(t(kitUseErrorKey(error)));
    } finally {
      setKitEquipping(false);
    }
  };

  useEffect(() => {
    let alive = true;
    fetchJackpotCatalog()
      .then((list) => {
        if (alive) setCatalog(list);
      })
      .catch((error) => {
        console.error('Poster Jackpot catalog:', error);
        if (alive) setCatalog([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  // O Giro da Sorte (18/11/2026, pedido do Bruno): não é mais um giro grátis.
  // Com um guardado, o próximo giro com ficha comum sai com as chances dele e
  // gasta a ficha; o banco aplica sozinho. Parada, com a ficha comum escolhida,
  // a máquina já fica dourada e mostra as chances do Giro da Sorte ("armada");
  // durante o giro e a revelação vale o que era na hora de girar (luckyRun).
  // 02/12/2026 (pedido do Bruno: "faça com que apenas fichas básicas possam ser
  // usadas no giro da sorte"): a ficha especial gira normal e o bônus continua
  // guardado; a barra da sorte vira o atalho para girar com uma ficha comum.
  const armed = state.luckySpins > 0 && kind === 'normal';
  const luckyMode = luckyRun || (phase === 'idle' && armed);
  // Com a ficha lendária escolhida a máquina também fica dourada, mas o
  // letreiro é o dela (sempre um lendário).
  const legendMode = kind === 'legend' && !luckyRun;
  const ownedSet = useMemo(() => new Set((owned || []).map((p) => `${p.id}:${p.effect}`)), [owned]);
  const filler = useMemo(() => makeFiller(catalog || [], ownedSet, kind, luckyMode), [catalog, ownedSet, kind, luckyMode]);

  // Lendários que ainda podem sair (qualquer versão), para a ficha lendária.
  const legendLeft = useMemo(
    () => (catalog || []).filter((item) => item.rarity === 'legendary' && (['none', ...EFFECTS] as PosterEffect[]).some((effect) => !ownedSet.has(`${item.id}:${effect}`))).length,
    [catalog, ownedSet]
  );
  const left = kind === 'special' ? state.remainingSpecial : kind === 'legend' ? legendLeft : state.remaining;
  const complete = state.remaining <= 0;
  const hasChip = kind === 'special' ? state.specialAvailable : kind === 'legend' ? state.legendTickets > 0 : state.tickets > 0;
  // A ficha lendária acabou (aqui ou em outro aparelho): volta para a comum.
  useEffect(() => {
    if (kind === 'legend' && state.legendTickets <= 0 && phase === 'idle') setKind(state.tickets > 0 || !state.specialAvailable ? 'normal' : 'special');
  }, [kind, state.legendTickets, state.tickets, state.specialAvailable, phase]);
  const canSpin = hasChip && left > 0;
  const spinning = phase === 'spinning';

  // chip: a ficha deste giro (a escolhida no porta-fichas, ou a comum quando o
  // giro vem da barra da sorte).
  const run = async (chip: ChipKind = kind) => {
    if (busyRef.current || !catalog?.length) return;
    if (complete) {
      toast(t('jackpot.machine.complete'));
      return;
    }
    const pullKind = chip;
    const chipOk = chip === 'special' ? state.specialAvailable : chip === 'legend' ? state.legendTickets > 0 : state.tickets > 0;
    const chipLeft = chip === 'special' ? state.remainingSpecial : chip === 'legend' ? legendLeft : state.remaining;
    if (!chipOk) {
      toast(pullKind === 'special' ? t('jackpot.machine.noSpecial') : pullKind === 'legend' ? t('jackpot.machine.noLegend') : t('jackpot.machine.noTickets'));
      return;
    }
    if (chipLeft <= 0) {
      toast(pullKind === 'legend' ? t('jackpot.machine.legendComplete') : t('jackpot.machine.specialComplete'));
      return;
    }
    busyRef.current = true;
    primeJackpotAudio();
    setLuckyRun(pullKind === 'normal' && state.luckySpins > 0);
    setPhase('spinning');
    setWinnerKey(null);
    setEquipped(false);
    setFreshCell(null);
    reelRef.current?.windUp();
    let res: PullResult;
    try {
      [res] = await Promise.all([pullJackpot(pullKind), new Promise((r) => setTimeout(r, reduceMotion ? 0 : 430))]);
    } catch (error) {
      const code = pullErrorCode(error);
      console.error('Poster Jackpot pull:', error);
      if (code === 'collection_complete' && pullKind !== 'legend') onState(pullKind === 'special' ? { remainingSpecial: 0 } : { remaining: 0, remainingSpecial: 0 });
      if (code === 'no_tickets') onState({ tickets: 0 });
      if (code === 'no_special') onState(specialFields(false, 0));
      if (code === 'no_legend') onState({ legendTickets: 0 });
      if (code === 'no_lucky') onState({ luckySpins: 0 });
      toast.error(
        code === 'collection_complete'
          ? t(pullKind === 'special' ? 'jackpot.machine.specialComplete' : pullKind === 'legend' ? 'jackpot.machine.legendComplete' : 'jackpot.machine.complete')
          : code === 'no_tickets'
            ? t('jackpot.machine.noTickets')
            : code === 'no_special'
              ? t('jackpot.machine.noSpecial')
              : code === 'no_legend'
                ? t('jackpot.machine.noLegend')
              : code === 'no_lucky'
                ? t('jackpot.lucky.none')
                : t('jackpot.machine.error')
      );
      setLuckyRun(false);
      setPhase('idle');
      busyRef.current = false;
      return;
    }
    // O banco é quem decide se o bônus entrou (outro aparelho pode ter usado).
    setLuckyRun(res.lucky);
    // Giro com ficha especial: o banco já decidiu se veio kit; a pergunta
    // corre junto com a fita.
    const kitsAfter = pullKind === 'special' && kitOnSpin ? cobra.reload() : Promise.resolve(null);
    const prize: ReelCard = {
      key: reelKey(),
      item: { id: res.item.id, rarity: res.item.rarity, serial: res.item.serial, file_path: res.item.file_path, media_type: res.item.media_type, tmdb_id: res.item.tmdb_id },
      effect: res.effect,
    };
    setResult(res);
    // 11/12/2026: o pôster grande da revelação já baixa enquanto a fita gira
    void preloadPosterArt(res.item.file_path, 'w500', 8000);
    // As fichas saem do porta-fichas na hora; a barra só anda quando a fita
    // para (para não entregar o resultado antes).
    onState({
      tickets: res.tickets,
      ...specialFields(res.specialWeekly, res.specialTickets),
      ...(res.legendTickets != null ? { legendTickets: res.legendTickets } : {}),
      // 11/12/2026: um repetido não é versão nova (a coleção e o que falta não mudam).
      owned: state.owned + (res.duplicate ? 0 : 1),
      remaining: res.duplicate ? state.remaining : Math.max(0, state.remaining - 1),
      remainingSpecial: res.duplicate ? state.remainingSpecial : Math.max(0, state.remainingSpecial - (res.effect !== 'none' ? 1 : 0)),
    });
    onCollectionChanged();
    await (reelRef.current?.spinTo(prize, { reduceMotion }) ?? Promise.resolve());
    const kitsNow = await kitsAfter;
    setKitDrop(kitsNow?.unseen[kitsNow.unseen.length - 1] ?? null);
    setWinnerKey(prize.key);
    setPhase('landed');
    playReveal(res.item.rarity, res.effect !== 'none');
    // O giro com ficha anda a barra; desde 02/12/2026 o giro que usou o bônus do
    // Giro da Sorte não anda (pedido do Bruno: "o próprio giro da sorte está
    // contando para encher a barra do próximo, o que não deve ocorrer").
    onState({ luckyProgress: res.luckyProgress, luckySpins: res.luckySpins });
    // (a ficha lendária e o Giro da Sorte não andam a barra: nenhuma casa acende)
    setFreshCell(res.luckyEarned || pullKind === 'legend' || res.lucky ? null : res.luckyProgress - 1);
    try {
      if (res.item.rarity === 'legendary') navigator.vibrate?.([30, 40, 60]);
      else if (res.item.rarity === 'epic' || res.luckyEarned) navigator.vibrate?.(40);
    } catch {
      // sem vibração
    }
    if (pullKind === 'special' && !res.specialWeekly && res.specialTickets <= 0) setKind('normal');
    if (pullKind === 'legend' && (res.legendTickets ?? 0) <= 0) setKind(res.tickets > 0 || !(res.specialWeekly || res.specialTickets > 0) ? 'normal' : 'special');
    // 11/12/2026, 21h34 (Bruno: "alguns comuns [...] tiveram a animação antiga
    // bugada com o aparecimento tardio, e outras funcionaram perfeitamente"): a
    // revelação esperava o pôster grande (até 1,5 s a mais), e com a rede lenta
    // ela abria atrasada. Agora abre na hora de sempre, com o pôster pequeno da
    // fita (que já está guardado) por baixo do grande; o grande assume quando
    // chega. Só se nem o pequeno estiver guardado, espera por ele (até 1,5 s).
    await Promise.all([new Promise((r) => setTimeout(r, reduceMotion ? 200 : 950)), preloadPosterArt(res.item.file_path, 'w185', 1500)]);
    setPhase('revealed');
    busyRef.current = false;
  };

  const equip = async () => {
    if (!result) return;
    setEquipping(true);
    try {
      await equipPoster(result.item.id, result.effect);
      setEquipped(true);
      onCollectionChanged();
      toast.success(t('jackpot.collection.equippedToast', { title: titleOf(result.item, isPt) }));
    } catch (error) {
      console.error('Poster Jackpot equip:', error);
      toast.error(t('jackpot.collection.equipError'));
    } finally {
      setEquipping(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setJackpotMuted(next);
    setMuted(next);
  };

  // Sem contagem de "faltam N pôsteres" (pedido do Bruno, 31/10).
  const status = complete
    ? t('jackpot.machine.complete')
    : kind === 'special'
      ? state.remainingSpecial > 0
        ? `${t('jackpot.machine.specialHint')}${kitOnSpin ? ` ${t('jackpot.kits.chanceHint', { pct: kitPct })}` : ''}`
        : t('jackpot.machine.specialComplete')
      : kind === 'legend'
        ? catalog && legendLeft <= 0
          ? t('jackpot.machine.legendComplete')
          : t('jackpot.machine.legendHint')
        : '';

  // As chances no letreiro: as do giro com ficha ou, com o bônus, as do Giro da Sorte.
  const odds: { rarity: PosterRarity; odds: number }[] = legendMode
    ? [{ rarity: 'legendary', odds: 100 }]
    : luckyMode
      ? (['rare', 'epic', 'legendary'] as PosterRarity[]).map((rarity) => ({ rarity, odds: LUCKY_ODDS[rarity] || 0 }))
      : RARITY_ASC.map((rarity) => ({ rarity, odds: RARITY_META[rarity].odds }));
  const golden = luckyMode || legendMode;

  return (
    <div className="relative mx-auto max-w-xl">
      <button
        type="button"
        onClick={toggleMute}
        aria-pressed={muted}
        aria-label={muted ? t('jackpot.machine.soundOn') : t('jackpot.machine.soundOff')}
        className={`pj-sound ${FOCUS_RING}`}
      >
        {muted ? <VolumeX className="w-4 h-4" aria-hidden /> : <Volume2 className="w-4 h-4" aria-hidden />}
      </button>

      <div className="pj-stage-frame" style={{ borderRadius: '50% 50% 30px 30px / 70px 70px 30px 30px' }}>
        <div className={`pj-stage ${golden ? 'pj-lucky' : ''} px-3 sm:px-5 pt-[64px] sm:pt-[66px] pb-8`} style={{ borderRadius: '50% 50% 27px 27px / 67px 67px 27px 27px' }}>
          <span className="pj-stars" aria-hidden />
          {golden && <span className="pj-lucky-wash" aria-hidden />}
          <Marquee fast={spinning} />

          <div className="relative text-center">
            <div className="flex items-center justify-center gap-2">
              <Twinkle className="w-3.5 h-3.5 sm:w-4 sm:h-4" color="#FF7AD9" />
              <h3 className="pj-display pj-gold-text text-[28px] sm:text-[38px] font-black leading-none">Poster Jackpot</h3>
              <Twinkle className="w-3.5 h-3.5 sm:w-4 sm:h-4" color="#8FE9FF" />
            </div>
            <p className="mt-1.5 text-[12.5px] sm:text-[13px]" style={{ color: '#CFC6EC' }}>
              {legendMode ? t('jackpot.machine.legendTagline') : luckyMode ? t('jackpot.lucky.tagline') : t('jackpot.machine.tagline')}
            </p>
            <ul className="mt-3 flex flex-wrap justify-center gap-x-2 sm:gap-x-3.5 gap-y-1">
              {odds.map(({ rarity, odds: chance }) => (
                <li key={rarity} className="inline-flex items-center gap-[3px] sm:gap-1.5 text-[10.5px] sm:text-[12px]" style={{ color: '#D9D2F2' }}>
                  <RarityGem rarity={rarity} className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  {t(`jackpot.rarity.${rarity}`)}
                  <span className="font-semibold tabular-nums" style={{ color: '#FFF4D6' }}>{chance}%</span>
                </li>
              ))}
              {/* Com a ficha especial, a chance do kit da Cobra (enquanto faltar algum). */}
              {kind === 'special' && kitOnSpin && (
                <li className="inline-flex items-center gap-[3px] sm:gap-1.5 text-[10.5px] sm:text-[12px]" style={{ color: '#CFE9DA' }}>
                  <img src="/oracles/cypher-v1.png" alt="" className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full" />
                  {t('jackpot.kits.oddsLabel')}
                  <span className="font-semibold tabular-nums" style={{ color: '#FFF4D6' }}>{kitPct}%</span>
                </li>
              )}
            </ul>
          </div>

          <div className="relative mt-4">
            {catalog === null ? (
              <div className="pj-reel-window grid place-items-center h-[150px] sm:h-[200px]">
                <Loader2 className="w-6 h-6 animate-spin text-amber-200" aria-hidden />
              </div>
            ) : (
              <JackpotReel ref={reelRef} filler={filler} spinning={spinning} onSkipRequest={() => reelRef.current?.skip()} winnerKey={winnerKey} parkId={reelParkId} />
            )}
            {complete && phase === 'idle' && (
              <div className="absolute inset-0 z-[5] grid place-items-center rounded-[18px] text-center px-6" style={{ background: 'rgba(10,14,44,0.82)' }}>
                <div>
                  <Trophy className="w-7 h-7 mx-auto text-amber-300" aria-hidden />
                  <p className="pj-display pj-gold-text mt-2 text-xl font-black">{t('jackpot.machine.completeShort')}</p>
                  <p className="mt-1 text-[13px]" style={{ color: '#CFC6EC' }}>{t('jackpot.machine.completeHint')}</p>
                </div>
              </div>
            )}
          </div>

          {/* A barra da sorte, presa na base da máquina */}
          <LuckyMeter
            progress={state.luckyProgress}
            spins={state.luckySpins}
            goal={state.luckyGoal}
            fresh={freshCell}
            active={luckyRun}
            hasChip={state.tickets > 0}
            disabled={phase !== 'idle' || complete || !catalog?.length}
            onUse={() => {
              // o Giro da Sorte só vale com a ficha comum
              if (kind !== 'normal') setKind('normal');
              void run('normal');
            }}
          />
        </div>
      </div>

      {/* O porta-fichas e o botão de girar */}
      <div className="mt-3.5 flex items-center gap-2.5 sm:gap-3.5">
        <ChipRack
          className="flex-1"
          normal={state.tickets}
          special={state.specialCount}
          specialAvailable={state.specialAvailable}
          legend={state.legendTickets}
          kind={kind}
          onKind={setKind}
          disabled={phase !== 'idle'}
        />
        <span className="pj-spin-collar">
          <motion.button
            type="button"
            onClick={spinning ? () => reelRef.current?.skip() : () => void run()}
            disabled={phase === 'landed' || (!spinning && (complete || !catalog?.length))}
            aria-label={spinning ? t('jackpot.machine.skipAria') : complete ? t('jackpot.machine.completeShort') : t('jackpot.machine.spin')}
            whileTap={reduceMotion ? undefined : { scale: 0.95 }}
            className={`pj-spin pj-spin-round ${canSpin && phase === 'idle' && !complete ? 'pj-ready' : ''} grid place-items-center pj-display text-[17px] font-black tracking-wide ${FOCUS_RING}`}
          >
            {complete && !spinning ? <Trophy className="relative w-7 h-7" aria-hidden /> : <span className="relative">{spinning ? t('jackpot.machine.skip') : t('jackpot.machine.spinShort')}</span>}
          </motion.button>
        </span>
      </div>

      {status && (
        <p className="mt-3 text-center text-[12.5px] leading-relaxed" style={{ color: MIST }} aria-live="polite">
          {status}
        </p>
      )}
      <div className="mt-2 flex justify-center">
        <button
          type="button"
          onClick={onInvite}
          disabled={spinning}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition hover:bg-white/5 disabled:opacity-50 ${FOCUS_RING}`}
          style={{ color: '#FFD3F1' }}
        >
          <Gift className="w-4 h-4" aria-hidden />
          {t('invite.cta', { count: INVITE_REWARD })}
        </button>
      </div>

      <AnimatePresence>
        {phase === 'revealed' && result && (
          <JackpotReveal
            item={result.item}
            effect={result.effect}
            reduceMotion={reduceMotion}
            equipping={equipping}
            equipped={equipped}
            onEquip={equip}
            backLabel={t('jackpot.machine.back')}
            ribbon={
              result.lucky || result.kind === 'legend' ? (
                <motion.span
                  initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.4, delay: 0.1 }}
                  className="pj-lucky-ribbon mb-3 shrink-0"
                >
                  <Twinkle className="w-3 h-3" color="#7A4A00" />
                  {result.kind === 'legend' ? t('jackpot.chips.legendName') : t('jackpot.lucky.title')}
                  <Twinkle className="w-3 h-3" color="#7A4A00" />
                </motion.span>
              ) : null
            }
            note={
              result.duplicate ? (
                <p
                  data-duplicate-note
                  className="mt-3 mx-auto max-w-[300px] rounded-2xl px-3 py-2 text-[12.5px] font-semibold leading-snug"
                  style={{ background: 'rgba(99,102,241,0.16)', color: '#E0E7FF', boxShadow: 'inset 0 0 0 1px rgba(165,180,252,0.55)' }}
                >
                  {t('jackpot.machine.duplicate', { count: result.copies })}
                  {result.luckyEarned ? <span className="block mt-1" style={{ color: '#FFE8A3' }}>{t('jackpot.lucky.earned')}</span> : null}
                </p>
              ) : result.luckyEarned ? (
                <p
                  className="mt-3 mx-auto inline-flex items-center gap-2 rounded-full pl-2 pr-3 py-1.5 text-[12.5px] font-semibold leading-snug"
                  style={{ background: 'rgba(244,196,84,0.14)', color: '#FFE8A3', boxShadow: 'inset 0 0 0 1px rgba(244,196,84,0.55)' }}
                >
                  <RarityGem rarity="legendary" glint className="w-4 h-4" />
                  {t('jackpot.lucky.earned')}
                </p>
              ) : null
            }
            onClose={() => {
              setPhase('idle');
              setLuckyRun(false);
              setFreshCell(null);
              if (kind !== 'legend' && state.tickets <= 0 && state.specialAvailable && state.remainingSpecial > 0) setKind('special');
              // veio kit junto: a revelação dele entra agora
              if (kitDrop) setShowKit(true);
            }}
          />
        )}
        {showKit && phase === 'idle' && kitOf(kitDrop) && (
          <KitReveal
            kit={kitOf(kitDrop) as CobraKit}
            avatarUrl={cobra.look?.avatarUrl ?? null}
            username={cobra.look?.username ?? ''}
            reduceMotion={reduceMotion}
            equipping={kitEquipping}
            equipped={kitEquipped}
            onEquip={equipKit}
            onClose={closeKit}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// 11/12/2026 (Bruno: "Ao abrir um pôster dentro do modal coleção, terá um
// botão para favoritar pôster, todos os favoritos rotacionam e aparecem no
// estúdio do indivíduo"): favorita ou desfavorita um pôster da Coleção. Até 24
// ('full' depois disso). O estúdio que estiver na tela recarrega a cena com o
// mesmo aviso que a Pipoqueira usa para isso ('cineoracle:popcorn'; StudioDoor
// e PersonaWorldSheet), sem pôr nada novo na abertura do site. Mora aqui (e
// não em lib/posterJackpot, que entra na abertura) pelo mesmo motivo.
async function setPosterFavorite(itemId: number, effect: PosterEffect, on: boolean): Promise<'ok' | 'full'> {
  const { data, error } = await supabase.rpc('set_poster_favorite', { p_item_id: itemId, p_effect: effect, p_on: on });
  if (error) throw error;
  const raw = (data ?? {}) as { ok?: boolean; error?: string };
  if (raw.ok !== true) {
    if (raw.error === 'full') return 'full';
    throw new Error(String(raw.error ?? 'favorite_failed'));
  }
  notifyPostersChanged();
  window.dispatchEvent(new Event('cineoracle:popcorn'));
  return 'ok';
}

// 11/12/2026: os textos do favorito (aqui, e não em locales, porque a abertura
// do site está no limite de tamanho e esta gaveta só baixa quando abre)
const FAV = {
  pt: {
    off: 'Favoritar',
    on: 'Favorito',
    added: 'Favoritado: ele entra no pôster grande do seu estúdio.',
    removed: 'Saiu dos favoritos.',
    full: 'Você já tem 24 favoritos. Tire um para pôr outro.',
    failed: 'Não deu para favoritar agora.',
    hint: 'Os favoritos se revezam no pôster grande do seu estúdio.',
  },
  en: {
    off: 'Favorite',
    on: 'Favorited',
    added: 'Favorited: it joins the big poster in your studio.',
    removed: 'Removed from favorites.',
    full: 'You already have 24 favorites. Remove one to add another.',
    failed: 'Couldn’t favorite it right now.',
    hint: 'Your favorites take turns on the big poster in your studio.',
  },
};

// a ordem das raridades na contagem da Coleção (a mais rara primeiro)
const RARITY_ORDER: PosterRarity[] = ['legendary', 'epic', 'rare', 'common'];

// ---------------------------------------------------------------------------
// A coleção: só os pôsteres (desde 06/12/2026 com quantos são, no alto)
// ---------------------------------------------------------------------------

const Collection: React.FC<{ list: OwnedPoster[] | null; onChanged: () => void; onLayer?: (open: boolean) => void }> = ({ list, onChanged, onLayer }) => {
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  // 06/12/2026: os kits da Cobra saíram daqui (pedido do Bruno: "Remova os kits
  // da cobra de coleção, e os adicione na página do contrato da cobra"); moram
  // no cofre da Cobra, na aba Contrato (CobraVault).
  const [open, setOpen] = useState<OwnedPoster | null>(null);
  const [busy, setBusy] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  // O detalhe do pôster (o menu expandido, com o menu do título dentro) é a
  // PosterInfoSheet desde 15/11/2026: a mesma das trocas. Com ele aberto, o
  // Esc fecha só ele (e não a roleta inteira).

  const toggleEquip = async (poster: OwnedPoster) => {
    setBusy(true);
    try {
      if (poster.equipped) await unequipPoster(poster.media_type, poster.tmdb_id);
      else await equipPoster(poster.id, poster.effect);
      const fresh = await loadMyPosters();
      onChanged();
      setOpen(fresh.find((p) => p.id === poster.id && p.effect === poster.effect) || null);
      toast.success(poster.equipped ? t('jackpot.collection.unequippedToast') : t('jackpot.collection.equippedToast', { title: titleOf(poster, isPt) }));
    } catch (error) {
      console.error('Poster Jackpot equip:', error);
      toast.error(t('jackpot.collection.equipError'));
    } finally {
      setBusy(false);
    }
  };

  // 11/12/2026: o favorito vai para o pôster grande da parede do estúdio (FAV, abaixo)
  const fav = isPt ? FAV.pt : FAV.en;
  const toggleFavorite = async (poster: OwnedPoster) => {
    setFavBusy(true);
    try {
      const result = await setPosterFavorite(poster.id, poster.effect, !poster.favorite);
      if (result === 'full') {
        toast(fav.full);
        return;
      }
      const fresh = await loadMyPosters();
      onChanged();
      setOpen(fresh.find((p) => p.id === poster.id && p.effect === poster.effect) || null);
      toast.success(poster.favorite ? fav.removed : fav.added);
    } catch (error) {
      console.error('Poster favorite:', error);
      toast.error(fav.failed);
    } finally {
      setFavBusy(false);
    }
  };

  if (!list) {
    return (
      <div className="flex justify-center py-14">
        <Loader2 className="w-6 h-6 animate-spin text-amber-200" aria-hidden />
      </div>
    );
  }

  // Quantos pôsteres a pessoa tem (06/12/2026, pedido do Bruno: "mostre o
  // número de quantos pôsteres o usuário possui"), e quantos de cada raridade.
  const byRarity = RARITY_ORDER.map((rarity) => ({ rarity, count: list.filter((p) => p.rarity === rarity).length })).filter((r) => r.count > 0);

  return (
    <div>
      {list.length > 0 && (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-2" data-collection-count={list.length}>
          <div className="min-w-0">
            <h3 className="pj-display pj-gold-text text-[19px] sm:text-[21px] font-black leading-none">{t('jackpot.collection.title')}</h3>
            <p className="mt-1.5 text-[14px] font-semibold tabular-nums" style={{ color: PAPER }}>
              {t('jackpot.collection.count', { count: list.length })}
            </p>
          </div>
          <ul className="flex flex-wrap items-center gap-1.5" aria-label={t('jackpot.collection.byRarityAria')}>
            {byRarity.map(({ rarity, count }) => (
              <li
                key={rarity}
                className="inline-flex items-center gap-1 h-7 pl-1.5 pr-2 text-[12.5px] font-semibold tabular-nums"
                style={{ color: PAPER, background: 'rgba(255,255,255,0.05)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}
                aria-label={`${count} ${t(`jackpot.rarity.${rarity}`)}`}
                title={t(`jackpot.rarity.${rarity}`)}
              >
                <RarityGem rarity={rarity} className="w-3.5 h-3.5" />
                {count}
              </li>
            ))}
          </ul>
        </div>
      )}
      {list.length === 0 ? (
        <div className="py-12 text-center">
          <Trophy className="w-8 h-8 mx-auto" style={{ color: MIST }} aria-hidden />
          <p className="mt-3 font-medium" style={{ color: PAPER }}>{t('jackpot.collection.empty')}</p>
          <p className="mt-1 text-sm" style={{ color: MIST }}>{t('jackpot.collection.emptyHint')}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {/* 19/11/2026 (Reborn, onda 2b, render.md A5): poster-cv deixa o
              navegador pular os pôsteres fora da tela (estilo, layout, pintura
              e as três camadas animadas dos holográficos); ver index.css. */}
          {list.map((poster) => (
            <li key={`${poster.id}:${poster.effect}`} className="poster-cv poster-cv-art">
              <button
                type="button"
                onClick={() => setOpen(poster)}
                aria-label={(poster.copies ?? 1) > 1 ? `${titleOf(poster, isPt)}, ${t('jackpot.collection.copies', { count: poster.copies })}` : titleOf(poster, isPt)}
                className={`group relative block w-full rounded-xl ${FOCUS_RING}`}
              >
                <PosterArt
                  filePath={poster.file_path}
                  effect={poster.effect}
                  alt=""
                  size="w342"
                  className="aspect-[2/3] rounded-xl shadow-[0_14px_30px_-16px_rgba(0,0,0,0.9)] transition-transform duration-200 group-hover:-translate-y-1"
                  mark={{ rarity: poster.rarity, serial: poster.serial, size: 'xs' }}
                />
                {poster.equipped && (
                  <span className="absolute top-1.5 right-1.5 grid place-items-center w-6 h-6 rounded-full bg-emerald-500 text-white shadow-lg" title={t('jackpot.collection.equipped')}>
                    <Check className="w-3.5 h-3.5" aria-hidden />
                  </span>
                )}
                {/* 11/12/2026: os repetidos (quantas cópias a pessoa tem; as
                    extras servem nos contratos da Cobra) */}
                {(poster.copies ?? 1) > 1 && (
                  <span data-copies-badge className="pj-copies-badge absolute bottom-1.5 right-1.5" title={t('jackpot.collection.copies', { count: poster.copies })}>
                    ×{poster.copies}
                  </span>
                )}
                {/* 11/12/2026: o coração dos favoritos (os do pôster grande do estúdio) */}
                {poster.favorite && (
                  <span data-favorite-badge className="absolute top-1.5 left-1.5 grid place-items-center w-6 h-6 rounded-full shadow-lg" style={{ background: '#E5484D', color: PAPER }} title={fav.on}>
                    <Heart className="w-3.5 h-3.5" fill="currentColor" aria-hidden />
                  </span>
                )}
                {/* Ganho no Pôster Poker (não entra em trocas): o selo saiu da
                    grade em 02/12/2026 (pedido do Bruno: "Remova a tag 'Poster
                    Poker' de cima dos posteres advindos do poker na coleção, ela
                    só deve aparecer ao clicar no poster"); fica no PosterInfoSheet. */}
              </button>
            </li>
          ))}
        </ul>
      )}

      <PosterInfoSheet poster={open} onClose={() => setOpen(null)} onLayer={onLayer}>
        {open && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => toggleEquip(open)}
                disabled={busy}
                className={`inline-flex items-center gap-1.5 h-11 px-5 rounded-xl text-sm font-semibold transition disabled:opacity-60 ${FOCUS_RING}`}
                style={open.equipped ? { color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.25)' } : { background: PAPER, color: '#221B36' }}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : open.equipped ? null : <Sparkles className="w-4 h-4" aria-hidden />}
                {open.equipped ? t('jackpot.collection.unequip') : t('jackpot.collection.equip')}
              </button>
              {/* 11/12/2026: favoritar (o pôster entra no rodízio do quadro grande do estúdio) */}
              <button
                type="button"
                onClick={() => toggleFavorite(open)}
                disabled={favBusy}
                aria-pressed={Boolean(open.favorite)}
                data-poster-favorite
                className={`inline-flex items-center gap-1.5 h-11 px-4 rounded-xl text-sm font-semibold transition disabled:opacity-60 ${FOCUS_RING}`}
                style={open.favorite ? { background: '#E5484D', color: PAPER } : { color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.25)' }}
              >
                {favBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Heart className="w-4 h-4" fill={open.favorite ? 'currentColor' : 'none'} aria-hidden />}
                {open.favorite ? fav.on : fav.off}
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed" style={{ color: MIST }}>
              {open.in_library ? t('jackpot.collection.equipHint') : t('jackpot.collection.notInLibrary')} {fav.hint}
            </p>
          </>
        )}
      </PosterInfoSheet>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Convidar um amigo: os dois ganham 3 fichas especiais
// ---------------------------------------------------------------------------

// 12/12/2026 (Bruno: "os convites dos robos estão no jackpot por motivo
// nenhum, os convites dos amigos do jackpot devem permancer dando 3 fichas para
// quem convida e para o convidado com limite de tres"): este é o convite do
// Jackpot, só de fichas. De 11 a 12/12/2026 ele chegou a dar o Robô Pipoqueiro;
// os convites dos robôs agora são outros, na Pipoqueira e no Aquário.
const InviteCard: React.FC = () => {
  const { t } = useTranslation();
  const [invite, setInvite] = useState<MyInvite | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    getMyInvite()
      .then((value) => alive && setInvite(value))
      .catch((error) => {
        console.error('Invite:', error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const share = async () => {
    if (!invite) return;
    const route = await shareInvite(invite.link);
    if (route === 'copied') toast.success(t('invite.copied'));
    if (route === 'failed') toast.error(t('invite.copyError'));
  };

  const copy = async () => {
    if (!invite) return;
    if (await copyInvite(invite.link)) {
      setCopied(true);
      toast.success(t('invite.copied'));
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error(t('invite.copyError'));
    }
  };

  return (
    <section
      aria-labelledby="pj-invite-title"
      className="relative overflow-hidden rounded-2xl p-4 sm:p-5"
      style={{
        background: 'radial-gradient(90% 120% at 100% 0%, rgba(255,122,217,0.22), transparent 60%), linear-gradient(135deg, #1c2a78, #0a0e2c 55%, #4b1f7a)',
        boxShadow: 'inset 0 0 0 1px rgba(244,196,84,0.5)',
      }}
    >
      <span className="pj-stars" aria-hidden />
      <div className="relative flex items-start gap-3.5">
        {/* 12/12/2026 (Bruno: "os convites dos amigos do jackpot devem permancer
            dando 3 fichas [...] com limite de tres"): o cartão voltou às fichas;
            os convites dos robôs moram na Pipoqueira e no Aquário */}
        <span className="relative w-12 h-12 shrink-0" aria-hidden>
          <ChipFace kind="special" className="absolute left-0 bottom-0 w-9 h-9 -rotate-12" />
          <ChipFace kind="special" className="absolute right-0 top-1 w-8 h-8 rotate-12" />
          <span className="absolute -top-1.5 -right-1.5 grid place-items-center min-w-[1.5rem] h-6 px-1 rounded-full text-[12px] font-bold" style={{ background: '#F4C454', color: '#2A1A00' }}>
            +{INVITE_REWARD}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="pj-invite-title" className="text-[16px] font-semibold leading-snug" style={{ color: PAPER }}>
            {t('invite.title')}
          </h3>
          <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: '#D9D2F2' }}>
            {t('invite.body', { count: INVITE_REWARD })}
          </p>
        </div>
      </div>

      {failed ? (
        <p className="relative mt-3 text-[13px]" style={{ color: MIST }}>{t('invite.loadError')}</p>
      ) : (
        <>
          <div className="relative mt-3.5 flex items-center gap-2 rounded-xl px-3 h-11 text-[13px]" style={{ background: 'rgba(10,14,44,0.7)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' }}>
            {invite ? (
              <span className="min-w-0 flex-1 truncate" style={{ color: '#FFE8A3' }}>{invite.link.replace(/^https:\/\//, '')}</span>
            ) : (
              <Loader2 className="w-4 h-4 animate-spin text-amber-200" aria-hidden />
            )}
          </div>
          <div className="relative mt-2.5 grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              onClick={share}
              disabled={!invite}
              className={`pj-spin inline-flex items-center justify-center gap-1.5 h-11 rounded-full text-sm font-bold disabled:opacity-60 ${FOCUS_RING}`}
            >
              <Share2 className="w-4 h-4" aria-hidden />
              <span className="relative">{t('invite.share')}</span>
            </button>
            <button
              type="button"
              onClick={copy}
              disabled={!invite}
              className={`inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full text-sm font-semibold transition hover:bg-white/10 disabled:opacity-60 ${FOCUS_RING}`}
              style={{ color: '#FFE8A3', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.7)' }}
            >
              {copied ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
              {copied ? t('invite.copiedShort') : t('invite.copy')}
            </button>
          </div>
          <p className="relative mt-2.5 text-[12.5px] leading-relaxed" style={{ color: MIST }}>
            {/* 18/11/2026: 3 convites por pessoa; a linha diz quantos sobram */}
            {invite ? (invite.left > 0 ? t('invite.left', { count: invite.left, limit: invite.limit }) : t('invite.used', { limit: invite.limit })) : t('invite.howItWorks')}
          </p>
        </>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------
// As missões
// ---------------------------------------------------------------------------

const Missions: React.FC<{
  state: JackpotState;
  onState: (patch: Partial<JackpotState>) => void;
  dailyReward?: DailyReward | null;
  // A mesa da Cobra (04/11/2026): só para a linha de regra do contrato, que
  // aparece com o contrato aberto e usa os números do servidor.
  contract?: ContractBoard | null;
}> = ({ state, onState, dailyReward = null, contract = null }) => {
  const { t } = useTranslation();
  const tc = useTrailCopy();
  const [claiming, setClaiming] = useState<string | null>(null);

  // 10/12/2026: a ficha do dia também se pega pela trilha da semana (quem abriu
  // a gaveta por outro caminho que não o balão da porta). A recompensa sobe
  // para o topo da aba, como a do balão.
  const [ownReward, setOwnReward] = useState<DailyReward | null>(null);
  const [claimingToday, setClaimingToday] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const reward = dailyReward ?? ownReward;
  const claimToday = async () => {
    if (claimingToday) return;
    setClaimingToday(true);
    primeJackpotAudio();
    try {
      const res = await claimDailyChip();
      onState({
        dailyChip: false,
        ...(res.tickets !== null ? { tickets: res.tickets } : {}),
        ...(res.specialTickets !== null ? specialFields(false, res.specialTickets) : {}),
        ...(res.legendTickets !== null ? { legendTickets: res.legendTickets } : {}),
        ...(res.trail ? { trail: res.trail } : {}),
      });
      if (res.ok && res.tickets !== null) {
        setOwnReward({ tickets: res.tickets, at: Date.now(), kind: res.kind, amount: res.amount, week: res.week ?? undefined });
        requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
      }
    } catch (error) {
      console.error('Poster Jackpot daily chip (trilha):', error);
      toast.error(tc.claimError);
    } finally {
      setClaimingToday(false);
    }
  };
  const trailBlock = state.trail ? (
    <WeekTrail trail={state.trail} canClaim={state.dailyChip} claiming={claimingToday} onClaim={claimToday} />
  ) : null;
  const rewardKind = reward?.kind ?? 'normal';
  const rewardAmount = reward?.amount ?? 1;

  const label = (mission: JackpotMission) => {
    if (mission.kind === 'rate_oracle') return t('jackpot.missions.rate_oracle', { oracle: ORACLE_BY_ID[mission.param as OracleId]?.name ?? mission.param });
    if (mission.kind === 'rate_mood') {
      const mood = mission.param ? MOOD_BY_KEY[mission.param] : undefined;
      return t('jackpot.missions.rate_mood', { mood: mood ? t(mood.labelKey) : mission.param });
    }
    // A missão do pôquer (03/11/2026) tem o texto no namespace pokerEntry.
    if (mission.kind === 'poker_play') return t('pokerEntry.missions.pokerPlay', { count: mission.target });
    return t(`jackpot.missions.${mission.kind}`, { count: mission.target });
  };

  const claim = async (mission: JackpotMission) => {
    setClaiming(mission.key);
    try {
      const res = await claimMission(mission.key);
      onState({ tickets: res.tickets, missions: state.missions.map((m) => (m.key === mission.key ? { ...m, claimed: true } : m)) });
      toast.success(t('jackpot.missions.claimed'));
    } catch (error) {
      console.error('Poster Jackpot claim:', error);
      toast.error(t('jackpot.missions.claimError'));
    } finally {
      setClaiming(null);
    }
  };

  const endsAt = state.weekEndsAt ? new Date(state.weekEndsAt) : null;
  const daysLeft = endsAt ? Math.max(0, Math.ceil((endsAt.getTime() - Date.now()) / 86400000)) : null;
  const resetsLine = (
    <p className="text-sm" style={{ color: MIST }}>
      {daysLeft !== null ? t('jackpot.missions.resets', { count: daysLeft }) : t('jackpot.missions.resetsMonday')}
    </p>
  );

  return (
    <div ref={topRef} className="space-y-5 scroll-mt-4">
      {/* Vindo do balão da ficha do dia (02/11/2026): primeiro a recompensa,
          logo embaixo as missões que dão mais fichas, e o convite depois
          delas. Sem a recompensa, o convite abre a aba, como antes.
          10/12/2026: a trilha da semana vem junto com a recompensa; no 7º dia
          a recompensa é o prêmio da semana. */}
      {reward ? (
        <DailyChipReward
          tickets={reward.tickets}
          playKey={reward.at}
          kind={rewardKind}
          amount={rewardAmount}
          title={rewardKind !== 'normal' ? tc.rewardTitle(rewardKind, rewardAmount) : undefined}
          body={rewardKind !== 'normal' ? tc.rewardBody(reward.week) : undefined}
          countLabel={
            rewardKind === 'special'
              ? tc.rewardCount('special', state.specialTickets)
              : rewardKind === 'legend'
                ? tc.rewardCount('legend', state.legendTickets)
                : undefined
          }
        >
          {trailBlock}
        </DailyChipReward>
      ) : (
        <InviteCard />
      )}
      {!reward && resetsLine}
      <ul className="space-y-2.5">
        {state.missions.map((mission) => {
          const done = mission.progress >= mission.target;
          const accent =
            mission.kind === 'rate_oracle'
              ? ORACLE_BY_ID[mission.param as OracleId]?.color
              : mission.kind === 'rate_mood' && mission.param
                ? MOOD_BY_KEY[mission.param]?.color
                : mission.kind === 'poker_play'
                  ? '#4FC08D'
                  : '#F0ABFC';
          return (
            <li key={mission.key} className="rounded-2xl p-3.5 sm:p-4" style={{ background: VELVET, boxShadow: `inset 0 0 0 1px ${done && !mission.claimed ? 'rgba(253,230,138,0.5)' : 'rgba(255,255,255,0.08)'}` }}>
              <div className="flex items-start gap-3">
                <span className="mt-1 w-2.5 h-2.5 shrink-0 rounded-full" style={{ background: accent || '#F0ABFC' }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium leading-snug" style={{ color: PAPER }}>{label(mission)}</p>
                  <div className="mt-2 flex items-center gap-2.5">
                    <span className="h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
                      <span className="block h-full rounded-full" style={{ width: `${(mission.progress / mission.target) * 100}%`, background: accent || '#F0ABFC' }} />
                    </span>
                    <span className="text-sm tabular-nums" aria-label={t('jackpot.missions.progressAria', { progress: mission.progress, target: mission.target })} style={{ color: PAPER }}>
                      {mission.progress}/{mission.target}
                    </span>
                  </div>
                </div>
                {mission.claimed ? (
                  <span className="shrink-0 inline-flex items-center gap-1 h-9 px-2.5 rounded-lg text-[12px] font-semibold text-emerald-300">
                    <Check className="w-4 h-4" aria-hidden />
                    {t('jackpot.missions.done')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => claim(mission)}
                    disabled={!done || claiming === mission.key}
                    className={`shrink-0 inline-flex items-center gap-1 h-9 px-3 rounded-lg text-[12px] font-semibold transition disabled:opacity-40 ${FOCUS_RING}`}
                    style={done ? { background: '#FDE68A', color: '#221B36' } : { color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)' }}
                  >
                    {claiming === mission.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <ChipFace className="w-4 h-4" />}
                    {t('jackpot.missions.claim')}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {reward && (
        <>
          {resetsLine}
          <InviteCard />
        </>
      )}

      {/* 10/12/2026: aqui ficava o quadro da ficha semanal do Premium. O
          Premium não mexe mais no Jackpot (o jogo não envolve dinheiro); no
          lugar, a trilha da semana (quando a recompensa do dia não está no
          topo, onde a trilha já aparece). */}
      {!reward && trailBlock}

      <div className="text-[13px] leading-relaxed space-y-1.5" style={{ color: MIST }}>
        <p className="flex items-start gap-2">
          <Twinkle className="w-4 h-4 shrink-0 mt-0.5" color="#FFE8A3" />
          {t('jackpot.missions.noRepeatsRule')}
        </p>
        <p className="flex items-start gap-2">
          <ChipFace kind="special" className="w-4 h-4 shrink-0 mt-0.5" />
          {tc.rule}
        </p>
        <p className="flex items-start gap-2">
          <RarityGem rarity="legendary" className="w-4 h-4 shrink-0 mt-0.5" />
          {t('jackpot.missions.luckyRule', { count: state.luckyGoal })}
        </p>
        <p className="flex items-start gap-2">
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-cyan-200" aria-hidden />
          {t('jackpot.missions.effectsRule', {
            holo: EFFECT_META.holo.odds,
            negative: EFFECT_META.negative.odds,
            ultra: EFFECT_META.ultra_red.odds,
          })}
        </p>
        {contract?.open && (
          <p className="flex items-start gap-2">
            <RarityGem rarity="epic" className="w-4 h-4 shrink-0 mt-0.5" />
            {t('jackpot.contract.rule', { count: contract.size, step: contract.effectStep, cap: contract.effectCap })}
          </p>
        )}
        {contract?.open && contract.legend.open && (
          <p className="flex items-start gap-2">
            <ChipFace kind="legend" className="w-4 h-4 shrink-0 mt-0.5" />
            {t('jackpot.contract.legend.rule', { count: contract.legend.size })}
          </p>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// A gaveta
// ---------------------------------------------------------------------------

const PosterJackpotSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  state: JackpotState | null;
  onState: (patch: Partial<JackpotState>) => void;
  onReload: () => void;
  initialTab?: Tab;
  // A ficha do dia acabou de ser pega (balão da porta): a aba Missões abre
  // com a recompensa no topo.
  dailyReward?: DailyReward | null;
}> = ({ open, onClose, state, onState, onReload, initialTab = 'machine', dailyReward = null }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [owned, setOwned] = useState<OwnedPoster[] | null>(null);
  const [trades, setTrades] = useState<PosterTrade[] | null>(null);
  // A mesa da Cobra (04/11/2026): carregada com a gaveta, como a coleção e as
  // trocas, porque a aba Missões também lê (a linha de regra do contrato só
  // aparece com o contrato aberto). null = carregando; 'failed' = deu erro.
  const [board, setBoard] = useState<ContractBoard | 'failed' | null>(null);
  // Uma camada por cima (detalhe de um pôster): o Esc fecha só ela.
  const [layerOpen, setLayerOpen] = useState(false);
  // 04/11/2026: a fita da roleta fica guardada entre as trocas de aba, mas
  // só durante uma abertura da gaveta: fechar troca o número, e a próxima
  // abertura começa com uma fita nova, como antes. (Quem fecha ainda guarda a
  // fita com o número velho: a Roleta só desmonta depois da animação de
  // saída, com as props de quando estava aberta.)
  const [reelSession, setReelSession] = useState(0);
  useEffect(() => {
    if (!open) setReelSession((n) => n + 1);
  }, [open]);

  // fresh (05/12/2026): ao abrir a gaveta a coleção vem do banco de novo, não
  // da memória da página. Achado do Bruno: o amigo aceitou a troca (Elvis pelo
  // Dia de Treinamento) e a coleção continuou mostrando o Elvis, porque a
  // memória só era renovada quando a mudança acontecia neste aparelho.
  const loadOwned = useCallback((fresh?: boolean) => {
    (fresh ? refreshMyPosters() : loadMyPosters())
      .then(setOwned)
      .catch(() => setOwned([]));
  }, []);
  const loadTrades = useCallback(() => {
    getMyTrades()
      .then(setTrades)
      .catch((error) => {
        console.error('Poster trades:', error);
        setTrades([]);
      });
  }, []);
  // Recarregar não apaga a mesa que já está na tela (sem piscar o
  // carregando); só um erro sem mesa nenhuma vira 'failed'.
  const loadBoard = useCallback(() => {
    getContractBoard()
      .then(setBoard)
      .catch((error) => {
        console.error('Poster Jackpot contract board:', error);
        setBoard((prev) => (prev && prev !== 'failed' ? prev : 'failed'));
      });
  }, []);

  useEffect(() => {
    if (open) {
      loadJackpotFont();
      setTab(initialTab);
      onReload();
      loadOwned(true);
      loadTrades();
      loadBoard();
    }
  }, [open, initialTab, onReload, loadOwned, loadTrades, loadBoard]);

  // Com a gaveta aberta (05/12/2026): a coleção mudou (aqui ou pelo aviso ao
  // vivo da troca aceita pelo amigo) → relê a coleção; chegou proposta ou
  // resposta de troca → relê as trocas.
  useBus('posters:changed', () => {
    if (open) loadOwned();
  });
  useBus('whispers:new', (event) => {
    if (open && (event.type === 'poster_trade' || event.type === 'poster_trade_result')) loadTrades();
  });

  const claimable = useMemo(() => (state?.missions || []).filter((m) => !m.claimed && m.progress >= m.target).length, [state?.missions]);
  const incomingTrades = useMemo(() => (trades || []).filter((tr) => tr.status === 'pending' && tr.incoming).length, [trades]);

  const tabs: { key: Tab; label: string; badge?: number }[] = [
    { key: 'machine', label: t('jackpot.tabs.machine') },
    { key: 'collection', label: t('jackpot.tabs.collection') },
    { key: 'contract', label: t('jackpot.tabs.contract') },
    { key: 'trades', label: t('jackpot.tabs.trades'), badge: incomingTrades || undefined },
    { key: 'missions', label: t('jackpot.tabs.missions'), badge: claimable || undefined },
  ];

  return (
    <OracleSheet
      open={open}
      onClose={onClose}
      title={t('jackpot.title')}
      subtitle={state ? t('jackpot.subtitle', { count: state.tickets }) : undefined}
      size="lg"
      // 01/12/2026: a gaveta no traço de pixel do site (ver "O traço de pixel
      // no Poster Jackpot", em styles/posterJackpot.css).
      skin="pixel"
      contentKey={tab}
      escapeEnabled={!layerOpen}
      // 04/11/2026: no desktop, sem a barra de rolagem parada quando a aba
      // cabe (ver OracleSheet): a linha que aparece ao trocar de ficha não
      // faz a barra piscar por um quadro.
      steadyScrollbar
    >
      {!state ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-7 h-7 animate-spin text-amber-200" aria-hidden />
        </div>
      ) : (
        <>
          {/* 5 abas desde 04/11/2026 (entrou Contrato). Para caberem em 360 px
              sem quebrar nem cortar: cada aba fica com a largura do rótulo
              (flex-auto, em vez de 5 colunas iguais, que cortavam "Coleção" e
              "Contrato"), a letra desce meio ponto no celular e o contador
              (trocas recebidas, missões para resgatar) vira um selo pendurado
              no canto de cima da aba, acima do rótulo, sem ocupar a linha
              dele. 44 px de altura (e de largura mínima): o alvo de toque. */}
          {/* 01/12/2026: as abas viraram botões de pixel (px-btn), a aba
              escolhida acesa em papel; o contador é um selo quadrado no canto. */}
          <div className="pj-sheet">
          <div className="pj-tabs mb-5" role="tablist">
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.key)}
                  className="px-btn px-btn--quiet pj-tab"
                >
                  {item.label}
                  {item.badge ? (
                    <span className="pj-tab-badge">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <SheetFade id={tab}>
            {tab === 'machine' && (
              <Machine state={state} owned={owned} onState={onState} onCollectionChanged={loadOwned} onInvite={() => setTab('missions')} reelParkId={reelSession} />
            )}
            {tab === 'collection' && <Collection list={owned} onChanged={loadOwned} onLayer={setLayerOpen} />}
            {tab === 'contract' && (
              <ContractPanel
                board={board === 'failed' ? null : board}
                failed={board === 'failed'}
                onReloadBoard={loadBoard}
                // Depois de um contrato (ou de equipar o pôster novo), tudo o
                // que depende da coleção acompanha, como depois de uma troca:
                // a coleção, as trocas (as propostas com os 6 caem), o estado
                // da gaveta (pôsteres na coleção, quantos ainda podem sair) e
                // a própria mesa.
                onCollectionChanged={() => {
                  loadOwned();
                  loadTrades();
                  loadBoard();
                  onReload();
                }}
                onLayer={setLayerOpen}
                onLegendTickets={(count) => onState({ legendTickets: count })}
                onSpinLegend={() => setTab('machine')}
              />
            )}
            {tab === 'trades' && (
              <PosterTradesPanel
                trades={trades}
                onLayer={setLayerOpen}
                onChanged={() => {
                  loadTrades();
                  loadOwned();
                  onReload();
                }}
              />
            )}
            {tab === 'missions' && <Missions state={state} onState={onState} dailyReward={dailyReward} contract={board && board !== 'failed' ? board : null} />}
          </SheetFade>
          </div>
        </>
      )}
    </OracleSheet>
  );
};

export default PosterJackpotSheet;

// Usado pela porta do Hub e pelo menu da biblioteca: recarrega tudo.
export const refreshPosters = notifyPostersChanged;
