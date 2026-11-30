import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import PosterArt, { RarityTag } from '../../posterJackpot/PosterArt';
import { SerialLine, formatSerial } from '../../posterJackpot/CollectorMark';
import type { CobraItemEntry, PokerHome } from '../../../lib/poker/client/apiTypes';
import { langOf } from '../../../lib/poker/client/format';
import { collectionOf, nextWeekOf, POSTER_POKER, posterTitle, tournamentOf, weekOf, type CollectionEntry } from '../../../lib/poker/client/tournament';
import { BLEFE_ROUTES } from '../jackpot/pokerMeta';
import { Sheet } from '../table/Overlays';
import { Stage } from './TitleScreen';
import Layer from './PpLayer';
import CardSets from './CardSets';
import StudioPrizeArt from './StudioPrizeArt';

// A coleção do Pôster Poker (03/11/2026): os 9 pôsteres do torneio. Os que a pessoa
// tem aparecem com o brilho dourado e o número; os outros, só em preto e branco
// (fase 3, pedido do Bruno: sem número e sem a data em que voltam ao torneio — nem
// na prateleira, nem na folha). A folha de detalhe mora no body (PpLayer), por cima
// da barra do celular, como os outros pop-ups do site.
//
// 30/11/2026, pedido do Bruno: "Vamos fazer ajustes e revisão geral no modal poker,
// principalmente organização dos itens que ele pode dar. [...] os itens do poker
// serão os 9 pôsteres de torneio que já estão lá, os itens de estúdio que por
// enquanto se não me engano temos 2, a espingarda e o toca discos, e o único outro
// tipo de item serão as 'cartas' dos oráculos". A Coleção virou o lugar de tudo o
// que o pôquer dá, em três prateleiras:
//   1. os pôsteres do torneio (como antes);
//   2. as cartas dos oráculos (CardSets.tsx): Clássico, Verão e Bloody Mary, que
//      saíram do Personalizar do perfil e agora mudam também a mesa, o verso do
//      baralho e as falas;
//   3. os itens do estúdio (o rifle de parede e o toca-discos, que a Cobra traz
//      na caixa): "devem ficar escuros com interrogação no nome, itens que só
//      serão descobertos quando o usuário conquista-los em jogo".
// A vitrine "Itens da Cobra · em breve" e os versos e mesas avulsos saíram.

const RANK: Record<string, number> = { common: 0, rare: 1, epic: 2, legendary: 3 };

// Sem a lista do servidor (ainda sem o torneio, ou sem rede): o catálogo local, tudo trancado.
function fallbackList(): CollectionEntry[] {
  const week = weekOf();
  return POSTER_POKER.map((p) => ({
    id: p.id,
    item_id: 0,
    rarity: p.rarity,
    serial: p.serial,
    title: p.titlePt,
    title_en: p.titleEn,
    year: p.year,
    file_path: p.filePath,
    effect_id: p.effect,
    effect: 'gold' as const,
    blurb_pt: null,
    blurb_en: null,
    owned: false,
    next_week: nextWeekOf(p.effect, week),
    this_week: false,
  }));
}

// Os itens do estúdio: os do catálogo da Cobra (get_poker_home().cobra_items). Sem a
// lista do servidor, os dois que existem, com a posse que o lobby informa.
const STUDIO_IDS = ['studio-rifle', 'studio-turntable'];
function studioItems(home: PokerHome): CobraItemEntry[] {
  const server = (home.cobra_items ?? []).filter((item) => item.kind === 'studio');
  if (server.length) return server;
  const owned = new Set(home.owned_items ?? []);
  return STUDIO_IDS.map((id) => ({ id, kind: 'studio' as const, name_pt: '', name_en: '', owned: owned.has(id) }));
}

const CollectionScreen: React.FC<{ home: PokerHome; cardStyle: string; onCardStyle: (style: string) => void }> = ({ home, cardStyle, onCardStyle }) => {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const navigate = useNavigate();
  const reduce = !!useReducedMotion();
  const [open, setOpen] = useState<CollectionEntry | null>(null);
  const [relic, setRelic] = useState<CobraItemEntry | null>(null);
  const relics = studioItems(home);
  const relicName = (item: CobraItemEntry) => t(`poker.items.${item.id}`, { defaultValue: (lang === 'en' ? item.name_en : item.name_pt) || item.id });
  const server = collectionOf(home);
  const list = (server.length ? server : fallbackList()).slice().sort((a, b) => RANK[a.rarity] - RANK[b.rarity] || a.serial - b.serial);
  const week = tournamentOf(home)?.week ?? weekOf();
  const have = list.filter((x) => x.owned).length;
  const thisWeek = (x: CollectionEntry) => x.this_week ?? x.next_week === week;

  return (
    <Stage>
      <header className="pp-topbar">
        <button type="button" className="pp-icon-btn" onClick={() => navigate(BLEFE_ROUTES.title)} aria-label={t('poker.game.back')}>
          <ChevronLeft className="w-6 h-6" />
        </button>
      </header>

      <h1 className="text-center pp-font pp-gold-letters text-[30px] leading-tight">{t('poker.game.collection')}</h1>
      <p className="mt-1.5 text-center text-[13.5px] leading-snug" style={{ color: '#e9d9c4' }}>{t('poker.collection.intro')}</p>

      {/* 1. Os pôsteres do torneio */}
      <section className="pp-sec" aria-labelledby="pp-posters-h">
        <h2 id="pp-posters-h" className="pp-sec-title">
          {t('poker.collection.postersTitle')}
          <span className="pp-sec-count pk-num">{t('poker.collection.count', { have, total: list.length })}</span>
        </h2>
        <p className="pp-sec-note">{t('poker.collection.postersNote')}</p>
        <ul className="pp-shelf">
          {list.map((x) => {
            const title = posterTitle(x, lang);
            const now = thisWeek(x);
            return (
              <li key={x.id}>
                <button
                  type="button"
                  className="block w-full text-left"
                  onClick={() => setOpen(x)}
                  aria-label={x.owned ? t('poker.collection.ownedAria', { title, n: formatSerial(x.serial) }) : now ? t('poker.collection.lockedNowAria', { title }) : t('poker.collection.lockedAria')}
                >
                  {x.owned ? (
                    <span className="pp-slot-art is-owned">
                      <PosterArt filePath={x.file_path} effect="gold" size="w185" animated={!reduce} className="absolute inset-0" mark={{ rarity: x.rarity, serial: x.serial, size: 'xs' }} />
                    </span>
                  ) : (
                    // Só o pôster em preto e branco (o da semana com o fio dourado em volta).
                    <span className={`pp-slot-art is-locked${now ? ' is-now' : ''}`}>
                      <img src={`https://image.tmdb.org/t/p/w185${x.file_path}`} alt="" loading="lazy" decoding="async" draggable={false} />
                    </span>
                  )}
                  <span className="pp-slot-title">{x.owned ? title : now ? title : t('poker.collection.unknown')}</span>
                  <span className="pp-slot-sub">{t(`poker.rarity.${x.rarity}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 2. As cartas dos oráculos: mudam os oráculos, a mesa, o verso e as falas */}
      <CardSets cardStyle={cardStyle} onCardStyle={onCardStyle} reduced={reduce} />

      {/* 3. Os itens do estúdio: no escuro, com "???", até a pessoa ganhar na mesa */}
      <section className="pp-sec" aria-labelledby="pp-studio-h">
        <h2 id="pp-studio-h" className="pp-sec-title">
          {t('poker.collection.studioTitle')}
          <span className="pp-sec-count pk-num">{t('poker.collection.count', { have: relics.filter((item) => item.owned).length, total: relics.length })}</span>
        </h2>
        <p className="pp-sec-note">{t('poker.collection.studioNote')}</p>
        <ul className="pp-relics">
          {relics.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`pp-relic${item.owned ? ' is-owned' : ''}`}
                onClick={() => setRelic(item)}
                aria-label={item.owned ? t('poker.collection.studioOwnedAria', { name: relicName(item) }) : t('poker.collection.studioLockedAria')}
              >
                <span className="pp-relic-art">
                  <StudioPrizeArt id={item.id} hidden={!item.owned} pixel={4} />
                  {!item.owned && <span className="pp-relic-q" aria-hidden>?</span>}
                </span>
                <span className="pp-relic-name">{item.owned ? relicName(item) : t('poker.collection.studioUnknown')}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {relic && (
        <Layer onClose={() => setRelic(null)}>
          <Sheet title={relic.owned ? relicName(relic) : t('poker.collection.studioUnknown')} onClose={() => setRelic(null)} reduced={reduce}>
            <div className="grid justify-items-center gap-3 text-center">
              <span className={`pp-relic-art is-big${relic.owned ? ' is-owned' : ''}`}>
                <StudioPrizeArt id={relic.id} hidden={!relic.owned} pixel={6} />
                {!relic.owned && <span className="pp-relic-q" aria-hidden>?</span>}
              </span>
              <p className="text-[13.5px] leading-snug" style={{ color: '#ECDCCF' }}>
                {relic.owned ? t('poker.collection.studioOwnedNote') : t('poker.collection.studioLockedNote')}
              </p>
            </div>
            {!relic.owned && (
              <button type="button" className="pp-ticket is-gold pp-font mt-4" onClick={() => navigate(BLEFE_ROUTES.tournament)}>
                {t('poker.collection.goTourney')}
              </button>
            )}
          </Sheet>
        </Layer>
      )}

      {open && (
        <Layer onClose={() => setOpen(null)}>
          <Sheet title={open.owned || thisWeek(open) ? posterTitle(open, lang) : t('poker.collection.unknown')} onClose={() => setOpen(null)} reduced={reduce}>
            <div className="grid grid-cols-[96px_1fr] gap-4 items-start">
              {open.owned ? (
                <PosterArt filePath={open.file_path} effect="gold" size="w342" animated={!reduce} className="w-[96px] aspect-[2/3] rounded-[8px]" />
              ) : (
                <span className={`pp-slot-art is-locked${thisWeek(open) ? ' is-now' : ''}`} style={{ width: 96 }}>
                  <img src={`https://image.tmdb.org/t/p/w185${open.file_path}`} alt="" />
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <RarityTag rarity={open.rarity} />
                  {open.owned && <SerialLine rarity={open.rarity} serial={open.serial} />}
                </div>
                <p className="mt-2 pp-font pp-gold-letters text-[18px]">{t(`poker.effects.${open.effect_id}.name`)}</p>
                <p className="mt-1 text-[13.5px] leading-snug" style={{ color: '#ECDCCF' }}>{t(`poker.effects.${open.effect_id}.rule`)}</p>
                <p className="mt-2 text-[12.5px]" style={{ color: '#c9b3ae' }}>
                  {open.owned
                    ? t('poker.collection.ownedNote')
                    : thisWeek(open)
                      ? t('poker.collection.thisWeekNote')
                      : t('poker.collection.lockedNote')}
                </p>
              </div>
            </div>
            {!open.owned && thisWeek(open) && (
              <button type="button" className="pp-ticket is-gold pp-font mt-4" onClick={() => navigate(BLEFE_ROUTES.tournament)}>
                {t('poker.collection.goTourney')}
              </button>
            )}
          </Sheet>
        </Layer>
      )}
    </Stage>
  );
};

export default CollectionScreen;
