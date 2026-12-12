import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/auth';
import type { PersonaWorld } from '../../lib/personaWorld';
import { fetchJackpotState } from '../../lib/posterJackpot';
import { TERROR_CLUB, roomPath } from '../../lib/secretRooms';
import { usePokerDoor } from '../poker/game/usePokerDoor';
import { BLEFE_ROUTES } from '../poker/jackpot/pokerMeta';
import type { Hotspot } from './PersonaScene';
import { hasChristmasTree, hasTerrorBox, type SpotKind, type StudioExtras } from './studio';
import { MOOD_ITEMS, type MoodItemId } from './moodItems';
import { pokeItem } from './pixel';
import MoodObjectCard from './MoodObjectCardLazy';
import { overlays } from '../../overlays';
import { useTreeGift } from '../../lib/treeGift';
import { TREE_TAG, clampFestLevel, festLevel } from './festLevel';
import { useSeasonalEvent } from '../../contexts/SeasonalEventContext';
import { useDirector } from '../../contexts/DirectorContext';

// a raspadinha do presente da árvore só baixa quando é aberta
const ScratchCardSheet = lazy(() => import('../seasonal/ScratchCardSheet'));
// o balão de pipocas em cima da pipoqueira só baixa para quem tem saquinho pronto
const PopBalloon = lazy(() => import('../popcorn/PopBalloon'));

// O que cada coisa do estúdio abre (14/11/2026).
//
// Pedido do Bruno: a máquina e a mesa "devem ser clicáveis para acessar os
// jogos"; "uma prateleira com um livro clicável"; o portal do Halloween vira
// um objeto "liberado pela tag". E, depois de ver no ar (20h32): "ao invés de
// qualquer lugar clicado abrir o 'sua persona', vamos deixar brilhando tudo
// que é possível ser clicado, como a máquina do jackpot, pôsteres, a tela e a
// borboleta para acessarem o 'sua persona', mesa de poker, a caixa do clube
// do terror pra quem tiver. As prateleiras não precisam brilhar, mas ao clicar
// nelas o usuário vai para a biblioteca."
//
//   • a máquina       → o Poster Jackpot (a gaveta, na home);
//   • a mesa          → o Pôster Poker (só aparece para quem tem o pôquer liberado);
//   • o livro         → o guia do estúdio;
//   • a caixa         → o Clube do Terror (para quem tem a Deadly Sleeping);
//   • os quadros      → a coleção de pôsteres do Jackpot;
//   • a tela e a mariposa → "Sua Persona" (quem monta a cena diz o que isso é:
//     abrir a gaveta, ou, dentro dela, descer até a Persona e a mariposa);
//   • a estante das latas → a Biblioteca (sem brilho);
//   • os móveis dos humores (17/11/2026: a escultura, a luminária, a redoma,
//     o kart, o poço dos desejos, a cabana e o frigobar) → reagem ao toque e
//     abrem o cartão do móvel (MoodObjectCard), no estúdio de qualquer pessoa;
//   • a árvore de latinha (28/11/2026) → pisca e, na home de dezembro, leva ao
//     painel de Natal. No dia 25 de cada mês há um presente ao pé dela (só no
//     estúdio da própria pessoa): tocar abre a raspadinha (lib/treeGift.ts).
//
// No estúdio de outra pessoa os jogos, os quadros e a estante são só desenho
// (os jogos e a coleção são de quem está olhando); o livro é o guia com os
// dados dela; a caixa leva ao Clube do Terror como convidado dela; a tela e a
// mariposa abrem a gaveta dela.

// A roleta está liberada? (fora da home, onde não há a gaveta: uma consulta por visita)
let jackpotEnabledOnce: Promise<boolean> | null = null;
const jackpotEnabled = (): Promise<boolean> => {
  if (!jackpotEnabledOnce) {
    jackpotEnabledOnce = fetchJackpotState()
      .then((state) => !!state?.enabled)
      .catch(() => {
        jackpotEnabledOnce = null;
        return false;
      });
  }
  return jackpotEnabledOnce;
};

export interface StudioJackpot {
  enabled: boolean;
  // o que está esperando a pessoa (missões prontas + Giros da Sorte)
  waiting: number;
  // há algo para pegar agora (a ficha do dia ou algo esperando): a luz da máquina pisca
  alert: boolean;
  // abre a gaveta do Jackpot (na roleta, ou direto na coleção)
  onOpen: (tab?: 'machine' | 'collection') => void;
  // o balão da ficha do dia, preso em cima da máquina
  above?: React.ReactNode;
}

export interface StudioDoors {
  extras: StudioExtras;
  hotspots: Partial<Record<SpotKind, Hotspot>>;
  // 17/11/2026: o que abre por cima da cena (o cartão de um móvel de humor);
  // quem monta a cena põe isto em algum lugar da página
  overlay: React.ReactNode;
  // o cartão está aberto (quem está por baixo desliga o Esc)
  covering: boolean;
}

export function useStudioDoors(options: {
  world: PersonaWorld | null;
  isOwn: boolean;
  // o nome de usuário do dono, sem "@" (para entrar no Clube do Terror como convidado)
  ownerUsername?: string | null;
  onOpenBook: () => void;
  // a tela e a mariposa: abrir "Sua Persona" (sem isto, não são tocáveis)
  onOpenPersona?: () => void;
  // na home: a máquina com tudo o que a porta do Jackpot fazia
  jackpot?: StudioJackpot;
  // chamado antes de sair da tela (fechar a gaveta)
  onLeave?: () => void;
}): StudioDoors {
  const { world, isOwn, ownerUsername, onOpenBook, onOpenPersona, jackpot, onLeave } = options;
  const { t } = useTranslation();
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const poker = usePokerDoor();
  // 11/12/2026 (Bruno: "75 poker"): a mesa passou a chegar no nível 3. Até
  // aqui ela aparecia para todo mundo, e 13 pessoas com menos de 75 títulos já
  // jogavam: quem já jogou uma partida continua com a mesa no próprio estúdio.
  const pokerKept = isOwn && (poker.home?.player?.lifetime_matches ?? 0) > 0;

  // fora da home: só saber se a máquina existe
  const [roulette, setRoulette] = useState(false);
  const fromHome = Boolean(jackpot);
  useEffect(() => {
    if (fromHome || !viewerId) return;
    let alive = true;
    jackpotEnabled().then((enabled) => alive && setRoulette(enabled));
    return () => {
      alive = false;
    };
  }, [fromHome, viewerId]);

  const machine = jackpot ? jackpot.enabled : roulette;
  const waiting = jackpot?.waiting ?? 0;
  const alert = jackpot?.alert ?? false;
  const openJackpot = jackpot?.onOpen;
  const above = jackpot?.above;
  const hasTerror = Boolean(world && hasTerrorBox(world));
  const personaLabel = isOwn ? t('home.persona.title') : t('personaWorld.titleOf', { name: ownerUsername ? `@${ownerUsername}` : '' });
  // o móvel de humor tocado (o cartão aberto)
  const [moodCard, setMoodCard] = useState<MoodItemId | null>(null);

  // 28/11/2026: o presente do dia 25 ao pé da árvore de latinha (só no estúdio
  // da própria pessoa). No ensaio do Natal da Conta Diretor (ou com ?presente=1)
  // há um presente de mostruário em qualquer dia.
  const { isDirector } = useDirector();
  const { event: seasonal } = useSeasonalEvent();
  const giftPreview =
    isDirector && ((seasonal?.id === 'christmas' && Boolean(seasonal.is_trial)) || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('presente') === '1'));
  const hasTree = Boolean(world && hasChristmasTree(world));
  const tree = useTreeGift(isOwn && hasTree, giftPreview);
  const treeGift = Boolean(tree.gift?.available);
  // a gaveta da raspadinha: só monta depois de aberta uma vez
  const [treeSheet, setTreeSheet] = useState<'closed' | 'open' | 'shut'>('closed');

  const doors = useMemo(() => {
    const extras: StudioExtras = { jackpot: !machine ? 'off' : alert ? 'alert' : 'on', poker: poker.open, pokerKept, treeGift };
    const hotspots: Partial<Record<SpotKind, Hotspot>> = {
      book: { label: t('studio.spots.book'), onClick: onOpenBook },
    };
    // a gaveta do Jackpot: na home ela está ali mesmo; fora dela, a home abre com a gaveta
    const toJackpot = (tab: 'machine' | 'collection') => () => {
      if (openJackpot) {
        openJackpot(tab);
        return;
      }
      // 19/11/2026 (Reborn, onda 2b): fora da home a gaveta abre aqui mesmo,
      // por cima do estúdio (antes fechava tudo e ia para a home).
      overlays.open('jackpot', { tab });
    };
    if (onOpenPersona) {
      hotspots.screen = { label: personaLabel, onClick: onOpenPersona };
      hotspots.moth = { label: personaLabel, onClick: onOpenPersona };
    }
    if (isOwn) {
      if (machine) {
        hotspots.jackpot = {
          label: waiting > 0 ? t('studio.spots.jackpotWaiting', { count: waiting }) : t('studio.spots.jackpot'),
          badge: waiting || undefined,
          above,
          onClick: toJackpot('machine'),
        };
        // 11/12/2026: o pôster grande (favoritos, ou o coração vazio) abre a Coleção, onde se favorita
        hotspots.posters = { label: t('studio.spots.posters'), onClick: toJackpot('collection') };
      }
      if (poker.open) hotspots.poker = { label: t('studio.spots.poker'), to: BLEFE_ROUTES.title, onClick: onLeave };
      hotspots.shelves = { label: t('studio.spots.shelves'), to: '/library', onClick: onLeave, glow: false };
    }
    if (hasTerror && viewerId) {
      hotspots.terror = isOwn
        ? { label: t('studio.spots.terror'), to: roomPath(TERROR_CLUB), onClick: onLeave }
        : { label: t('studio.spots.terrorVia', { name: ownerUsername ?? '' }), to: roomPath(TERROR_CLUB, ownerUsername ?? null), onClick: onLeave };
    }
    // 11/12/2026: a pipoqueira e o robô abrem o modal da Pipoqueira; o aquário
    // abre o dele. Só no estúdio da própria pessoa, e só para quem o jogo está
    // aberto (world.pop; hoje, a Conta Diretor).
    // Com saquinho pronto, a pipoqueira ganha um balão igual ao da ficha do dia
    // da máquina do Jackpot, com uma, duas ou três pipocas (Bruno, 10/12, 22h35:
    // "O símbolo na pipoqueira deve ser parecido com o da ficha do jackpot em
    // estilo de origem, porém com o símbolo de uma duas ou três pipocas").
    if (isOwn && world?.pop) {
      const toPopcorn = (tab?: 'tank') => () => {
        pokeItem(tab ? 'fishtank' : 'robot');
        overlays.open('popcorn', { tab });
      };
      const ready = world.pop.ready;
      hotspots.popcorn = {
        label: t('studio.spots.popcorn'),
        above:
          ready > 0 ? (
            <Suspense fallback={null}>
              <PopBalloon ready={ready} onOpen={toPopcorn()} />
            </Suspense>
          ) : undefined,
        onClick: toPopcorn(),
      };
      // o robô abre a mesma aba, sem repetir o balão
      hotspots.robot = { ...hotspots.popcorn, above: undefined };
      // e, com peixe com fome, o balão vermelho em cima do aquário (10/12, 23h46:
      // "será que o usuário sabe o risco de não alimenta-los?")
      const hungry = world.pop.hungry ?? 0;
      hotspots.fishtank = {
        label: t('studio.spots.fishtank'),
        above:
          hungry > 0 ? (
            <Suspense fallback={null}>
              <PopBalloon hungry={{ count: hungry, fish: world.pop.fish }} onOpen={toPopcorn('tank')} />
            </Suspense>
          ) : undefined,
        onClick: toPopcorn('tank'),
      };
      // 12/12/2026 (a Trilha do Brejo; Bruno, 11/12, 22h49: a canoa "é de onde
      // saem os dados, como a pipoqueira solta os saquinhos"): tocar na canoa
      // abre o modal da Trilha. Sem balão por cima: "a lanterna acende quando
      // há dado para jogar" e isso já avisa (popArt.ts).
      if (world.pop.canoe) {
        hotspots.canoe = {
          label: t('studio.spots.canoe'),
          onClick: () => {
            pokeItem('canoe');
            overlays.open('trilha', {});
          },
        };
      }
    }
    // os móveis da Cobra (17/11/2026): tocar só faz reagir (o toca-discos
    // toca um pouco; o rifle dispara a bandeirinha). Só viram botão se a
    // pessoa tiver (studioSpots).
    hotspots.turntable = { label: t('studio.spots.turntable'), onClick: () => pokeItem('turntable') };
    hotspots.rifle = { label: t('studio.spots.rifle'), onClick: () => pokeItem('rifle') };
    // a árvore de latinha do Natal (28/11/2026): tocar faz as latas piscarem e,
    // se o painel de Natal está na página (a home, em dezembro), leva até ele
    hotspots.tree = treeGift
      ? {
          // dia 25: o presente ao pé da árvore abre a raspadinha
          label: t('studio.spots.treeGift', { name: t(`studio.treeNames.${world ? clampFestLevel(festLevel(world, TREE_TAG)) : 1}`) }),
          badge: 1,
          onClick: () => {
            pokeItem('tree');
            setTreeSheet('open');
          },
        }
      : {
          // 01/12/2026: o nome da árvore do nível que a pessoa tem (latinha, pisca-pisca, gala)
          label: t(`studio.treeNames.${world ? clampFestLevel(festLevel(world, TREE_TAG)) : 1}`),
          onClick: () => {
            pokeItem('tree');
            document.getElementById('natal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          },
        };
    // os móveis dos humores: só os que estão na sala viram botão (studioSpots)
    MOOD_ITEMS.forEach((item) => {
      hotspots[item.id] = {
        label: t('studio.spots.mood', { item: t(`studio.inventory.names.${item.id}`) }),
        onClick: () => {
          pokeItem(item.id);
          setMoodCard(item.id);
        },
      };
    });
    return { extras, hotspots };
  }, [machine, alert, poker.open, pokerKept, treeGift, t, onOpenBook, onOpenPersona, personaLabel, isOwn, waiting, above, openJackpot, onLeave, hasTerror, viewerId, ownerUsername, world]);

  const overlay = (
    <>
      {moodCard && world ? (
        <MoodObjectCard id={moodCard} world={world} isOwn={isOwn} ownerUsername={ownerUsername ?? null} extras={doors.extras} onClose={() => setMoodCard(null)} onLeave={onLeave} />
      ) : null}
      {treeSheet !== 'closed' && (
        <Suspense fallback={null}>
          <ScratchCardSheet
            open={treeSheet === 'open'}
            onClose={() => setTreeSheet('shut')}
            scratch={tree.scratch}
            known={null}
            onScratched={tree.refresh}
            note={t('studio.treeGift.next')}
          />
        </Suspense>
      )}
    </>
  );
  // a raspadinha da árvore também cobre o estúdio: o Esc fecha só ela
  return { ...doors, overlay, covering: moodCard !== null || treeSheet === 'open' };
}
