import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Chip, Kernel } from './popcorn/art';
import { Grid, sprite } from './popcorn/pixel';
import { fetchMyChests, onChestsChanged, openChests, type ChestItem, type GameChest } from '../lib/gameChests';
import { gameItemName, gameRewardParts, joinParts } from '../lib/tags';
import { FOCUS_RING, PAPER, MIST, NIGHT, withAlpha } from '../lib/oracleTheme';
import '../styles/gameChest.css';

// O baú das tags de Jogos (12/12/2026), no estilo de pixel do Habbo, como os
// peixes. Pedido do Bruno (12/12, 00h03): "dar uma bauzinho habbo pra eles
// abrirem referentes as tags ja ganhas". Mora em dois lugares: a aba Jogos do
// Tag Pins e o sussurro do baú (e o "Tag desbloqueada" das tags de Jogos).
// Ao tocar, o baú balança, a tampa abre e os prêmios saem um a um, cada um com
// a tag de onde veio; "Guardar tudo" fecha. Sem som (regra do Bruno: nenhum
// jogo depende de som). Com "reduzir movimento", tudo aparece de uma vez.

const WOOD = '#8B5A2B';
const WOOD_DARK = '#5E3A1A';
const WOOD_LIGHT = '#B07A42';
const RED = '#D11A2A';
const RED_DARK = '#8E1020';
const GOLD = '#F4C454';
const GOLD_DARK = '#B8862B';

function chestGrid(open: boolean): Grid {
  const g = new Grid(22, 20);
  if (open) {
    // a tampa deitada para trás, mostrando o forro
    g.rect(3, 1, 16, 3, WOOD);
    g.rect(4, 1, 14, 1, WOOD_LIGHT);
    g.rect(4, 3, 14, 1, '#3A2410');
    g.rect(5, 1, 2, 3, RED);
    g.rect(15, 1, 2, 3, RED);
    // o brilho que sobe de dentro e a boca do baú
    g.dots('#FFE8A3', 7, 6, 11, 5, 14, 6);
    g.rect(2, 7, 18, 2, '#2A1A0C');
    g.dots('#FFE8A3', 6, 7, 10, 8, 14, 7, 17, 8);
    g.dots(GOLD, 8, 8, 12, 7, 15, 8);
  } else {
    // a tampa fechada
    g.rect(2, 3, 18, 6, WOOD);
    g.rect(3, 3, 16, 1, WOOD_LIGHT);
    g.rect(2, 8, 18, 1, WOOD_DARK);
    g.rect(4, 3, 2, 6, RED);
    g.rect(16, 3, 2, 6, RED);
    g.dots(RED_DARK, 4, 8, 5, 8, 16, 8, 17, 8);
  }
  // o corpo
  g.rect(2, 9, 18, 9, WOOD);
  g.rect(2, 13, 18, 1, WOOD_DARK);
  g.rect(2, 17, 18, 1, WOOD_DARK);
  g.rect(4, 9, 2, 9, RED);
  g.rect(16, 9, 2, 9, RED);
  g.dots(RED_DARK, 4, 17, 5, 17, 16, 17, 17, 17);
  // a fechadura de ouro
  g.rect(9, open ? 9 : 7, 4, 4, GOLD);
  g.rect(9, open ? 12 : 10, 4, 1, GOLD_DARK);
  g.rect(10, open ? 10 : 8, 2, 2, '#2A1A0C');
  g.outline();
  return g;
}

const ChestArt: React.FC<{ open: boolean; scale?: number; className?: string }> = ({ open, scale = 4, className = '' }) => {
  const art = useMemo(() => sprite(open ? 'game-chest:open' : 'game-chest:closed', () => chestGrid(open)), [open]);
  if (!art) return null;
  return <img src={art.url} alt="" aria-hidden draggable={false} className={`gchest-art ${className}`} style={{ width: art.w * scale, height: art.h * scale }} />;
};

// O ícone pequeno do baú (o sussurro).
export const ChestIcon: React.FC = () => <ChestArt open={false} scale={1.6} />;

const COPY = {
  pt: {
    header: 'As tags de Jogos agora dão itens',
    retro: (tags: string) => `Novidade: as tags de Jogos agora dão itens! Você já ganhou ${tags}, então tem um baú esperando por você. Toque para abrir.`,
    unlock: (tags: string) => `Você ganhou ${tags}, e o prêmio está neste baú. Toque para abrir.`,
    many: (n: number) => `${n} baús esperando por você`,
    open: 'Abrir o baú',
    opening: 'Abrindo o baú',
    keep: 'Guardar tudo',
    from: 'da tag',
    soon: 'Chega assim que ficar pronto na loja.',
    done: 'Tudo guardado. As fichas estão no Poster Jackpot, e as pipocas, na Pipoqueira.',
    already: 'Este baú já foi aberto. Os prêmios estão com você.',
    error: 'Não deu para abrir o baú agora. Tente de novo daqui a pouco.',
  },
  en: {
    header: 'Game tags now give items',
    retro: (tags: string) => `New: Game tags now give items! You already earned ${tags}, so there is a chest waiting for you. Tap to open.`,
    unlock: (tags: string) => `You earned ${tags}, and the reward is in this chest. Tap to open.`,
    many: (n: number) => `${n} chests waiting for you`,
    open: 'Open the chest',
    opening: 'Opening the chest',
    keep: 'Keep everything',
    from: 'from the tag',
    soon: 'Arrives as soon as it is ready in the shop.',
    done: 'All kept. The chips are in the Poster Jackpot, and the popcorn is in the Popcorn Machine.',
    already: 'This chest was already opened. The rewards are yours.',
    error: 'The chest could not be opened right now. Try again in a moment.',
  },
};

export const gameChestTitle = (lang: string | undefined) => (lang?.startsWith('pt') ? COPY.pt : COPY.en).header;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const RewardIcons: React.FC<{ item: ChestItem }> = ({ item }) => (
  <span className="flex items-center gap-1.5" style={{ imageRendering: 'pixelated' }} aria-hidden>
    {item.legend > 0 && <Chip kind="legend" scale={2} />}
    {item.special > 0 && <Chip kind="special" scale={2} />}
    {item.tickets > 0 && <Chip kind="common" scale={2} />}
    {item.popcorn > 0 && <Kernel scale={2} />}
    {item.items.length > 0 && <span className="text-lg leading-none">🎁</span>}
  </span>
);

type Phase = 'closed' | 'shaking' | 'revealing' | 'done';

interface Props {
  // 'whisper': o cartão do sussurro (com o texto do aviso); 'tags': a faixa do Tag Pins
  variant: 'whisper' | 'tags';
  // no sussurro do "Tag desbloqueada": só aparece se houver baú fechado
  hideWhenEmpty?: boolean;
}

const GameChestPanel: React.FC<Props> = ({ variant, hideWhenEmpty = false }) => {
  const { i18n } = useTranslation();
  const pt = i18n.language?.startsWith('pt') ?? false;
  const copy = pt ? COPY.pt : COPY.en;
  const [chests, setChests] = useState<GameChest[] | null>(null);
  const [phase, setPhase] = useState<Phase>('closed');
  const [got, setGot] = useState<ChestItem[]>([]);
  const [shown, setShown] = useState(0);
  const phaseRef = useRef<Phase>('closed');
  phaseRef.current = phase;

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchMyChests()
        .then((list) => {
          // durante a abertura, a lista nova (vazia) não apaga o que está saindo
          if (alive && (phaseRef.current === 'closed' || phaseRef.current === 'done')) setChests(list);
        })
        .catch(() => alive && setChests([]));
    load();
    const off = onChestsChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, []);

  // os prêmios saem um a um
  useEffect(() => {
    if (phase !== 'revealing') return undefined;
    if (shown >= got.length) return undefined;
    const timer = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 250 : 550);
    return () => window.clearTimeout(timer);
  }, [phase, shown, got.length]);

  const items = useMemo(() => (chests ?? []).flatMap((c) => c.items), [chests]);
  const tagNames = joinParts(
    items.map((item) => item.name),
    pt,
  );

  const handleOpen = async () => {
    if (!chests?.length || phase !== 'closed') return;
    const still = reducedMotion();
    setPhase('shaking');
    try {
      const [out] = await Promise.all([openChests(chests.map((c) => c.id)), new Promise((r) => window.setTimeout(r, still ? 0 : 700))]);
      setGot(out);
      setShown(still ? out.length : 0);
      setPhase('revealing');
    } catch {
      setPhase('closed');
      toast.error(copy.error);
    }
  };

  const handleKeep = () => {
    setPhase('done');
    setChests([]);
  };

  if (chests === null) {
    return hideWhenEmpty ? null : (
      <div className="mt-3 flex justify-center py-6" aria-busy="true">
        <Loader2 className="w-5 h-5 animate-spin" style={{ color: MIST }} aria-hidden />
      </div>
    );
  }

  const empty = chests.length === 0 && phase === 'closed';
  if (empty && (hideWhenEmpty || variant === 'tags')) return null;
  if (phase === 'done' && variant === 'tags') {
    return (
      <p className="mb-4 text-sm" style={{ color: MIST }} role="status">
        {copy.done}
      </p>
    );
  }

  const intro =
    variant === 'whisper' && phase === 'closed' && items.length
      ? chests.some((c) => c.kind === 'retro')
        ? copy.retro(tagNames)
        : copy.unlock(tagNames)
      : variant === 'tags' && phase === 'closed'
        ? chests.length > 1
          ? copy.many(chests.length)
          : copy.unlock(tagNames)
        : null;

  return (
    <div
      className={`${variant === 'tags' ? 'mb-5' : 'mt-3'} rounded-2xl px-4 pt-5 pb-4 text-center`}
      style={{ background: `radial-gradient(circle at 50% 0%, ${withAlpha(RED, 0.28)}, ${NIGHT} 72%)`, boxShadow: `inset 0 0 0 1.5px ${withAlpha('#F28068', 0.45)}` }}
    >
      {empty || phase === 'done' ? (
        <p className="text-[13.5px] leading-relaxed" style={{ color: MIST }}>
          {phase === 'done' ? copy.done : copy.already}
        </p>
      ) : (
        <>
          <div className="flex justify-center">
            <ChestArt open={phase === 'revealing'} className={phase === 'shaking' ? 'gchest-shake' : phase === 'revealing' ? 'gchest-pop' : ''} />
          </div>
          {intro && (
            <p className="mt-3 mx-auto max-w-sm text-[13.5px] leading-relaxed" style={{ color: '#FFE6DC' }}>
              {intro}
            </p>
          )}
          {phase === 'revealing' && (
            <ul className="mt-3 mx-auto max-w-sm space-y-2 text-left" aria-live="polite">
              {got.slice(0, shown).map((item) => {
                const parts = gameRewardParts({ tickets: item.tickets, special: item.special, legend: item.legend, popcorn: item.popcorn, items: item.items }, pt);
                return (
                  <li key={item.tag_id} className="gchest-item flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: withAlpha('#000000', 0.28) }}>
                    <RewardIcons item={item} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug" style={{ color: PAPER }}>
                        {joinParts(parts, pt)}
                      </span>
                      <span className="block text-xs leading-snug" style={{ color: MIST }}>
                        {copy.from} {item.emoji} {item.name}
                      </span>
                      {item.items.length > 0 && (
                        <span className="block text-xs leading-snug" style={{ color: MIST }}>
                          {item.items.map((it) => gameItemName(it, pt)).join(', ')}: {copy.soon}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {phase === 'revealing' ? (
            shown >= got.length && (
              <button
                type="button"
                onClick={handleKeep}
                className={`mt-4 inline-flex items-center justify-center h-11 px-6 rounded-full text-[15px] font-bold ${FOCUS_RING}`}
                style={{ background: '#FFE6DC', color: '#2A0E0A' }}
              >
                {copy.keep}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleOpen}
              disabled={phase === 'shaking'}
              className={`mt-4 inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full text-[15px] font-bold transition disabled:opacity-70 ${FOCUS_RING}`}
              style={{ background: '#FFE6DC', color: '#2A0E0A' }}
            >
              {phase === 'shaking' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              {phase === 'shaking' ? copy.opening : copy.open}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default GameChestPanel;
