import React, { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Check, Star } from 'lucide-react';
import FateThread from '../components/FateThread';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth';
import { Movie, getTrending, getComingSoon, getBestOfYear } from '../lib/tmdb';
import { asMediaType, getFullTitle, prefetchFullTitle } from '../lib/titleCards';
import { tilesThatFit, useInViewOnce, useProgressiveCount, useReveal } from '../hooks/useLazyList';
// 19/11/2026 (Reborn, onda 2b): o menu do título é uma camada do host
// (src/overlays): a Home abre com openTitle() e não guarda mais o filme aberto
// num estado — abrir um título não desenha a Home de novo, e o menu não entra
// no pedaço dela.
import { openTitle, updateTitle } from '../overlays';
import AllMoviesModal from '../components/AllMoviesModal';
import PosterImage from '../components/PosterImage';
import FloatingFriendBubbles, { FriendBubbleData } from '../components/FloatingFriendBubbles';
import { useFriendActivity } from '../hooks/useFriendActivity';
import HomeUserPanels from '../components/HomeUserPanels';
import GlassLoader from '../components/GlassLoader';
import GuestLanding from '../components/GuestLanding';
import { requestSeasonalRefresh, useSeasonalEvent } from '../contexts/SeasonalEventContext';
import { EVENT_LIST_ANCHOR } from '../lib/seasonalEvents';
import { useSeasonalList } from '../lib/seasonalList';
import { VELVET, PAPER, MIST, INK, PIXEL, POSTER_TITLE, ORACLE_BY_ID } from '../lib/oracleTheme';
import { MOOD_BY_KEY } from '../lib/moods';
import { EMPTY_FOR_YOU, ForYouInfo, ForYouShelf, getForYouShelf } from '../lib/forYou';
import { markFirstScreen } from '../lib/firstScreen';
import { useHomeBoot } from '../lib/homeBoot';
import { useMyProfile } from '../lib/data';

import EquippedCover from '../components/EquippedCover';
// ---------------------------------------------------------------------------
// Pré-carregamento dos detalhes (mouse em cima ou dedo encostando no pôster
// já adianta o modal — lib/titleCards)
// ---------------------------------------------------------------------------

function prefetchMovie(id: number, mediaType: 'movie' | 'tv' = 'movie') {
  prefetchFullTitle({ id, media_type: mediaType });
}

function getOrFetchDetails(id: number, mediaType: 'movie' | 'tv' = 'movie'): Promise<Movie> {
  return getFullTitle({ id, media_type: mediaType });
}

const movieKey = (movie: Pick<Movie, 'id' | 'media_type'>) => `${movie.media_type || 'movie'}:${movie.id}`;

// "2026-10-12" vira 12/out no fuso do usuário (new Date("AAAA-MM-DD") seria
// meia-noite UTC e cairia no dia anterior no Brasil).
function parseLocalDate(value?: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

// ---------------------------------------------------------------------------
// Atividade dos amigos em lote (hooks/useFriendActivity): uma consulta por
// LISTA que chega, em vez de três consultas por pôster. Os amigos são
// buscados uma vez só.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Prateleira horizontal
// ---------------------------------------------------------------------------

// rank: posição no canto do pôster; release: data de estreia; score: nota
// do público; year: ano; forYou: como os filmes do painel de evento — nota
// prevista no alto, o retrato do oráculo de onde veio na base do pôster e
// uma barra na cor dele, e o ano embaixo.
type ShelfMeta = 'rank' | 'release' | 'score' | 'year' | 'forYou';

interface ShelfProps {
  title: string;
  subtitle?: string;
  // undefined = a lista ainda não foi buscada (só é buscada quando a
  // prateleira chega perto da tela — onNearView).
  movies: Movie[] | undefined;
  onNearView?: () => void;
  meta: ShelfMeta;
  friendActivity: Record<string, FriendBubbleData[]>;
  onMovieClick: (movie: Movie) => void;
  onViewAll: () => void;
  emptyState?: React.ReactNode;
  // meta 'forYou': nota prevista, oráculo e prateleira de cada título
  forYouInfo?: Record<string, ShelfInfo>;
  // 28/11/2026 (a Lista de Natal): a âncora da seção (para rolar até ela) e um
  // selo por título no canto da capa (a nota da pessoa, o que já contou)
  anchorId?: string;
  badge?: (movie: Movie) => React.ReactNode;
}

// O que a prateleira sabe de cada título. A Lista de Natal tem filmes que não
// vieram da prateleira de nenhum oráculo (oracle: null).
type ShelfInfo = Omit<ForYouInfo, 'oracle' | 'chance9'> & { oracle: ForYouInfo['oracle'] | null; chance9?: number | null };

const TILE_WIDTH = 'w-[124px] sm:w-[148px]';
const tileWidthPx = () => (typeof window !== 'undefined' && window.innerWidth >= 640 ? 148 : 124);

const ShelfSkeletonTile: React.FC = () => (
  <li className={`shrink-0 ${TILE_WIDTH}`} aria-hidden>
    <span className="block aspect-[2/3] rounded-xl poster-skeleton" />
    <span className="mt-2.5 block h-3.5 w-4/5 rounded poster-skeleton" />
    <span className="mt-2 block h-3 w-1/2 rounded poster-skeleton" />
  </li>
);

const Shelf: React.FC<ShelfProps> = ({ title, subtitle, movies, onNearView, meta, friendActivity, onMovieClick, onViewAll, emptyState, forYouInfo, anchorId, badge }) => {
  const { t, i18n } = useTranslation();
  // Sob demanda (10/10/2026): a lista só é buscada quando a prateleira chega
  // perto da tela; os pôsteres entram em lotes e acendem ao aparecer.
  const [sectionRef, inView] = useInViewOnce<HTMLElement>(600);
  useEffect(() => {
    if (inView) onNearView?.();
  }, [inView, onNearView]);
  const loaded = movies !== undefined;
  const list = movies ?? [];
  const initialCount = useMemo(() => tilesThatFit(tileWidthPx()) + 2, []);
  const { count, endRef, hasMore } = useProgressiveCount({ total: list.length, initial: initialCount, step: 10, enabled: inView && loaded });
  const reveal = useReveal();
  const scrollRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollStartRef = useRef(0);
  const dragDistanceRef = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    isDraggingRef.current = true;
    startXRef.current = e.pageX - scrollRef.current.offsetLeft;
    scrollStartRef.current = scrollRef.current.scrollLeft;
    dragDistanceRef.current = 0;
    scrollRef.current.style.cursor = 'grabbing';
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    dragDistanceRef.current = Math.abs(x - startXRef.current);
    scrollRef.current.scrollLeft = scrollStartRef.current - (x - startXRef.current) * 2;
  };
  const handleMouseUp = () => {
    isDraggingRef.current = false;
    if (scrollRef.current) scrollRef.current.style.cursor = 'grab';
  };

  if (loaded && list.length === 0 && !emptyState) return null;

  // De qual oráculo veio o título (só nas listas Para Você).
  const forYouOracle = (movie: Movie) => {
    if (meta !== 'forYou') return undefined;
    const info = forYouInfo?.[movieKey(movie)];
    return info?.oracle ? ORACLE_BY_ID[info.oracle] : undefined;
  };

  const metaLine = (movie: Movie) => {
    if (meta === 'release') {
      const date = parseLocalDate(movie.release_date);
      return date ? date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' }) : null;
    }
    if (meta === 'score' && movie.vote_average) {
      return (
        <span className="inline-flex items-center gap-1">
          <Star className="w-3 h-3 fill-amber-300 text-amber-300" aria-hidden />
          {movie.vote_average.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        </span>
      );
    }
    return movie.release_date?.slice(0, 4) ?? null;
  };

  return (
    <section ref={sectionRef} id={anchorId} className="border-t border-white/[0.07] pt-6 pb-4 sm:pt-8 sm:pb-6 scroll-mt-16">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 style={{ ...PIXEL, color: PAPER }} className="text-2xl sm:text-3xl leading-tight">{title}</h2>
          {subtitle && <p className="mt-1 text-sm leading-snug" style={{ color: MIST }}>{subtitle}</p>}
        </div>
        {list.length > 0 && (
          <button
            onClick={onViewAll}
            className="shrink-0 px-4 py-2 rounded-lg text-sm font-medium border border-white/15 hover:border-white/35 hover:bg-white/5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
            style={{ color: PAPER }}
          >
            {t('common.view_all')}
          </button>
        )}
      </div>

      {!loaded ? (
        <div className="mt-1 pt-3 overflow-hidden" aria-busy="true">
          <ol className="flex gap-4 px-5 sm:px-8 xl:px-[max(2rem,calc((100vw-72rem)/2+2rem))] pb-2">
            {[...Array(initialCount)].map((_, i) => <ShelfSkeletonTile key={i} />)}
          </ol>
        </div>
      ) : list.length === 0 ? (
        <div className="mx-auto max-w-6xl px-5 sm:px-8 mt-6">{emptyState}</div>
      ) : (
        <div
          ref={scrollRef}
          className="mt-1 pt-3 overflow-x-auto cursor-grab select-none"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
        >
          {/* A faixa rola de ponta a ponta da tela; o recuo lateral acompanha
              a margem do conteúdo, então dá pra ver que tem mais. O pt-3 do
              container dá espaço pro pôster subir no hover/toque sem ser
              cortado (overflow-x:auto também recorta na vertical). */}
          <ol className="flex gap-4 px-5 sm:px-8 xl:px-[max(2rem,calc((100vw-72rem)/2+2rem))] pb-2">
            {list.slice(0, count).map((movie, index) => (
              <li key={movieKey(movie)} ref={reveal} className={`reveal-tile shrink-0 ${TILE_WIDTH}`}>
                <button
                  onClick={() => { if (dragDistanceRef.current > 5) return; onMovieClick(movie); }}
                  // 18/11/2026 (otimização): "passar por cima" só com mouse; no toque o
                  // pointerdown já adianta (antes os dois disparavam a cada toque).
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') prefetchMovie(movie.id, asMediaType(movie.media_type)); }}
                  onPointerDown={() => prefetchMovie(movie.id, asMediaType(movie.media_type))}
                  className="group block w-full text-left rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
                >
                  <div
                    className="relative isolate aspect-[2/3] rounded-xl overflow-hidden ring-1 ring-white/10 shadow-xl transition-transform duration-200 group-hover:-translate-y-1"
                    style={{
                      background: VELVET,
                      boxShadow: forYouOracle(movie) ? `0 18px 30px -18px ${forYouOracle(movie)!.color}` : undefined,
                    }}
                  >
                    {/* 19/11/2026 (Reborn, onda 2b): o tamanho do TMDB sai da largura do ladrilho (até 148 px) × a densidade da tela */}
                    <EquippedCover id={movie.id} type={movie.media_type}>
                      <PosterImage path={movie.poster_path} width={148} alt={movie.title} className="absolute inset-0 w-full h-full object-cover" />
                    </EquippedCover>
                    {meta === 'rank' && (
                      <span
                        style={{ ...PIXEL, background: 'rgba(18,13,34,0.82)', color: PAPER }}
                        className="absolute bottom-2 left-2 min-w-[1.9rem] text-center px-1.5 py-0.5 rounded-md text-sm ring-1 ring-white/15"
                      >
                        {index + 1}
                      </span>
                    )}
                    {/* 14/11/2026: a nota prevista saiu do selo com número e virou o Fio
                        do Destino, na base da capa. A barra na cor do oráculo, que
                        ficava ali, saiu: duas linhas no pé se confundiam, e o oráculo
                        continua no retrato com o contorno na cor dele e na sombra. */}
                    {meta === 'forYou' && typeof forYouInfo?.[movieKey(movie)]?.predicted === 'number' && (
                      <FateThread rating={forYouInfo[movieKey(movie)].predicted as number} runKey={movieKey(movie)} />
                    )}
                    {(() => {
                      const oracle = forYouOracle(movie);
                      if (!oracle) return null;
                      const info = forYouInfo?.[movieKey(movie)];
                      const mood = info?.moodKey ? MOOD_BY_KEY[info.moodKey] : undefined;
                      const curated = `${t('events.curatedBy', { name: oracle.name })}${mood ? ` · ${t(mood.labelKey)}` : ''}`;
                      return (
                        <>
                          <img
                            src={oracle.avatar}
                            alt=""
                            width={22}
                            height={22}
                            loading="lazy"
                            decoding="async"
                            title={curated}
                            className="absolute bottom-3 left-1.5 w-[22px] h-[22px] rounded-full object-cover"
                            style={{ boxShadow: `0 0 0 2px ${oracle.color}` }}
                          />
                          <span className="sr-only">{curated}</span>
                        </>
                      );
                    })()}
                    {badge?.(movie)}
                    <FloatingFriendBubbles
                      movieId={movie.id}
                      mediaType={movie.media_type || 'movie'}
                      friends={friendActivity[movieKey(movie)] ?? []}
                    />
                  </div>
                  <p className={`mt-2.5 text-sm font-medium ${POSTER_TITLE}`} style={{ color: PAPER }} title={movie.title}>
                    {movie.title}
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: MIST }}>{metaLine(movie)}</p>
                </button>
              </li>
            ))}
            {hasMore && <li ref={endRef} aria-hidden className="shrink-0 w-px" />}
          </ol>
        </div>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

// Cada lista só existe depois de buscada (undefined = ainda não).
interface ShelfData {
  trending?: Movie[];
  comingSoon?: Movie[];
  bestOfYear?: Movie[];
}
type ShelfKey = keyof ShelfData;

const SHELF_FETCHERS: Record<ShelfKey, () => Promise<Movie[]>> = {
  trending: getTrending,
  comingSoon: getComingSoon,
  bestOfYear: getBestOfYear,
};

const Home = () => {
  const { session } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const userId = session?.user?.id;
  // 19/11/2026 (Reborn, onda 2b): as pesadas da Home (Jackpot, estúdio, stories,
  // pôquer) num pedido só — ver lib/homeBoot.ts. Ao abrir o app elas já saíram
  // junto com o login; aqui é para quando se volta à Home vindo de outra página.
  useHomeBoot(userId);

  const [shelves, setShelves] = useState<ShelfData>({});
  const [panelsReady, setPanelsReady] = useState(false);
  const [readyTimeout, setReadyTimeout] = useState(false);
  const [guestTrendingMovies, setGuestTrendingMovies] = useState<Movie[]>([]);
  const [guestLoadingTrending, setGuestLoadingTrending] = useState(false);
  // 19/11/2026 (Reborn, onda 2b): o nome vem da leitura única do próprio perfil
  // (src/lib/data); antes a Home lia public_profiles(username) a cada montagem.
  const username = useMyProfile().data?.username || '';
  const [allMoviesModal, setAllMoviesModal] = useState<{ isOpen: boolean; title: string; movies: Movie[] }>({ isOpen: false, title: '', movies: [] });
  // Filmes e Séries Para Você: buscadas quando chegam perto da tela (o banco
  // guarda o resultado; o primeiro cálculo do dia pode levar ~1s).
  const [forYouMovies, setForYouMovies] = useState<ForYouShelf | undefined>(undefined);
  const [forYouSeries, setForYouSeries] = useState<ForYouShelf | undefined>(undefined);

  // 28/11/2026: a Lista de Natal. Pedido do Bruno: a lista de filmes do painel
  // de Natal "vai ser transportada como uma lista extra e por primeiro, acima
  // de popular agora". Só existe com o Natal no ar (ou no ensaio do diretor).
  // 01/12/2026: o Halloween entrou no mesmo padrão ("Atualize o modal de
  // halloween seguindo o novo padrão que você consolidou para o evento de
  // natal"): a Lista de Halloween ocupa o mesmo lugar em outubro.
  const { event: seasonal, theme: seasonalTheme } = useSeasonalEvent();
  // (só para quem tem conta: o visitante vê outra home e não busca a lista)
  const festa = session && (seasonal?.id === 'christmas' || seasonal?.id === 'halloween') ? seasonal : null;
  const festaList = useSeasonalList(festa);
  const festaInfo = useMemo(() => {
    const info: Record<string, ShelfInfo> = {};
    (festa?.items ?? []).forEach((item) => {
      // quem já avaliou ou guardou o filme vê o selo no lugar da nota prevista
      const predicted = festaList.own.has(item.id) ? null : (festaList.predictions[item.id] ?? null);
      info[`movie:${item.id}`] = { predicted: typeof predicted === 'number' ? predicted : null, oracle: item.oracle, moodKey: '' };
    });
    return info;
  }, [festa, festaList.own, festaList.predictions]);
  // filmes da lista que já contaram para alguma missão deste Natal
  const festaCounted = useMemo(() => {
    const kinds = new Set((festa?.steps ?? []).map((step) => step.kind));
    return new Set<number>([...kinds].flatMap((kind) => festa?.actions[kind] ?? []));
  }, [festa]);
  const festaBadge = useCallback(
    (movie: Movie) => {
      const mine = festaList.own.get(movie.id);
      const accent = seasonalTheme?.accent ?? '#E5484D';
      return (
        <>
          {typeof mine === 'number' ? (
            <span
              className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 pl-1 pr-1.5 py-0.5 rounded-full text-xs font-semibold shadow-lg"
              style={{ background: PAPER, color: INK }}
              title={t('home.desk.yourRating')}
            >
              <Star className="w-3 h-3 fill-current" aria-hidden />
              <span className="sr-only">{t('home.desk.yourRating')}:</span>
              {mine}
            </span>
          ) : (
            mine === null && (
              <span className="absolute top-1.5 left-1.5 grid place-items-center w-6 h-6 rounded-full bg-sky-500/95 text-white shadow-lg" title={t('home.desk.inWatchlist')}>
                <Bookmark className="w-3.5 h-3.5 fill-current" aria-hidden />
                <span className="sr-only">{t('home.desk.inWatchlist')}</span>
              </span>
            )
          )}
          {festaCounted.has(movie.id) && (
            <span className="absolute top-1.5 right-1.5 grid place-items-center w-6 h-6 rounded-full shadow-lg" style={{ background: accent, color: '#fff' }} title={t('events.counted')}>
              <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden />
              <span className="sr-only">{t('events.counted')}</span>
            </span>
          )}
        </>
      );
    },
    [festaList.own, festaCounted, seasonalTheme, t],
  );

  // Rede de segurança: se o topo demorar demais, a página abre mesmo assim
  // (cada bloco tem o próprio esqueleto de carregamento).
  useEffect(() => {
    if (!userId) return;
    const id = setTimeout(() => setReadyTimeout(true), 6000);
    return () => clearTimeout(id);
  }, [userId]);

  // 18/11/2026 (Reborn, pacote): avisa que a primeira tela útil está pronta (a
  // saudação, para quem tem conta; a vitrine, para o visitante). No app é este
  // aviso que tira a tela de abertura; no site, é depois dele que o service
  // worker é registrado (lib/firstScreen.ts).
  const { loading: authLoading } = useAuth();
  const firstScreenReady = !authLoading && (session ? panelsReady || readyTimeout : true);
  useEffect(() => {
    if (firstScreenReady) markFirstScreen();
  }, [firstScreenReady]);

  const fetchGuestTrending = async () => {
    try {
      setGuestLoadingTrending(true);
      const trending = await getTrending();
      setGuestTrendingMovies(trending);
      trending.slice(0, 5).forEach((m) => prefetchMovie(m.id, 'movie'));
    } catch (err) {
      console.error('Error fetching guest trending:', err);
    } finally {
      setGuestLoadingTrending(false);
    }
  };

  // Uma lista da home é buscada uma vez, quando a prateleira dela chega
  // perto da tela.
  const requestedRef = useRef<Set<string>>(new Set());
  const loadShelf = useCallback((key: ShelfKey) => {
    if (requestedRef.current.has(key)) return;
    requestedRef.current.add(key);
    SHELF_FETCHERS[key]()
      .then((movies) => setShelves((prev) => ({ ...prev, [key]: movies })))
      .catch((error) => {
        console.error(`Home: ${key} error`, error);
        setShelves((prev) => ({ ...prev, [key]: [] }));
      });
  }, []);
  const loadTrending = useCallback(() => loadShelf('trending'), [loadShelf]);
  const loadComingSoon = useCallback(() => loadShelf('comingSoon'), [loadShelf]);
  const loadBestOfYear = useCallback(() => loadShelf('bestOfYear'), [loadShelf]);

  const loadForYou = useCallback((mediaType: 'movie' | 'tv') => {
    const key = `forYou:${mediaType}`;
    if (requestedRef.current.has(key)) return;
    requestedRef.current.add(key);
    const set = mediaType === 'movie' ? setForYouMovies : setForYouSeries;
    getForYouShelf(mediaType, 20)
      .then(set)
      .catch((error) => {
        console.error(`Home: for-you ${mediaType} error`, error);
        set(EMPTY_FOR_YOU);
      });
  }, []);
  const loadForYouMovies = useCallback(() => loadForYou('movie'), [loadForYou]);
  const loadForYouSeries = useCallback(() => loadForYou('tv'), [loadForYou]);

  useEffect(() => {
    requestedRef.current = new Set();
    setShelves({});
    setForYouMovies(undefined);
    setForYouSeries(undefined);
    if (userId) {
      // 18/11/2026 (otimização): as três listas são pedidas já na montagem, junto
      // com os painéis do topo. Antes as prateleiras ficavam escondidas até os
      // painéis responderem e só então pediam as listas (uma ida a mais na
      // abertura). Os pôsteres continuam entrando só quando a prateleira aparece,
      // e as listas vêm da memória por 30 min (lib/tmdb.ts).
      loadShelf('trending');
      loadShelf('comingSoon');
      loadShelf('bestOfYear');
    } else {
      fetchGuestTrending();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const allShelfMovies = useMemo(
    () => [
      ...(festaList.movies ?? []),
      ...(forYouMovies?.movies ?? []),
      ...(forYouSeries?.movies ?? []),
      ...(shelves.trending ?? []),
      ...(shelves.comingSoon ?? []),
      ...(shelves.bestOfYear ?? []),
    ],
    [shelves, forYouMovies, forYouSeries, festaList.movies]
  );
  const friendActivity = useFriendActivity(userId, allShelfMovies);

  // Abre o menu na hora com o cartão leve e troca pelos detalhes completos
  // quando chegam. Visitante: o menu é só de leitura e "adicionar" leva ao
  // cadastro. Logado: ao fechar, a nota pode ter avançado o evento sazonal
  // (tags, progresso).
  const loggedIn = !!session;
  const handleMovieClick = useCallback(
    async (movie: Movie) => {
      const mark = openTitle(movie, loggedIn ? { onClose: requestSeasonalRefresh } : { isOtherUserProfile: true, onAddToLibrary: () => navigate('/auth') });
      try {
        updateTitle(mark, await getOrFetchDetails(movie.id, movie.media_type || 'movie'));
      } catch (error) {
        console.error('Error fetching movie details:', error);
      }
    },
    [loggedIn, navigate],
  );

  const handlePanelsReady = useCallback(() => setPanelsReady(true), []);
  const handleAddToLibrary = () => {};

  if (!session) {
    return (
      <>
        <GuestLanding
          movies={guestTrendingMovies}
          loading={guestLoadingTrending}
          onMovieClick={handleMovieClick}
          onMovieHover={(movie) => prefetchMovie(movie.id, movie.media_type || 'movie')}
          onViewAll={() => setAllMoviesModal({ isOpen: true, title: t('guestHome.trendingTitle'), movies: guestTrendingMovies })}
        />


        <AllMoviesModal
          isOpen={allMoviesModal.isOpen}
          onClose={() => setAllMoviesModal({ isOpen: false, title: '', movies: [] })}
          title={allMoviesModal.title}
          movies={allMoviesModal.movies}
          rating={null}
          onAddToLibrary={() => navigate('/auth')}
        />
      </>
    );
  }

  // A página abre com o topo pronto; as listas de baixo vêm conforme a
  // pessoa desce (cada uma com a própria faixa de esqueletos).
  const pageReady = panelsReady || readyTimeout;
  // "Ver todos" de Filmes/Séries Para Você abre o Acervo dos oráculos —
  // é lá que estão as prateleiras inteiras —, no oráculo que mais aparece na
  // lista de hoje e já em Filmes ou em Séries. 05/11/2026: antes abria a
  // Biblioteca dos Oráculos, substituída pela Mesa e pelo Acervo; sem humor
  // na URL, o Acervo abre no humor mais forte da pessoa.
  const openOracleLibrary = (shelf: ForYouShelf | undefined, mediaType: 'movie' | 'tv') => {
    const counts = new Map<string, number>();
    Object.values(shelf?.info ?? {}).forEach((info) => counts.set(info.oracle, (counts.get(info.oracle) ?? 0) + 1));
    const oracle = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'bogart';
    navigate(`/oracle/acervo?oracle=${oracle}&type=${mediaType}`);
  };
  const openAll = (title: string, movies: Movie[]) => setAllMoviesModal({ isOpen: true, title, movies });

  return (
    <>
      {!pageReady && <GlassLoader fullPage size="lg" label={t('common.loading')} />}

      {/* O conteúdo já monta escondido pra buscar o topo em paralelo com o
          carregador; as listas de baixo só são buscadas quando ficam
          visíveis e chegam perto da tela. */}
      <div className={pageReady ? 'relative min-h-[calc(100vh-3.5rem)] overflow-x-hidden pb-6' : 'hidden'}>
        {userId && (
          <HomeUserPanels
            userId={userId}
            username={username}
            visible={pageReady}
            onReady={handlePanelsReady}
            onMovieClick={handleMovieClick}
          />
        )}

        {festa && (
          <Shelf
            anchorId={EVENT_LIST_ANCHOR[festa.id]}
            title={t(`home.${festa.id}List`)}
            subtitle={t(`home.${festa.id}ListSubtitle`)}
            movies={festaList.movies ?? undefined}
            meta="forYou"
            forYouInfo={festaInfo}
            badge={festaBadge}
            friendActivity={friendActivity}
            onMovieClick={handleMovieClick}
            onViewAll={() => openAll(t(`home.${festa.id}List`), festaList.movies ?? [])}
          />
        )}
        <Shelf
          title={t('home.popularNow')}
          movies={shelves.trending}
          onNearView={loadTrending}
          meta="rank"
          friendActivity={friendActivity}
          onMovieClick={handleMovieClick}
          onViewAll={() => openAll(t('home.popularNow'), shelves.trending ?? [])}
        />
        <Shelf
          title={t('home.comingSoon')}
          movies={shelves.comingSoon}
          onNearView={loadComingSoon}
          meta="release"
          friendActivity={friendActivity}
          onMovieClick={handleMovieClick}
          onViewAll={() => openAll(t('home.comingSoon'), shelves.comingSoon ?? [])}
        />
        <Shelf
          title={t('home.bestOfYear')}
          movies={shelves.bestOfYear}
          onNearView={loadBestOfYear}
          meta="score"
          friendActivity={friendActivity}
          onMovieClick={handleMovieClick}
          onViewAll={() => openAll(t('home.bestOfYear'), shelves.bestOfYear ?? [])}
        />
        {/* Para você: some quando não há nada (ninguém avaliado ainda, ou
            tudo das prateleiras favoritas já está na biblioteca). A
            explicação aparece só na primeira das duas listas. */}
        <Shelf
          title={t('home.forYouMovies')}
          subtitle={t('home.forYouSubtitle')}
          movies={forYouMovies?.movies}
          onNearView={loadForYouMovies}
          meta="forYou"
          forYouInfo={forYouMovies?.info}
          friendActivity={friendActivity}
          onMovieClick={handleMovieClick}
          onViewAll={() => openOracleLibrary(forYouMovies, 'movie')}
        />
        <Shelf
          title={t('home.forYouSeries')}
          subtitle={forYouMovies && forYouMovies.movies.length === 0 ? t('home.forYouSubtitle') : undefined}
          movies={forYouSeries?.movies}
          onNearView={loadForYouSeries}
          meta="forYou"
          forYouInfo={forYouSeries?.info}
          friendActivity={friendActivity}
          onMovieClick={handleMovieClick}
          onViewAll={() => openOracleLibrary(forYouSeries, 'tv')}
        />
      </div>

      <AllMoviesModal
        isOpen={allMoviesModal.isOpen}
        onClose={() => setAllMoviesModal({ isOpen: false, title: '', movies: [] })}
        title={allMoviesModal.title}
        movies={allMoviesModal.movies}
        rating={null}
        onAddToLibrary={handleAddToLibrary}
      />
    </>
  );
};

export default Home;