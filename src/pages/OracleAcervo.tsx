import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Inbox, PartyPopper } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import AcervoLayer from '../components/oracleAcervo/AcervoLayer';
import { useLayerEntry } from '../components/oracleAcervo/layerStack';
import MentorHall from '../components/oracleAcervo/MentorHall';
import MoodPicker from '../components/oracleAcervo/MoodPicker';
import AcervoGrid, { AcervoErrorBox, GRID, SkeletonTile } from '../components/oracleAcervo/AcervoGrid';
import { BASE_OCCASIONS, OCCASION_ICON } from '../components/oracleAcervo/occasions';
import { posterOf, titleOf } from '../components/oracleAcervo/titles';
import { isAcervoMood, shelfKey, useAcervo } from '../components/oracleAcervo/useAcervo';
import { useMoodOrder } from '../components/oracleAcervo/useMoodOrder';
import { readAcervoParams } from '../components/oracleAcervo/acervoTarget';
import { drawEntry, pickEntryMood, rememberEntry, type EntryDraw } from '../components/oracleAcervo/entryDraw';
import OracleProfileSheet from '../components/oracleHub/OracleProfileSheet';
// 19/11/2026 (Reborn, onda 2b): o menu do título é uma camada do host
// (src/overlays); aqui não se guarda mais o filme aberto nem se monta o menu.
import { openTitle } from '../overlays';
import { useEvent } from '../hooks/useEvent';
import { getFullTitle } from '../lib/titleCards';
import type { Movie } from '../lib/tmdb';
import type { AcervoItem, AcervoMedia, OracleSlot } from '../lib/mesa/types';
import { MOODS, MOOD_BY_KEY } from '../lib/moods';
import { useOracleAffinity } from '../lib/oracleAffinity';
import { MIST, ORACLE_BY_ID, PAPER, PIXEL, VELVET } from '../lib/oracleTheme';

// O Acervo dos oráculos — desde 09/11/2026, a página única da Mesa dos
// Oráculos (/oracle/acervo; /oracle/mesa e /oracle/libraries caem aqui).
//
// O Bruno testou a Mesa de três cartas (06/11) e decidiu: as cartas saem; o
// Acervo fica, com o que ele gostou da Mesa — as ocasiões ("Com a galera",
// "Só eu e a chuva"…) como fichas de filtro e o porquê de cada título numa
// linha embaixo do pôster. Pouco texto: o nome, as escolhas e a grade.
// 13/11/2026: as letras seguem a ordem da Persona da pessoa, e as ocasiões
// moram no botão da décima casa (MoodPicker), não mais numa fileira à parte.
//
// 25/11/2026: o Acervo é "o jogo" (o resto do site é o menu dele). Pedido do
// Bruno: remodelar "mantendo as estruturas", na pegada "mitológica, hotel
// habboolística, da dungeons and dragons"; os mentores vestem a cor da
// prateleira em que a pessoa mais os procura e "As ordens das prateleiras devem
// se adaptar"; quem entra é "a mariposinha que vive no estúdio do cinéfilo". E:
// "tem que ser tudo intuitivo e prático também, para que um usuário comum possa
// se deleitar sem necessariamente 'jogar'". O que mudou, sem mexer no que cada
// toque faz:
//   • as três abas viraram o salão dos mentores (MentorHall): os mesmos três
//     botões, com a cena em pixels por trás e a mariposa da pessoa;
//   • as letras são runas na ordem do mentor escolhido (lib/oracleAffinity.ts):
//     a primeira é a prateleira que ele veste, e é ela que abre sozinha quando
//     o endereço chega sem humor. Trocar de mentor estando na prateleira dele
//     abre a prateleira do outro; com outra runa escolhida, o humor continua,
//     como antes. Sem a resposta do banco, vale a ordem da Persona (13/11);
//   • na prateleira do mentor, a linha embaixo do nome é uma fala dele.
//
// A URL manda:
//   ?oracle   bogart | fincher | cypher (padrão bogart)
//   ?mood     uma das 9 chaves; sem ela, o servidor escolhe o humor mais
//             forte da pessoa e a página grava na URL
//   ?ocasiao  uma ocasião (galera, chuva…): a grade junta todos os humores do
//             oráculo; a ocasião vence o humor
//   ?type     movie | tv (padrão movie; uma ocasião de um tipo só, como
//             "Só um episódio", passa por cima)
//   ?ask      o formato antigo da Mesa (occ:<id>, mood:<chave>,
//             season:<id>), traduzido para os de cima
// Trocar o filtro reescreve a URL sem empilhar histórico: o voltar do
// aparelho sai do Acervo de uma vez.
//
// 30/11/2026: a página se chama "Biblioteca dos Oráculos" (pedido do Bruno: "no
// menu principal está como 'A Mesa dos Oráculos', ao abri-lo se apresenta como
// 'Acervo', mas o correto é 'Biblioteca dos Oráculos'") e deixou de cobrir a
// tela: "Faça que ao acessar os oráculos não suma a barra de navegação tanto no
// mobile quanto desktop." A barra de cima e a de baixo ficam; saíram o topo
// preso com a seta de sair e a rolagem própria (quem rola é a janela; ver
// oracleAcervo/AcervoLayer.tsx). No computador o salão dos mentores, que ficava
// encostado à esquerda, ocupa a largura toda da página (MentorHall). Nos
// comentários e nos nomes do código, "Acervo" continua sendo esta página.

// Um Movie mínimo, para o menu abrir mesmo se os detalhes completos falharem.
const fallbackMovie = (item: AcervoItem, lang: string): Movie => ({
  id: item.tmdb_id,
  title: titleOf(item, lang),
  poster_path: posterOf(item, lang) || '',
  overview: '',
  release_date: item.year ? `${item.year}-01-01` : '',
  vote_average: 0,
  runtime: 0,
  genres: [],
  media_type: item.media_type,
});

interface Filter {
  oracle: OracleSlot;
  mood: string | null;
  occasion: string | null;
  media: AcervoMedia;
}

const MOOD_KEYS = MOODS.map((m) => m.key as string);

const AcervoScreen: React.FC<{ filter: Filter; onFilter: (next: Filter) => void; entry: EntryDraw | null }> = ({ filter, onFilter, entry }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'pt';
  const { user } = useAuth();
  const userId = user?.id;
  // A prateleira que cada mentor veste e a ordem das runas dele (25/11/2026).
  const affinity = useOracleAffinity();
  // A ordem das 9 runas: a do mentor escolhido; sem ela (visitante, erro), a da
  // Persona (13/11/2026). Enquanto a do mentor não chega, as casas esperam
  // vazias em vez de aparecer numa ordem e pular para outra.
  const personaOrder = useMoodOrder(userId);
  const moodOrder = affinity ? affinity[filter.oracle].order : affinity === null ? personaOrder : null;
  // O endereço chegou sem humor (e sem ocasião): abre a prateleira que o mentor
  // veste para esta pessoa. Enquanto a resposta não chega (a primeira visita
  // num aparelho), o pedido sai sem humor e o servidor escolhe, como antes.
  // 04/12/2026: numa entrada sem filtro (a porta, o menu), a runa é sorteada na
  // ordem do mentor (oracleAcervo/entryDraw.ts), em vez de ser sempre a primeira.
  // A ordem do sorteio: a do mentor; enquanto ela não chega, a da Persona (que o
  // aparelho guarda); sem nenhuma das duas, as 9 na ordem de sempre. O sorteio
  // sai uma vez por mentor, com a primeira ordem que houver: a ordem do mentor
  // chegando depois não troca a prateleira que já está abrindo.
  const entryOrder = moodOrder?.length ? moodOrder : personaOrder?.length ? personaOrder : affinity === null ? MOOD_KEYS : null;
  const entryReady = Boolean(entry && entryOrder);
  const entryOrderRef = useRef(entryOrder);
  entryOrderRef.current = entryOrder;
  const entryPick = useMemo(
    () => (entry && entryReady && entryOrderRef.current ? pickEntryMood(entryOrderRef.current, filter.oracle, entry) : null),
    [entry, entryReady, filter.oracle]
  );
  const asked: Filter = useMemo(() => {
    if (filter.mood || filter.occasion) return filter;
    if (entry) return entryPick ? { ...filter, mood: entryPick } : filter;
    return affinity ? { ...filter, mood: affinity[filter.oracle].order[0] } : filter;
  }, [filter, affinity, entry, entryPick]);
  // A entrada sorteada fica guardada: a próxima não repete a mesma dupla.
  const entryMood = entry && !filter.mood && !filter.occasion ? asked.mood : null;
  useEffect(() => {
    if (entryMood) rememberEntry(filter.oracle, entryMood);
  }, [entryMood, filter.oracle]);
  const { shelf, occasions, loadMore, retry, removeItem, setWatchlist } = useAcervo(asked);
  const chipList = occasions ?? BASE_OCCASIONS;
  // Sobe 1 a cada título avaliado daqui: a mariposa do salão solta um clarão.
  const [ratedPulse, setRatedPulse] = useState(0);

  // A URL sempre diz o filtro que está na tela: o humor padrão escolhido pelo
  // servidor, a mídia de uma ocasião de um tipo só e os valores corrigidos
  // entram nela (sem criar entrada nova no histórico). Só quando a grade na
  // tela é a do filtro pedido — nunca a de um toque anterior.
  const filterKey = shelfKey(asked);
  // (04/12/2026: na entrada sorteada, a prateleira que o servidor escolheu
  // enquanto a ordem não chegava não vai para a URL; a sorteada vem logo atrás.)
  const waitingDraw = Boolean(entry) && !entryPick && !filter.mood && !filter.occasion;
  useEffect(() => {
    if (shelf.key !== filterKey || shelf.status !== 'ready' || shelf.stale || waitingDraw) return;
    onFilter({ oracle: shelf.oracle, media: shelf.media, occasion: shelf.occasion, mood: shelf.occasion ? null : shelf.mood });
  }, [shelf, filterKey, onFilter, waitingDraw]);

  const [profileOracle, setProfileOracle] = useState<OracleSlot | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  // Estilo de carta do Personalizar perfil, para o perfil do oráculo.
  const [cardStyle, setCardStyle] = useState('default');

  // Para onde o foco volta quando o pôster que abriu o menu saiu da grade.
  // (Até 30/11/2026 o foco entrava aqui ao abrir a página, porque a barra do
  // site ficava escondida por baixo; agora ela está à vista e o primeiro Tab
  // é dela, como em qualquer página.)
  const rootRef = useRef<HTMLDivElement>(null);
  // A página abre no alto: o site não mexe na rolagem ao trocar de rota, e
  // quem vem de uma home rolada cairia no meio da grade.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    supabase
      .from('profiles')
      .select('card_style')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data?.card_style) setCardStyle(String(data.card_style));
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  // As gavetas entram na pilha de camadas: o Esc e o voltar do aparelho
  // fecham uma de cada vez (perfil / menu do título → Acervo → fora).
  const closeProfile = useCallback(() => setProfileOracle(null), []);
  useLayerEntry(profileOracle !== null, closeProfile, { ownEscape: true });

  // O botão que abriu o menu: o foco volta para ele ao fechar.
  const openerRef = useRef<HTMLElement | null>(null);
  // Fechou o menu do título: se a pessoa deu nota, ele sai da grade (o
  // Acervo só mostra o que falta avaliar); se mexeu na Watchlist, a marca muda.
  // 19/11/2026 (Reborn, onda 2b): o menu é uma camada do host, que já cuida do
  // Esc e do voltar (ele não entra mais na pilha do Acervo); isto roda quando
  // ele fecha, pelo onClose de openTitle.
  const afterDetails = useEvent((closing: AcervoItem) => {
    const opener = openerRef.current;
    openerRef.current = null;
    window.requestAnimationFrame(() => {
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      else rootRef.current?.focus({ preventScroll: true });
    });
    if (!userId) return;
    supabase
      .from('user_movies')
      .select('rating')
      .eq('user_id', userId)
      .eq('movie_id', closing.tmdb_id)
      .eq('media_type', closing.media_type)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) return;
        const row = data as { rating: number | null } | null;
        if (row && row.rating !== null && row.rating !== undefined) {
          removeItem(closing.tmdb_id, closing.media_type);
          setRatedPulse((n) => n + 1);
          // O pôster focado saiu da grade: o foco não pode cair no <body>.
          window.requestAnimationFrame(() => {
            if (!document.activeElement || document.activeElement === document.body) rootRef.current?.focus({ preventScroll: true });
          });
        } else setWatchlist(closing.tmdb_id, closing.media_type, Boolean(row));
      });
  });

  const openItem = useCallback(
    async (item: AcervoItem) => {
      const key = `${item.media_type}:${item.tmdb_id}`;
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpeningKey(key);
      try {
        const movie = await getFullTitle({ id: item.tmdb_id, media_type: item.media_type });
        openTitle(movie, { onClose: () => afterDetails(item) });
      } catch {
        openTitle(fallbackMovie(item, lang), { onClose: () => afterDetails(item) });
      } finally {
        setOpeningKey((current) => (current === key ? null : current));
      }
    },
    [lang, afterDetails]
  );

  // Trocou de filtro com a grade já rolada para baixo: volta até o nome da
  // prateleira (os seletores ficam logo acima). Quem rola é a janela, e o nome
  // tem de parar abaixo da barra do site, que fica presa no alto.
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const bar = document.querySelector('nav')?.getBoundingClientRect().bottom ?? 56;
    const top = section.getBoundingClientRect().top;
    if (top < bar) window.scrollTo({ top: Math.max(0, window.scrollY + top - bar - 16) });
  }, [shelf.key]);

  // O humor de antes da ocasião: tirar a ocasião volta para ele.
  const lastMood = useRef<string | null>(filter.mood);
  if (filter.mood) lastMood.current = filter.mood;

  // Trocar de mentor (25/11/2026). Quem está na prateleira que o mentor veste
  // está seguindo o mentor: o outro abre na prateleira DELE (a Raposa Catártica
  // abre em Catarse). Quem escolheu outra runa está seguindo a prateleira: ela
  // continua, como sempre foi. Uma ocasião ligada também continua.
  const selectOracle = (oracle: OracleSlot) => {
    if (oracle === filter.oracle) return;
    const current = asked.mood ?? shelf.mood;
    const following = Boolean(affinity) && !asked.occasion && current === affinity?.[filter.oracle].order[0];
    onFilter({ ...asked, oracle, mood: following && affinity ? affinity[oracle].order[0] : asked.mood });
  };

  const selectOccasion = (id: string | null) => {
    if (!id) {
      onFilter({ ...filter, occasion: null, mood: lastMood.current });
      return;
    }
    const occ = chipList.find((o) => o.id === id);
    onFilter({ ...filter, occasion: id, mood: null, media: occ?.media ?? filter.media });
  };
  const selectMedia = (media: AcervoMedia) => {
    if (media === filter.media) return;
    const occ = filter.occasion ? chipList.find((o) => o.id === filter.occasion) : null;
    // A ocasião é de um tipo só ("Só um episódio"): trocar o tipo tira a ocasião.
    if (occ?.media && occ.media !== media) onFilter({ ...filter, media, occasion: null, mood: lastMood.current });
    else onFilter({ ...filter, media });
  };

  const current = ORACLE_BY_ID[filter.oracle];
  const occasionId = filter.occasion ?? null;
  const moodKey = occasionId ? null : asked.mood ?? shelf.mood;
  const moodInfo = moodKey ? MOOD_BY_KEY[moodKey] : null;
  const OccIcon = occasionId ? OCCASION_ICON[occasionId] : null;
  const MoodIcon = moodInfo?.icon;
  const shelfName = occasionId ? t(`mesa.occasions.${occasionId}.name`) : moodInfo ? t(moodInfo.labelKey) : '';
  const panelId = 'acervo-shelf';
  const ready = shelf.status === 'ready' && !shelf.stale;
  // A fala do mentor, só na prateleira que ele veste: é ela que explica a cor
  // dele sem precisar de legenda. Com a ordem da própria pessoa, "a nossa
  // prateleira"; com o gosto geral (poucas notas com ele), "comece por aqui".
  const mentorShelf = affinity && !occasionId && moodKey === affinity[filter.oracle].order[0] ? affinity[filter.oracle] : null;
  const shelfLine = occasionId ? (ready && shelf.unrated > 0 ? t('acervo.allMoodsOnly') : '') : mentorShelf ? t(mentorShelf.own ? 'acervo.hall.ours' : 'acervo.hall.startHere') : '';

  let body: React.ReactNode;
  if (shelf.status === 'error') {
    body = <AcervoErrorBox onRetry={retry} />;
  } else if (shelf.status === 'loading' && !shelf.items.length) {
    body = (
      <ol className={GRID} aria-busy="true" aria-label={t('common.loading')}>
        {Array.from({ length: 12 }, (_, i) => (
          <SkeletonTile key={i} />
        ))}
      </ol>
    );
  } else if (ready && shelf.passed) {
    body = (
      <p className="flex items-center gap-3 rounded-xl px-4 py-5 text-[15px] leading-snug ring-1 ring-white/10" style={{ background: VELVET, color: PAPER }}>
        <img src={current.avatar} alt="" aria-hidden className="w-8 h-8 rounded-full object-cover shrink-0" style={{ boxShadow: `0 0 0 1.5px ${current.color}` }} />
        {t('acervo.passed', { oracle: current.name, occasion: shelfName })}
      </p>
    );
  } else if (ready && shelf.items.length === 0) {
    const noTitles = shelf.total === 0;
    body = (
      <p className="flex items-center gap-3 rounded-xl px-4 py-5 text-[15px] leading-snug ring-1 ring-white/10" style={{ background: VELVET, color: PAPER }}>
        {noTitles ? <Inbox className="w-5 h-5 shrink-0" style={{ color: MIST }} aria-hidden /> : <PartyPopper className="w-5 h-5 shrink-0 text-amber-300" aria-hidden />}
        {noTitles ? t(occasionId ? 'acervo.emptyOccasion' : shelf.media === 'tv' ? 'acervo.noSeries' : 'acervo.noMovies') : t('acervo.allDone')}
      </p>
    );
  } else {
    body = (
      <AcervoGrid
        shelf={shelf}
        userId={userId}
        moodShelf={!occasionId}
        openingKey={openingKey}
        onOpen={openItem}
        onLoadMore={loadMore}
      />
    );
  }

  return (
    <div ref={rootRef} tabIndex={-1} className="flex flex-col outline-none" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 32px)' }}>
      {/* div, e não <main>: a página já está dentro do <main> do site. */}
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 flex-1">
        {/* O nome da página. Rola junto com ela: quem fica preso no alto é a
            barra do site (30/11/2026). */}
        <h1 style={{ ...PIXEL, color: PAPER }} className="ac-title pt-2 sm:pt-3 lg:pt-5 text-center text-[21px] sm:text-[26px] lg:text-[30px] leading-none">
          {t('acervo.title')}
        </h1>

        {/* O salão dos mentores: as três abas de oráculo (25/11/2026). */}
        <div className="mt-3 lg:mt-5">
          <MentorHall
            active={filter.oracle}
            panelId={panelId}
            affinity={affinity}
            userId={userId}
            onSelect={selectOracle}
            onOpenProfile={setProfileOracle}
            pulse={ratedPulse}
          />
        </div>

        {/* As runas (na ordem do mentor escolhido) e, na décima casa, o botão
            das ocasiões, que abre as fichas logo abaixo (13/11/2026). */}
        <div className="mt-3 sm:mt-4">
          <MoodPicker
            order={moodOrder}
            active={moodKey}
            off={!!occasionId}
            onSelect={(mood) => onFilter({ ...filter, mood, occasion: null })}
            media={filter.media}
            onMedia={selectMedia}
            occasions={chipList}
            occasion={occasionId}
            onOccasion={selectOccasion}
          />
        </div>

        <section ref={sectionRef} id={panelId} role="tabpanel" aria-labelledby={`acervo-tab-${filter.oracle}`} className="mt-5 sm:mt-8">
          {/* O nome da prateleira e quantos títulos faltam (altura reservada:
              nada pula quando o número chega). */}
          <div className="mb-4 sm:mb-5 min-h-[50px]">
            <h2 style={PIXEL} className="flex items-center gap-2 text-[21px] sm:text-[26px] leading-tight min-w-0">
              <span style={{ color: current.color }} className="shrink-0">
                {current.name}
              </span>
              {shelfName && (
                <>
                  <span aria-hidden style={{ color: MIST }} className="shrink-0">
                    ·
                  </span>
                  <span className="truncate" style={{ color: PAPER }}>
                    {shelfName}
                  </span>
                </>
              )}
              {OccIcon ? (
                <OccIcon className="w-5 h-5 shrink-0" style={{ color: MIST }} aria-hidden />
              ) : (
                MoodIcon && <MoodIcon className="w-5 h-5 shrink-0" style={{ color: moodInfo?.color }} aria-hidden />
              )}
            </h2>
            {/* 25/11/2026 (pedido do Bruno: "Remova também o indicador de quantas
                obras temos dentro de cada oráculo e prateleira, vamos deixar as
                coisas mais 'infinitas' e secretas"): saiu a contagem ("180
                títulos"). Numa ocasião fica só o aviso de que ela junta todos os
                humores; na prateleira que o mentor veste, a fala dele. A linha
                continua reservada para a grade não pular. */}
            <p className="mt-1 text-sm h-5 truncate" style={{ color: MIST }} aria-live="polite">
              {shelfLine || ' '}
            </p>
          </div>
          {body}
        </section>
      </div>

      <OracleProfileSheet oracleId={profileOracle} cardStyle={cardStyle} onClose={closeProfile} />
    </div>
  );
};

export default function OracleAcervo() {
  const { t } = useTranslation();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  // O filtro pedido pela URL (com o ?ask= antigo traduzido).
  const asked = useMemo(() => readAcervoParams(params), [params]);
  // 04/12/2026: sem mentor no endereço, o mentor é sorteado (e, sem humor, a
  // runa também; ver oracleAcervo/entryDraw.ts). Antes era sempre o Bogart.
  const [entry] = useState<EntryDraw | null>(() => (params.has('oracle') ? null : drawEntry()));
  const noOracle = !params.has('oracle');
  const filter: Filter = useMemo(
    () => ({ oracle: noOracle && entry ? entry.oracle : asked.oracle, media: asked.media, occasion: asked.occasion, mood: asked.occasion ? null : asked.mood }),
    [asked, entry, noOracle]
  );

  const writeFilter = useCallback(
    (next: Filter) => {
      const out = new URLSearchParams();
      out.set('oracle', next.oracle);
      if (next.occasion) out.set('ocasiao', next.occasion);
      else if (next.mood && isAcervoMood(next.mood)) out.set('mood', next.mood);
      out.set('type', next.media);
      if (out.toString() === params.toString()) return;
      setParams(out, { replace: true, state: location.state });
    },
    [params, setParams, location.state]
  );

  return (
    <AcervoLayer label={t('acervo.title')}>
      <AcervoScreen filter={filter} onFilter={writeFilter} entry={entry} />
    </AcervoLayer>
  );
}
