import React, { useState, useEffect } from 'react';
import { Sparkles, Loader2, Tag, Palette, Users, BrainCircuit, Dices, Lock, Check, Clock, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useDirector } from '../contexts/DirectorContext';
import { syncMyTagsAndNotify } from '../lib/tagNotifications';
import { PROGRESSION_TAGS, THEME_TAGS, COMMUNITY_TAGS, ORACLE_TAGS, GAME_TAGS, gameRewardParts, joinParts } from '../lib/tags';
import GameChestPanel from './GameChestPanel';
import {
  fetchTagProgress,
  fetchMyTagProgress,
  fetchGameTagProgress,
  gameTagGoal,
  sortGameTags,
  unlockedPinsFrom,
  type UnlockedPin,
  type SpecialTagStatus,
  type TagCategoryId,
} from '../lib/tagProgress';
import type { GameId } from '../lib/tags';
import OracleSheet, { SheetFade } from './OracleSheet';
import '../styles/pixelUi.css';
import '../styles/pixelSheet.css';
import { sharedHome } from '../lib/poker/client/usePokerHome';
import { NIGHT, VELVET, PAPER, MIST, INK, FOCUS_RING, tagCategoryStyle, withAlpha } from '../lib/oracleTheme';

interface TagPinsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onSave?: () => void;
}

type ViewMode = 'pins' | TagCategoryId;

interface ActiveTag {
  category: string;
  name: string;
  emoji: string;
}

// Formato único de um cartão de tag — as 5 categorias tinham cada uma o
// seu próprio bloco de JSX quase idêntico; agora todas viram esta linha.
interface TagRow {
  key: string;
  emoji: string;
  name: string;
  description: string;
  detail?: string;
  progress: number | null; // null = sem contador (especiais)
  goal: number | null;
  isUnlocked: boolean;
  category: TagCategoryId;
  note?: { icon: 'clock' | 'sparkles'; text: string };
  // Jogos: de qual jogo é a tag (a aba agrupa por jogo)
  game?: GameId | null;
  // Jogos (12/12/2026): o que a tag dá ("Prêmio: 3 fichas comuns")
  reward?: string;
}

// Os jogos da aba Jogos, na ordem em que aparecem.
const GAME_SECTIONS: GameId[] = ['jackpot', 'poker', 'fishing'];

// Modal "Tags": as tags desbloqueadas (e qual está no perfil agora) e o
// progresso de cada categoria. O cálculo do progresso mora em
// lib/tagProgress.ts, o mesmo usado pelo card de tags e pelo Personalizar.
// 03/11/2026 (fase 3, pedido do Bruno): na aba Jogos entram também as tags do
// Pôster Poker ainda fora do ar, com progresso, para quem já joga (o pôquer
// liberado para a conta: get_poker_home().enabled — hoje, os testadores).

// O pôquer está liberado para a conta? Sem rede ou sem o pôquer: não.
const pokerEnabled = (): Promise<boolean> => sharedHome().then((h) => !!h?.enabled, () => false);
const TagPinsModal: React.FC<TagPinsModalProps> = ({ isOpen, onClose, userId, onSave }) => {
  const { session } = useAuth();
  // Conta Diretor (16/11/2026): no próprio perfil, toda tag aparece liberada e
  // pode ser vestida (só para ver como fica). Os avisos de tag nova continuam
  // vindo só das conquistas de verdade: syncUnlockedTagsAndNotify recebe a lista real.
  const { isDirector } = useDirector();
  const directorAll = isDirector && userId === session?.user?.id;
  const { t, i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('pins');
  // Nome da tag sendo gravada agora (null = nenhuma).
  const [savingName, setSavingName] = useState<string | null>(null);

  const [ratedMoviesCount, setRatedMoviesCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);
  const [basicTagProgress, setBasicTagProgress] = useState<Record<string, number>>({});
  const [themeTagProgress, setThemeTagProgress] = useState<Record<string, number>>({});
  const [oracleTagProgress, setOracleTagProgress] = useState<Record<string, number>>({});
  const [specialTags, setSpecialTags] = useState<SpecialTagStatus[]>([]);
  const [gameTags, setGameTags] = useState<SpecialTagStatus[]>([]);
  // Progresso das tags de Jogos pela métrica (só da própria pessoa).
  const [gameProgress, setGameProgress] = useState<Record<string, number>>({});
  const [activeTag, setActiveTag] = useState<ActiveTag | null>(null);
  const [pins, setPins] = useState<UnlockedPin[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setViewMode('pins');
    }
  }, [isOpen]);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const isSelf = userId === session?.user?.id;
      const [progress, { data: profileData }, games, poker] = await Promise.all([
        // 19/11/2026 (Reborn): as próprias tags vêm prontas do banco (uma ida);
        // as de outra pessoa continuam calculadas aqui
        isSelf ? fetchMyTagProgress(userId) : fetchTagProgress(userId),
        supabase.from('profiles').select('active_tag').eq('id', userId).single(),
        // o banco só devolve o progresso de quem está logado
        isSelf ? fetchGameTagProgress() : Promise.resolve({} as Record<string, number>),
        isSelf ? pokerEnabled() : Promise.resolve(false),
      ]);

      setRatedMoviesCount(progress.ratedCount);
      setFollowersCount(progress.followers);
      setBasicTagProgress(progress.basic);
      setThemeTagProgress(progress.theme);
      setOracleTagProgress(progress.oracle);
      setSpecialTags(progress.specialTags);
      setGameTags(poker && progress.pokerUpcomingTags.length ? sortGameTags([...progress.gameTags, ...progress.pokerUpcomingTags]) : progress.gameTags);
      setGameProgress(games);
      setActiveTag((profileData?.active_tag as ActiveTag | null) ?? null);

      const unlocked = unlockedPinsFrom(progress);
      setPins(unlocked);
      // Notifica tag nova só pro próprio usuário logado.
      if (isSelf) syncMyTagsAndNotify(userId, unlocked);
    } catch (error) {
      console.error('Error fetching tag pins data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && userId) {
      fetchAllData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, userId]);

    // Toca de novo na tag em uso = tira do perfil.
  const handleUseTag = async (tag: { name: string; emoji: string }, category: string) => {
    if (savingName) return;
    try {
      setSavingName(tag.name);
      const isCurrentlyActive = activeTag?.name === tag.name;
      const newTag = isCurrentlyActive ? null : { category, name: tag.name, emoji: tag.emoji };

      const { error } = await supabase.from('profiles').update({ active_tag: newTag }).eq('id', userId);

      if (error) throw error;

      setActiveTag(newTag);
      toast.success(isCurrentlyActive ? t('customize.tagRemoved') : t('customize.tagUpdated'));
      // Propaga a mudança pro Profile assim que ela acontece de verdade,
      // sem depender de um botão "salvar".
      onSave?.();
    } catch (error) {
      console.error('Error updating tag:', error);
      toast.error(t('customize.updateError'));
    } finally {
      setSavingName(null);
    }
  };

  const formatTimeRemaining = (endsAt: string) => {
    const diff = new Date(endsAt).getTime() - Date.now();
    if (diff <= 0) return t('tagPins.expired');
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 30) return t('tagPins.monthsLeft', { count: Math.floor(days / 30) });
    if (days > 0) return t('tagPins.daysLeft', { days, hours });
    return t('tagPins.hoursLeft', { hours });
  };

  // ---- Linhas de cada categoria, no formato único TagRow ----
  const rowsFor = (category: TagCategoryId): TagRow[] => {
    const rows = realRowsFor(category);
    return directorAll ? rows.map((row) => ({ ...row, isUnlocked: true })) : rows;
  };
  const realRowsFor = (category: TagCategoryId): TagRow[] => {
    switch (category) {
      case 'basic':
        return PROGRESSION_TAGS.map((tag) => {
          const progress = tag.condition ? basicTagProgress[tag.name] || 0 : ratedMoviesCount;
          return {
            key: tag.name,
            emoji: tag.emoji,
            name: tag.name,
            description: isPt ? tag.descriptionPt : tag.description,
            progress,
            goal: tag.minMovies,
            isUnlocked: progress >= tag.minMovies,
            category,
          };
        });
      case 'theme':
        return THEME_TAGS.map((tag) => {
          const progress = themeTagProgress[tag.id] || 0;
          return {
            key: tag.id,
            emoji: tag.emoji,
            name: tag.name,
            description: isPt ? tag.requirementPt : tag.requirement,
            progress,
            goal: tag.condition.count,
            isUnlocked: progress >= tag.condition.count,
            category,
          };
        });
      case 'community':
        return COMMUNITY_TAGS.map((tag) => ({
          key: tag.name,
          emoji: tag.emoji,
          name: tag.name,
          description: isPt ? tag.descriptionPt : tag.description,
          progress: followersCount,
          goal: tag.minFollowers,
          isUnlocked: followersCount >= tag.minFollowers,
          category,
        }));
      case 'oracle':
        return ORACLE_TAGS.map((tag) => {
          const progress = oracleTagProgress[tag.id] || 0;
          return {
            key: tag.id,
            emoji: tag.emoji,
            name: tag.name,
            description: isPt ? tag.requirementPt : tag.requirement,
            progress,
            goal: tag.condition.count,
            isUnlocked: progress >= tag.condition.count,
            category,
          };
        });
      case 'games':
        // Jogos: a regra na linha de cima e, depois de conquistada, a frase
        // da tag (escrita no passado: "Dez giros na roleta…"). Progresso pela
        // métrica do banco; conquistada = barra cheia (a tag é para sempre,
        // mesmo que a contagem de hoje tenha caído, ex.: pôster trocado).
        // 12/12/2026: cada linha mostra o prêmio da tag; a secreta ainda não
        // ganha fica como "???" (nome, regra e contador escondidos).
        return gameTags.map((tag) => {
          const { metric, goal, game } = gameTagGoal(tag);
          const local = GAME_TAGS.find((item) => item.id === tag.id);
          const hidden = !tag.is_unlocked && !directorAll && (tag.requirement_data?.secret === true || local?.secret === true);
          const count = metric ? gameProgress[metric] : undefined;
          const hasCounter = !hidden && goal !== null && (tag.is_unlocked || count !== undefined);
          const parts = local ? gameRewardParts(local.reward, isPt) : [];
          return {
            key: tag.id,
            emoji: hidden ? '❔' : tag.emoji,
            name: hidden ? '???' : tag.name,
            description: hidden ? t('customize.tags.secretGame') : (isPt && tag.requirement_description_pt) || tag.requirement_description,
            detail: tag.is_unlocked ? (isPt && tag.description_pt) || tag.description : undefined,
            progress: hasCounter ? (tag.is_unlocked ? Math.max(count ?? 0, goal as number) : count ?? 0) : null,
            goal: hasCounter ? goal : null,
            isUnlocked: tag.is_unlocked,
            category,
            game,
            reward: parts.length ? t('customize.tags.reward', { reward: joinParts(parts, isPt) }) : undefined,
          };
        });
      case 'special':
        return specialTags.map((tag) => ({
          key: tag.id,
          emoji: tag.emoji,
          name: tag.name,
          description: (isPt && tag.description_pt) || tag.description,
          detail: (isPt && tag.requirement_description_pt) || tag.requirement_description,
          progress: null,
          goal: null,
          isUnlocked: tag.is_unlocked,
          category,
          note:
            tag.ends_at && tag.is_currently_active
              ? { icon: 'clock' as const, text: formatTimeRemaining(tag.ends_at) }
              : tag.ends_at && tag.is_unlocked
                ? { icon: 'sparkles' as const, text: t('customize.tags.permanentlyEarned') }
                : undefined,
        }));
    }
  };

  const categories: { id: ViewMode; label: string; icon: typeof Tag }[] = [
    { id: 'pins', label: t('tagPins.myPins'), icon: Sparkles },
    { id: 'basic', label: t('customize.categories.basic'), icon: Tag },
    { id: 'theme', label: t('customize.categories.theme'), icon: Palette },
    { id: 'community', label: t('customize.categories.community'), icon: Users },
    { id: 'oracle', label: t('customize.categories.oracle'), icon: BrainCircuit },
    { id: 'games', label: t('customize.categories.games'), icon: Dices },
    { id: 'special', label: t('customize.categories.special'), icon: Sparkles },
  ];

  const pinsByCategory = (category: string) => pins.filter((p) => p.category === category).length;

  const tagToggleButton = (name: string, emoji: string, category: TagCategoryId, compact = false) => {
    const isActive = activeTag?.name === name;
    const isSaving = savingName === name;
    const style = tagCategoryStyle(category, name);
    return (
      <button
        onClick={() => handleUseTag({ name, emoji }, category)}
        disabled={!!savingName}
        aria-pressed={isActive}
        aria-label={isActive ? `${t('tagPins.removeFromProfile')}: ${name}` : `${t('customize.tags.use')}: ${name}`}
        // 30/11/2026 (traço de pixel, com o cabeçalho novo do perfil): canto vivo
        className={`shrink-0 gap-1.5 ${compact ? 'h-9 px-3' : 'h-10 px-4'} rounded-[3px] text-sm font-semibold transition disabled:cursor-wait ${FOCUS_RING} ${
          isActive ? style.pill : 'border-2 border-white/20 hover:border-white/45 hover:bg-white/5'
        }`}
        style={isActive ? undefined : { color: PAPER }}
      >
        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : isActive ? <Check className="w-4 h-4" aria-hidden /> : null}
        {isActive ? t('customize.tags.active') : t('customize.tags.use')}
      </button>
    );
  };

  const renderTagRow = (row: TagRow) => {
    const { accent } = tagCategoryStyle(row.category, row.game ?? row.name);
    const isActive = activeTag?.name === row.name;
    const pct = row.goal ? Math.min(100, ((row.progress || 0) / row.goal) * 100) : row.isUnlocked ? 100 : 0;
    return (
      <li
        key={row.key}
        className="rounded-2xl p-4 ring-1 ring-white/[0.07] flex flex-col gap-3"
        style={{
          background: VELVET,
          // Desbloqueada: contorno na cor da categoria (mais forte se em uso).
          boxShadow: row.isUnlocked ? `inset 0 0 0 1px ${withAlpha(accent, isActive ? 0.75 : 0.3)}` : undefined,
        }}
      >
        <div className="flex items-start gap-3">
          <span
            className={`grid place-items-center w-11 h-11 shrink-0 rounded-xl text-2xl leading-none ${row.isUnlocked ? '' : 'grayscale opacity-50'}`}
            style={{ background: NIGHT }}
            aria-hidden
          >
            {row.emoji}
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-semibold leading-snug" style={{ color: row.isUnlocked ? PAPER : MIST }}>
              {row.name}
            </p>
            <p className="mt-0.5 text-[13px] leading-snug" style={{ color: MIST }}>
              {row.description}
            </p>
            {row.detail && (
              <p className="mt-1 text-xs leading-snug" style={{ color: MIST, opacity: 0.8 }}>
                {row.detail}
              </p>
            )}
            {row.reward && (
              <p className="mt-1.5 text-xs font-medium leading-snug" style={{ color: tagCategoryStyle(row.category, row.game ?? row.name).label }}>
                {row.reward}
              </p>
            )}
            {row.note && (
              <p className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium ${row.note.icon === 'clock' ? 'text-amber-200' : ''}`} style={row.note.icon === 'clock' ? undefined : { color: MIST }}>
                {row.note.icon === 'clock' ? <Clock className="w-3.5 h-3.5" aria-hidden /> : <Sparkles className="w-3.5 h-3.5" aria-hidden />}
                {row.note.text}
              </p>
            )}
          </div>
          {row.isUnlocked ? (
            tagToggleButton(row.name, row.emoji, row.category, true)
          ) : (
            <span className="grid place-items-center w-9 h-9 shrink-0 rounded-[3px] bg-white/[0.06]" style={{ color: MIST }}>
              <Lock className="w-4 h-4" aria-hidden />
              <span className="sr-only">{t('customize.locked')}</span>
            </span>
          )}
        </div>
        {row.goal !== null && (
          <div className="flex items-center gap-3">
            <span
              className="flex-1 h-2 bg-white/10 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={row.goal}
              aria-valuenow={Math.min(row.progress || 0, row.goal)}
              aria-label={row.name}
            >
              <span className="block h-full transition-[width] duration-500" style={{ width: `${pct}%`, background: row.isUnlocked ? accent : 'rgba(189,180,214,0.55)' }} />
            </span>
            <span className="shrink-0 text-xs tabular-nums" style={{ color: row.isUnlocked ? PAPER : MIST }}>
              {Math.min(row.progress || 0, row.goal)}/{row.goal}
            </span>
          </div>
        )}
      </li>
    );
  };

  // O bloco "Ativa no momento" veste a cor da categoria da tag em uso
  // (verde básico, âmbar tema…); a especial é preta com contorno claro,
  // igual ao selo dela no perfil.
  const activeBlockStyle = (): React.CSSProperties => {
    if (!activeTag) return { background: VELVET, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' };
    if (activeTag.category === 'special') return { background: '#000', boxShadow: `inset 0 0 0 1px ${withAlpha(PAPER, 0.35)}` };
    const { accent } = tagCategoryStyle(activeTag.category, activeTag.name);
    return {
      background: `linear-gradient(135deg, ${withAlpha(accent, 0.24)}, ${withAlpha(accent, 0.08)}), ${VELVET}`,
      boxShadow: `inset 0 0 0 1px ${withAlpha(accent, 0.45)}`,
    };
  };

  const renderPinsView = () => (
    <div className="space-y-6">
      {/* A tag em uso no perfil agora */}
      <section className="rounded-2xl p-4 flex items-center gap-3" style={activeBlockStyle()}>
        {activeTag ? (
          <>
            <span
              className="grid place-items-center w-12 h-12 shrink-0 rounded-xl text-2xl leading-none"
              style={{ background: NIGHT, boxShadow: `inset 0 0 0 1px ${withAlpha(tagCategoryStyle(activeTag.category, activeTag.name).accent, 0.35)}` }}
              aria-hidden
            >
              {activeTag.emoji}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium" style={{ color: tagCategoryStyle(activeTag.category, activeTag.name).label }}>
                {t('customize.tags.currentlyActive')}
              </p>
              <p className="font-semibold truncate" style={{ color: PAPER }}>
                {activeTag.name}
              </p>
            </div>
            <button onClick={() => handleUseTag(activeTag, activeTag.category)} disabled={!!savingName} className="px-btn px-btn--sm shrink-0">
              {savingName === activeTag.name ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <X className="w-4 h-4" aria-hidden />}
              {t('customize.tags.remove')}
            </button>
          </>
        ) : (
          <p className="text-sm" style={{ color: MIST }}>
            {pins.length > 0 ? t('tagPins.noneActive') : t('tagPins.noneYetHint')}
          </p>
        )}
      </section>

      {pins.length === 0 ? (
        <div className="text-center py-10">
          <span className="mx-auto grid place-items-center w-14 h-14 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
            <Sparkles className="w-7 h-7 text-violet-300" aria-hidden />
          </span>
          <p className="mt-4 font-semibold" style={{ color: PAPER }}>
            {t('profile.noTagPins')}
          </p>
        </div>
      ) : (
        <section>
          <p className="text-sm" style={{ color: MIST }}>
            {t('tagPins.unlockedCount', { count: pins.length })} · {t('tagPins.tapToUse')}
          </p>
          {/* Só o símbolo de cada tag — o nome aparece no "Ativa no momento"
              (e no title/aria-label do botão). */}
          <ul className="mt-3 flex flex-wrap gap-2.5">
            {pins.map((pin, idx) => {
              const isActive = activeTag?.name === pin.name;
              const style = tagCategoryStyle(pin.category, pin.name);
              return (
                <li key={`${pin.category}-${pin.name}-${idx}`}>
                  <button
                    onClick={() => handleUseTag(pin, pin.category)}
                    disabled={!!savingName}
                    aria-pressed={isActive}
                    aria-label={pin.name}
                    title={pin.name}
                    className={`relative grid place-items-center w-12 h-12 rounded-[4px] transition disabled:cursor-wait ${FOCUS_RING} ${style.pill} ${
                      isActive ? '' : 'opacity-90 hover:opacity-100'
                    }`}
                    style={isActive ? { boxShadow: `0 0 0 2px ${NIGHT}, 0 0 0 4px ${style.accent}` } : undefined}
                  >
                    {savingName === pin.name ? (
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
                    ) : (
                      <span className="text-2xl leading-none" aria-hidden>
                        {pin.emoji}
                      </span>
                    )}
                    {isActive && savingName !== pin.name && (
                      <span
                        className="absolute -top-1 -right-1 grid place-items-center w-5 h-5 rounded-[2px]"
                        style={{ background: style.accent, color: NIGHT, boxShadow: `0 0 0 2px ${NIGHT}` }}
                        aria-hidden
                      >
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );

  const renderCategoryContent = (category: TagCategoryId) => {
    const rows = rowsFor(category);
    const intro =
      category === 'basic'
        ? t('customize.progress.moviesRated', { count: ratedMoviesCount })
        : category === 'community'
          ? t('customize.progress.followers', { count: followersCount })
          : category === 'special'
            ? t('customize.tags.limitedTime')
            : category === 'games'
              ? t('customize.tags.gamesIntro')
              : null;
    return (
      <div>
        {intro && (
          <p className="mb-3 text-sm" style={{ color: MIST }}>
            {intro}
          </p>
        )}
        {rows.length === 0 ? (
          <div className="text-center py-10">
            <Sparkles className="w-8 h-8 mx-auto text-violet-300/70" aria-hidden />
            <p className="mt-3 text-sm" style={{ color: MIST }}>
              {t('customize.tags.noSpecialTags')}
            </p>
          </div>
        ) : category === 'games' ? (
          // Uma seção por jogo, na ordem da lista (Jackpot primeiro).
          // 12/12/2026: o baú dos prêmios fechados fica no alto (só no próprio perfil).
          <div className="space-y-5">
            {userId === session?.user?.id && <GameChestPanel variant="tags" />}
            {GAME_SECTIONS.filter((game) => rows.some((row) => (row.game ?? 'jackpot') === game)).map((game) => (
              <section key={game} aria-labelledby={`tags-game-${game}`}>
                <h3 id={`tags-game-${game}`} className="mb-2.5 text-xs font-semibold uppercase tracking-wider" style={{ color: tagCategoryStyle('games', game).label }}>
                  {t(`customize.tags.game.${game}`)}
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">{rows.filter((row) => (row.game ?? 'jackpot') === game).map(renderTagRow)}</ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">{rows.map(renderTagRow)}</ul>
        )}
      </div>
    );
  };

  return (
    <OracleSheet
      open={isOpen}
      onClose={onClose}
      title={t('profile.tagPins')}
      subtitle={t('tagPins.subtitle')}
      leading={
        <span className="grid place-items-center w-11 h-11 shrink-0 rounded-xl bg-violet-500/15 ring-1 ring-violet-400/30">
          <Tag className="w-5 h-5 text-violet-300" aria-hidden />
        </span>
      }
      size="lg"
      skin="pixel"
      bodyClassName="px-5 sm:px-7 pb-6"
      contentKey={viewMode}
    >
      {/* Categorias — rolagem lateral, grudadas no topo */}
      {/* py-1.5 dentro da faixa que rola: o overflow corta tudo que passa da
          caixa, e o contorno (ring) e o foco dos botões ficam um pouco fora
          deles — sem essa folga as categorias apareciam cortadas em cima e
          embaixo. */}
      <div className="sticky top-0 z-10 -mx-5 sm:-mx-7 pt-2.5 pb-1.5 mb-4" style={{ background: NIGHT, boxShadow: '0 2px 0 rgba(243,234,211,0.12)' }}>
        <div role="tablist" aria-label={t('profile.tagPins')} className="flex gap-2 overflow-x-auto px-5 sm:px-7 py-1.5 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
          {categories.map(({ id, label, icon: Icon }) => {
            const active = viewMode === id;
            // texto e ícone da aba: a cor de texto da categoria (em Jogos, mais clara que o accent)
            const accent = id === 'pins' ? '#A78BFA' : tagCategoryStyle(id).label;
            const count = id === 'pins' ? pins.length : pinsByCategory(id);
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(id)}
                // 30/11/2026: botões de pixel; a categoria aberta acende em papel
                // (a pele e o aceso vêm de styles/pixelUi.css, pelo aria-selected)
                className="px-btn px-btn--sm shrink-0"
              >
                <Icon className="w-4 h-4" style={{ color: active ? INK : accent }} aria-hidden />
                {label}
                {!loading && count > 0 && (
                  <span
                    className="min-w-[1.25rem] h-5 px-1.5 rounded-[2px] text-[11px] font-bold tabular-nums grid place-items-center"
                    style={{ fontFamily: 'Inter, system-ui, sans-serif', background: active ? withAlpha(INK, 0.14) : withAlpha(accent, 0.2), color: active ? INK : accent }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="h-28 rounded-2xl ring-1 ring-white/[0.07] animate-pulse" style={{ background: VELVET }} />
          ))}
        </ul>
      ) : (
        <SheetFade id={viewMode}>
          <div role="tabpanel">{viewMode === 'pins' ? renderPinsView() : renderCategoryContent(viewMode)}</div>
        </SheetFade>
      )}
    </OracleSheet>
  );
};

export default TagPinsModal;
