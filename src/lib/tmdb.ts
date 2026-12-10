import { useDebounce } from 'use-debounce';
import { supabase, supabaseUrl, supabaseAnonKey } from './supabase';
import { cache, CACHE_KEYS, CACHE_TTL } from './cache';
import { Q, fetchCached } from './data';
import { on } from './bus';
import i18n from '../i18n';

// Secure proxy endpoint
const PROXY_URL = `${supabaseUrl}/functions/v1/tmdb-proxy`;

// Get current language for TMDB requests
export function getCurrentLanguage(): string {
  const lang = i18n.language || 'en';
  // TMDB expects language codes like 'pt-BR' or 'en-US'
  return lang === 'pt' ? 'pt-BR' : 'en-US';
}

// Quem chama o tmdb-proxy se identifica com a sessão (o limite de pedidos
// por hora é por conta); sem conta, com a chave pública (o limite é por IP).
async function proxyAuthHeader(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) return `Bearer ${token}`;
  } catch {
    // sem sessão legível: segue como visitante
  }
  return `Bearer ${supabaseAnonKey}`;
}

// Pedido ao TMDB pelo tmdb-proxy (o proxy só aceita listas, busca, trailers,
// pessoas e o "find" do IMDb — e guarda as listas no banco). Põe o idioma
// do site quando o endpoint não traz um.
export async function tmdbFetch(endpoint: string): Promise<any> {
  const hasLanguage = endpoint.includes('language=');
  let finalEndpoint = endpoint;

  if (!hasLanguage) {
    const language = getCurrentLanguage();
    const separator = endpoint.includes('?') ? '&' : '?';
    finalEndpoint = `${endpoint}${separator}language=${language}`;
  }

  const url = `${PROXY_URL}?endpoint=${encodeURIComponent(finalEndpoint)}`;

  const response = await fetch(url, {
    headers: {
      Authorization: await proxyAuthHeader(),
    },
  });

  if (!response.ok) {
    throw new Error(`TMDB request failed: ${response.statusText}`);
  }

  return response.json();
}

// ---------- Títulos no banco (cache-title) ----------
//
// Desde 12/10/2026 o site não grava mais no movie_cache: quem grava e
// atualiza é a função cache-title, que recebe só o id e o tipo e busca no
// TMDB ela mesma (ver o doc "Base de filmes" do Project).
//   • título que falta: cacheTitles busca e devolve a linha nova;
//   • título vencido (isTitleStale): a tela usa o que está no banco e pede
//     a atualização em segundo plano (revalidateTitle).

export type TitleType = 'movie' | 'tv';
export interface TitleKey {
  id: number;
  media_type: TitleType;
}

const titleKey = (ref: TitleKey) => `${ref.media_type}:${ref.id}`;
const CACHE_TITLE_BATCH = 25;

// Linhas do movie_cache (todas as colunas), por "tipo:id". O que o TMDB não
// tem, ou o que passou do limite de pedidos, simplesmente não vem.
export async function cacheTitles(refs: TitleKey[], options: { fresh?: boolean } = {}): Promise<Map<string, any>> {
  const rows = new Map<string, any>();
  const unique = Array.from(new Map(refs.filter((r) => r && r.id > 0).map((r) => [titleKey(r), r])).values());
  for (let i = 0; i < unique.length; i += CACHE_TITLE_BATCH) {
    const chunk = unique.slice(i, i + CACHE_TITLE_BATCH);
    try {
      const { data, error } = await supabase.functions.invoke('cache-title', {
        body: { titles: chunk.map((r) => ({ id: r.id, type: r.media_type })), fresh: options.fresh === true },
      });
      if (error) throw error;
      ((data?.titles as any[]) || []).forEach((row) => {
        rows.set(`${row.media_type}:${row.tmdb_id}`, row);
        cache.invalidatePattern(CACHE_KEYS.MOVIE_DETAILS(row.tmdb_id, row.media_type));
      });
    } catch (error) {
      console.error('cacheTitles error:', error);
    }
  }
  return rows;
}

// Prazo de validade de um título no banco — o mesmo da cache-title e de
// title_refresh_days (7 dias para lançamentos e séries no ar, 90 para o
// resto; incompleto vence na hora).
const ONGOING_TV = ['Returning Series', 'In Production', 'Planned', 'Pilot'];
export function isTitleStale(row: any): boolean {
  if (!row) return true;
  if (row.media_type === 'movie' && row.budget === null) return true;
  if (row.media_type === 'tv' && (row.number_of_seasons || 0) > 0 && !(Array.isArray(row.seasons_data) && row.seasons_data.length > 0)) return true;
  let days = 90;
  if (row.media_type === 'tv' && (row.in_production || ONGOING_TV.includes(row.status))) days = 7;
  else if (row.media_type === 'movie' && !row.release_date) days = 30;
  else if (row.media_type === 'movie' && new Date(`${row.release_date}T00:00:00Z`).getTime() > Date.now() - 120 * 86400000) days = 7;
  const at = new Date(row.refreshed_at || row.updated_at || row.cached_at || 0).getTime();
  return at + days * 86400000 <= Date.now();
}

// Pede a atualização de um título vencido sem esperar (uma vez por sessão).
const revalidated = new Set<string>();
export function revalidateTitle(ref: TitleKey) {
  const key = titleKey(ref);
  if (revalidated.has(key)) return;
  revalidated.add(key);
  cacheTitles([ref]).catch(() => undefined);
}

export interface Genre {
  id: number;
  name: string;
}

export interface Cast {
  id: number;
  name: string;
  character: string;
  // Só vem quando o título foi buscado direto no TMDB; a foto de verdade
  // sai da tabela people (lib/castPhotos.ts).
  profile_path?: string | null;
}

export interface StreamingProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

export interface WatchProviders {
  link?: string;
  flatrate?: StreamingProvider[];
  rent?: StreamingProvider[];
  buy?: StreamingProvider[];
}

export interface Movie {
  id: number;
  title: string;
  name?: string;
  poster_path: string;
  overview: string;
  release_date: string;
  first_air_date?: string;
  vote_average: number;
  vote_count?: number;
  runtime: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  // status vem direto do TMDB ("Ended", "Canceled", "Returning Series",
  // "In Production", "Planned"). in_production é o indicador mais
  // direto de "ainda vai ter mais episódios" — usado pra decidir a cor
  // da barra de progresso quando uma série está 100% assistida: roxo se
  // ainda está no ar, rosa se já terminou por completo.
  status?: string;
  in_production?: boolean;
  episode_run_time?: number | number[];
  // Orçamento em dólares (TMDB). 0 = não divulgado; ausente = ainda não
  // buscado (o menu do filme busca e grava no movie_cache).
  budget?: number | null;
  genres: Genre[];
  userRating?: number | null;
  popularity?: number;
  ratedByUsername?: string;
  media_type?: 'movie' | 'tv';
  credits?: {
    cast: Cast[];
    crew: Array<{
      id: number;
      name: string;
      job: string;
    }>;
  };
  watchProviders?: WatchProviders;
  production_countries?: Array<{
    iso_3166_1: string;
    name: string;
  }>;
  origin_country?: string[];
}

export const findByImdbId = async (imdbId: string): Promise<{ id: number; media_type: 'movie' | 'tv' } | null> => {
  try {
    const data = await tmdbFetch(`/find/${imdbId}?external_source=imdb_id&language=en-US`);
    if (data.movie_results?.length > 0) {
      return { id: data.movie_results[0].id, media_type: 'movie' };
    }
    if (data.tv_results?.length > 0) {
      return { id: data.tv_results[0].id, media_type: 'tv' };
    }
    return null;
  } catch {
    return null;
  }
};

// 18/11/2026 (otimização): as listas da Home (Popular agora, Em breve,
// Melhores do ano) ficam guardadas. Antes, cada volta à Home pedia tudo de
// novo ao tmdb-proxy (7 pedidos, medido na prévia de rede), embora o proxy
// guarde as mesmas listas por 6 a 12 h.
// Reborn, onda 2a: o guarda deixou de ser um Map deste arquivo (30 min, só na
// aba) e passou para a camada de dados (src/lib/data, chave ['tmdb','list',
// nome, idioma]): vale 3 h e fica no aparelho, então reabrir o app dentro do
// prazo não vai ao tmdb-proxy (4 pedidos a menos por abertura, medido). Como
// antes: pedidos simultâneos esperam o mesmo, erro não fica guardado, e quem
// recebe leva uma cópia da lista (pode recortar ou ordenar sem mexer na guardada).
function memoList(name: string, load: () => Promise<Movie[]>): Promise<Movie[]> {
  return fetchCached(Q.tmdbList(name, getCurrentLanguage()), load).then((movies) => movies.slice());
}

export const getTrending = (): Promise<Movie[]> =>
  memoList('trending', async () => {
    const data = await tmdbFetch('/trending/movie/week');
    return data.results;
  });

async function loadComingSoon(): Promise<Movie[]> {
  const data = await tmdbFetch('/movie/upcoming?region=US');
  // O endpoint /movie/upcoming do TMDB às vezes inclui filmes antigos
  // que tiveram um relançamento nos cinemas (restauração 4K, reprise
  // comemorativa etc.) — o endpoint reage a essa nova exibição, mas o
  // campo release_date de cada resultado continua sendo a data de
  // lançamento ORIGINAL do filme (ex.: "Os Demônios", de 1971, voltou
  // aos cinemas em 2026 numa versão restaurada e apareceu aqui com
  // release_date="1971-07-16"). Filtrando por essa mesma data, exclui
  // esses casos sem depender de nenhuma lista/exceção manual. Margem de
  // 1 dia pra trás cobre lançamentos de "hoje" que já passaram algumas
  // horas dependendo do fuso horário de quem está usando o app.
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 1);
  return (data.results as Movie[]).filter((movie) => {
    if (!movie.release_date) return false;
    const releaseDate = new Date(movie.release_date);
    return !isNaN(releaseDate.getTime()) && releaseDate >= cutoff;
  });
}

export const getComingSoon = (): Promise<Movie[]> => memoList('comingSoon', loadComingSoon);

export const getTopRatedGems = async (): Promise<Movie[]> => {
  const data = await tmdbFetch('/discover/movie?sort_by=vote_average.desc&vote_count.gte=5000&vote_average.gte=8');
  return data.results;
};

// "Melhores do Ano" — o TMDB não tem um endpoint dedicado pra isso
// (/movie/top_rated não filtra por período, mistura clássicos de todos
// os tempos). Em vez de usar o ano civil atual (que ficaria vazio todo
// 1º de janeiro, até os primeiros lançamentos do ano acumularem votos),
// usa uma janela móvel dos últimos 365 dias — sempre tem conteúdo, e
// ainda captura bem a intenção de "os melhores lançamentos recentes".
// vote_count.gte mais baixo que o de getTopRatedGems (150 em vez de
// 5000) porque filmes recentes tiveram bem menos tempo pra acumular
// votos que os "de todos os tempos".
// "Melhores do Ano" — o TMDB não tem um endpoint dedicado pra isso
// (/movie/top_rated não filtra por período, mistura clássicos de todos
// os tempos). Em vez de usar o ano civil atual (que ficaria vazio todo
// 1º de janeiro, até os primeiros lançamentos do ano acumularem votos),
// usa uma janela móvel dos últimos 365 dias — sempre tem conteúdo, e
// ainda captura bem a intenção de "os melhores lançamentos recentes".
//
// Um corte simples por "vote_count.gte=X" é tudo-ou-nada: um filme com
// poucos votos mas MUITO entusiasmados (ex: 254 votos, nota 8.9 — um
// grupo pequeno de fãs avaliando alto) passa direto com a nota bruta,
// distorcendo o ranking. A correção correta é a MÉDIA BAYESIANA
// PONDERADA — a mesma técnica que o próprio IMDb usa no ranking Top 250
// deles — que "puxa" a nota de filmes com poucos votos na direção da
// média geral do conjunto, proporcionalmente à quantidade de votos que
// eles têm, em vez de simplesmente excluir ou aceitar a nota bruta.
//
// weighted = (v/(v+m)) * R + (m/(v+m)) * C
//   v = votos do filme, R = nota do filme
//   m = limiar de confiança (quantos votos até a nota "pesar" sozinha)
//   C = média geral do conjunto de candidatos
const BEST_OF_YEAR_CONFIDENCE_THRESHOLD = 300;

async function loadBestOfYear(): Promise<Movie[]> {
  const today = new Date();
  const oneYearAgo = new Date();
  oneYearAgo.setDate(today.getDate() - 365);
  const formatDate = (d: Date) => d.toISOString().split('T')[0];
  const dateParams = `primary_release_date.gte=${formatDate(oneYearAgo)}&primary_release_date.lte=${formatDate(today)}`;

  // Corte rígido de 400 votos — o teste real mostrou que só a ponderação
  // bayesiana não bastava: filmes com poucos votos continuavam
  // aparecendo, só reordenados pra baixo, não removidos de fato. 400 é
  // o piso mínimo pra sequer entrar no pool de candidatos; a ponderação
  // abaixo continua refinando a ordem entre os que passam desse corte
  // (um filme com 400 votos ainda pesa menos que um com 10 mil).
  // 18/11/2026 (otimização): 2 páginas (40 candidatos) em vez de 5 (100) para
  // mostrar 20: eram 5 idas ao tmdb-proxy (e 5 preflights) a cada Home.
  const pages = await Promise.all(
    [1, 2].map((page) =>
      tmdbFetch(`/discover/movie?sort_by=vote_average.desc&vote_count.gte=400&${dateParams}&page=${page}`)
    )
  );
  const candidates: Movie[] = pages.flatMap((p) => p.results || []);
  if (candidates.length === 0) return [];

  const meanRating =
    candidates.reduce((sum, m) => sum + (m.vote_average || 0), 0) / candidates.length;
  const m = BEST_OF_YEAR_CONFIDENCE_THRESHOLD;

  const weighted = candidates
    .map((movie) => {
      const v = movie.vote_count || 0;
      const r = movie.vote_average || 0;
      const weightedRating = (v / (v + m)) * r + (m / (v + m)) * meanRating;
      return { movie, weightedRating };
    })
    .sort((a, b) => b.weightedRating - a.weightedRating);

  return weighted.slice(0, 20).map((w) => w.movie);
}

export const getBestOfYear = (): Promise<Movie[]> => memoList('bestOfYear', loadBestOfYear);

export const getHiddenIndies = async (): Promise<Movie[]> => {
  const data = await tmdbFetch('/discover/movie?sort_by=popularity.asc&popularity.lte=10&vote_count.gte=50&with_original_language=en');
  return data.results;
};

export const searchMovies = async (query: string): Promise<Movie[]> => {
  if (!query.trim()) return [];

  // Search both movies and TV shows
  const [movieData, tvData] = await Promise.all([
    tmdbFetch(`/search/movie?query=${encodeURIComponent(query)}&sort_by=popularity.desc`),
    tmdbFetch(`/search/tv?query=${encodeURIComponent(query)}&sort_by=popularity.desc`)
  ]);

  // Normalize TV shows to match Movie interface
  const movies = movieData.results.map((movie: any) => ({
    ...movie,
    media_type: 'movie' as const
  }));

  const tvShows = tvData.results.map((show: any) => ({
    ...show,
    id: show.id,
    title: show.name,
    release_date: show.first_air_date,
    media_type: 'tv' as const
  }));

  // Combine and sort by popularity
  const combined = [...movies, ...tvShows];
  return combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
};

export const getMovieDetails = async (movieId: number, mediaType: 'movie' | 'tv' = 'movie', useCache: boolean = true): Promise<Movie> => {
  const language = getCurrentLanguage();
  const cacheKey = `${CACHE_KEYS.MOVIE_DETAILS(movieId, mediaType)}:${language}`;
  const memCached = cache.get<Movie>(cacheKey);

  if (memCached) {
    return memCached;
  }

  // 1) O banco. Vencido: mostra assim mesmo e pede a atualização por trás.
  if (useCache) {
    const row = await getCachedRow(movieId, mediaType);
    if (row) {
      if (isTitleStale(row)) revalidateTitle({ id: movieId, media_type: mediaType });
      const dbCached = rowToMovie(row, language);
      cache.set(cacheKey, dbCached, CACHE_TTL.MOVIE_DETAILS);
      return dbCached;
    }

    // 2) Fora do banco: a cache-title busca no TMDB, grava e devolve.
    const fetched = (await cacheTitles([{ id: movieId, media_type: mediaType }])).get(`${mediaType}:${movieId}`);
    if (fetched) {
      const movie = rowToMovie(fetched, language);
      cache.set(cacheKey, movie, CACHE_TTL.MOVIE_DETAILS);
      return movie;
    }
  }

  // 3) Último recurso (função fora do ar ou limite de pedidos): TMDB ao vivo,
  // sem gravar.
  const endpoint = mediaType === 'tv' ? 'tv' : 'movie';
  const [movieDetails, providersData] = await Promise.all([
    tmdbFetch(`/${endpoint}/${movieId}?append_to_response=credits`),
    tmdbFetch(`/${endpoint}/${movieId}/watch/providers`),
  ]);

  // Normalize TV show data to match Movie interface
  if (mediaType === 'tv') {
    movieDetails.title = movieDetails.name;
    movieDetails.release_date = movieDetails.first_air_date;
    movieDetails.media_type = 'tv';
  } else {
    movieDetails.media_type = 'movie';
  }

  const providers = pickWatchProviders(providersData);
  if (providers) movieDetails.watchProviders = providers;

  cache.set(cacheKey, movieDetails, CACHE_TTL.MOVIE_DETAILS);
  return movieDetails;
};

// Só o que já está no banco (ou na memória), sem buscar nada no TMDB — para
// adiantar detalhes de uma lista (resultados da busca, pôster com o mouse em
// cima) sem gravar título que a pessoa talvez nem abra.
export async function getCachedMovieDetails(movieId: number, mediaType: 'movie' | 'tv' = 'movie'): Promise<Movie | null> {
  const language = getCurrentLanguage();
  const cacheKey = `${CACHE_KEYS.MOVIE_DETAILS(movieId, mediaType)}:${language}`;
  const memCached = cache.get<Movie>(cacheKey);
  if (memCached) return memCached;
  const row = await getCachedRow(movieId, mediaType);
  if (!row) return null;
  const movie = rowToMovie(row, language);
  cache.set(cacheKey, movie, CACHE_TTL.MOVIE_DETAILS);
  return movie;
}

async function readCachedRow(movieId: number, mediaType: 'movie' | 'tv'): Promise<any | null> {
  try {
    const { data, error } = await supabase
      .from('movie_cache')
      .select('*')
      .eq('tmdb_id', movieId)
      .eq('media_type', mediaType)
      .maybeSingle();
    if (error || !data) return null;
    return data;
  } catch (error) {
    console.error('Error fetching from cache:', error);
    return null;
  }
}

// A linha do título no movie_cache (ou null).
// 18/11/2026 (otimização): um pedido só por título enquanto ele está em voo.
// No toque, o pôster pré-carrega duas vezes (pointerenter + pointerdown) e o
// clique pede de novo: eram 3 leituras da linha inteira (com as temporadas,
// numa série) a cada abertura do título, medido na prévia de rede. Agora quem
// chega enquanto a leitura está em voo espera a mesma resposta.
const cachedRowInFlight = new Map<string, ReturnType<typeof readCachedRow>>();
function getCachedRow(movieId: number, mediaType: 'movie' | 'tv' = 'movie') {
  const key = `${mediaType}:${movieId}`;
  const inFlight = cachedRowInFlight.get(key);
  if (inFlight) return inFlight;
  const request = readCachedRow(movieId, mediaType).finally(() => cachedRowInFlight.delete(key));
  cachedRowInFlight.set(key, request);
  return request;
}

// Linha do movie_cache → Movie, no idioma do site.
export function rowToMovie(data: any, language: string = getCurrentLanguage()): Movie {
  const isPortuguese = language.startsWith('pt');

  // Parse genres to ensure correct format
  const rawGenres = isPortuguese && data.genres_pt ? data.genres_pt : data.genres_en;
  let parsedGenres: any[] = [];

  if (rawGenres) {
    // If genres is already an array of objects with id and name, use it
    if (Array.isArray(rawGenres) && rawGenres.length > 0) {
      if (typeof rawGenres[0] === 'object' && rawGenres[0].id && rawGenres[0].name) {
        parsedGenres = rawGenres;
      } else if (typeof rawGenres[0] === 'string') {
        // If it's an array of strings, convert to objects
        parsedGenres = rawGenres.map((name: string, index: number) => ({
          id: index,
          name: name
        }));
      }
    }
  }

  return {
    id: data.tmdb_id,
    title: isPortuguese && data.title_pt ? data.title_pt : data.title_en,
    poster_path: isPortuguese && data.poster_path_pt ? data.poster_path_pt : data.poster_path,
    backdrop_path: data.backdrop_path,
    overview: isPortuguese && data.overview_pt ? data.overview_pt : data.overview_en,
    release_date: data.release_date,
    vote_average: data.vote_average,
    vote_count: data.vote_count,
    runtime: data.runtime,
    number_of_seasons: data.number_of_seasons,
    number_of_episodes: data.number_of_episodes,
    status: data.status,
    in_production: data.in_production,
    episode_run_time: data.episode_run_time,
    origin_country: data.origin_country,
    budget: data.budget,
    media_type: data.media_type as 'movie' | 'tv',
    genres: parsedGenres,
    credits: {
      cast: data.cast_members || [],
      crew: data.director ? [{ id: data.director_id || 0, name: data.director, job: 'Director' }] : []
    },
    watchProviders: data.watch_providers,
    seasons: data.seasons_data,
    keywords: data.keywords || [],
    // 10/12/2026 (auditoria de gargalos): a classificação indicativa já vem na
    // linha; sem ela aqui, o cabeçalho do título fazia outra consulta ao
    // movie_cache a cada abertura (useTitleCertification).
    content_ratings: data.content_ratings,
  } as Movie;
}

// Onde assistir: Brasil (BR) ou, sem dados de lá, Estados Unidos (US). null
// quando o TMDB não respondeu (aí o cache guardado não é apagado); {} quando
// respondeu e não há serviço em nenhum dos dois.
export function pickWatchProviders(providersData: any): WatchProviders | null {
  if (!providersData || typeof providersData !== 'object' || !providersData.results) return null;
  const countryData = providersData.results.BR || providersData.results.US;
  if (!countryData) return {};
  const picked: WatchProviders = {};
  if (countryData.link) picked.link = countryData.link;
  if (countryData.flatrate) picked.flatrate = countryData.flatrate;
  if (countryData.rent) picked.rent = countryData.rent;
  if (countryData.buy) picked.buy = countryData.buy;
  return picked;
}

// Garante o título no movie_cache (buscado e gravado pela cache-title).
// Já no banco e dentro do prazo: nada é buscado no TMDB.
export async function ensureMovieCached(movieId: number, mediaType: 'movie' | 'tv'): Promise<void> {
  await cacheTitles([{ id: movieId, media_type: mediaType }]);
}

// Como ensureMovieCached, mas sem chamar a função quando o título já está no
// banco (uma consulta rápida antes). Usado antes de pôr na biblioteca.
export async function ensureMovieCachedIfMissing(movieId: number, mediaType: 'movie' | 'tv'): Promise<void> {
  const { data } = await supabase
    .from('movie_cache')
    .select('tmdb_id')
    .eq('tmdb_id', movieId)
    .eq('media_type', mediaType)
    .maybeSingle();
  if (!data) await ensureMovieCached(movieId, mediaType);
}

// Temporadas com episódios de uma série. Do banco; se a série estiver sem
// elas, a cache-title busca e grava antes de responder.
export async function getTVSeasons(showId: number): Promise<any[]> {
  const row = (await cacheTitles([{ id: showId, media_type: 'tv' }], { fresh: true })).get(`tv:${showId}`);
  return Array.isArray(row?.seasons_data) ? row.seasons_data : [];
}

// Helper to get multiple movies from cache efficiently
export interface MovieTrailer {
  key: string;
  site: string;
  name: string;
}

// Busca o trailer oficial de um filme (usado no duelo do Oráculo). Prioriza
// trailer oficial do YouTube; se não achar nenhum, retorna null (o chamador
// deve mostrar "trailer não disponível" — comum em filmes do oráculo Cypher,
// que é propositalmente obscuro/underground).
// options.skipDb (18/11/2026): quem já leu movie_cache.trailer e sabe que está
// vazio (o trailer da porta da Home) pula a releitura e vai direto ao TMDB.
export const getMovieTrailer = async (
  movieId: number,
  mediaType: 'movie' | 'tv' = 'movie',
  options: { skipDb?: boolean } = {}
): Promise<MovieTrailer | null> => {
  try {
    // O trailer escolhido fica no movie_cache desde 12/10/2026 ({} = o título
    // não tem). Título ainda sem essa informação: pergunta ao TMDB (o proxy
    // guarda a resposta por 14 dias).
    if (!options.skipDb) {
      const { data: row } = await supabase
        .from('movie_cache')
        .select('trailer')
        .eq('tmdb_id', movieId)
        .eq('media_type', mediaType)
        .maybeSingle();
      if (row?.trailer && typeof row.trailer === 'object') {
        return row.trailer.key ? { key: row.trailer.key, site: row.trailer.site || 'YouTube', name: row.trailer.name || '' } : null;
      }
    }

    const endpoint = mediaType === 'tv' ? 'tv' : 'movie';
    const data = await tmdbFetch(`/${endpoint}/${movieId}/videos?language=en-US`);
    const videos = data.results || [];

    const officialTrailer = videos.find(
      (v: any) => v.site === 'YouTube' && v.type === 'Trailer' && v.official
    );
    const anyTrailer = videos.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer');
    const anyVideo = videos.find((v: any) => v.site === 'YouTube');

    const chosen = officialTrailer || anyTrailer || anyVideo;
    if (!chosen) return null;

    return { key: chosen.key, site: chosen.site, name: chosen.name };
  } catch (error) {
    console.error('Error fetching movie trailer:', error);
    return null;
  }
};

export const getMoviesFromCache = async (movieIds: number[]): Promise<Map<number, Movie>> => {
  const language = getCurrentLanguage();
  const movieMap = new Map<number, Movie>();

  if (movieIds.length === 0) return movieMap;

  try {
    const { data, error } = await supabase
      .from('movie_cache')
      .select('*')
      .in('tmdb_id', movieIds)
      .limit(50000);

    if (error) throw error;

    if (data) {
      const isPortuguese = language.startsWith('pt');

      data.forEach((cached: any) => {
        const movie: Movie = {
          id: cached.tmdb_id,
          title: isPortuguese && cached.title_pt ? cached.title_pt : cached.title_en,
          poster_path: isPortuguese && cached.poster_path_pt ? cached.poster_path_pt : cached.poster_path,
          backdrop_path: cached.backdrop_path,
          overview: isPortuguese && cached.overview_pt ? cached.overview_pt : cached.overview_en,
          release_date: cached.release_date,
          vote_average: cached.vote_average,
          runtime: cached.runtime,
          number_of_seasons: cached.number_of_seasons,
          number_of_episodes: cached.number_of_episodes,
          status: cached.status,
          in_production: cached.in_production,
          media_type: cached.media_type as 'movie' | 'tv',
          genres: isPortuguese && cached.genres_pt ? cached.genres_pt : cached.genres_en,
          popularity: cached.popularity,
          credits: {
            cast: cached.cast_members || [],
            crew: cached.director ? [{ id: cached.director_id || 0, name: cached.director, job: 'Director' }] : []
          },
          watchProviders: cached.watch_providers,
          content_ratings: cached.content_ratings,
          keywords: cached.keywords || []
        };
        movieMap.set(cached.tmdb_id, movie);
      });
    }
  } catch (error) {
    console.error('Error fetching movies from cache:', error);
  }

  return movieMap;
};

// Versão segura de getMoviesFromCache pra quando os resultados incluem
// filmes E séries misturados. A versão antiga busca só por tmdb_id, sem
// filtrar por media_type — como filmes e séries têm espaços de ID
// INDEPENDENTES no TMDB, um filme e uma série completamente diferentes
// podem ter o MESMO id numérico (ex: tmdb_id 105 é "De Volta para o
// Futuro" como filme E "Sex and the City" como série). Buscar só por
// tmdb_id retorna as DUAS linhas do cache, e como o Map da versão antiga
// é indexado só pelo id (sem media_type), uma sobrescreve a outra
// silenciosamente — o filme certo pode "virar" outro completamente
// diferente na tela. Esse mesmo bug já tinha sido identificado e
// corrigido antes em useProfileData.ts (função local batchFetchFromCache,
// não exportada) — essa é a versão equivalente, reaproveitável em
// qualquer lugar que precise buscar filmes por (id, media_type) sem
// risco de colisão.
export const getMoviesFromCacheByType = async (
  entries: { movie_id: number; media_type: string }[]
): Promise<Map<string, Movie>> => {
  const language = getCurrentLanguage();
  const isPortuguese = language.startsWith('pt');
  const map = new Map<string, Movie>();
  if (entries.length === 0) return map;

  const ids = [...new Set(entries.map((e) => e.movie_id))];

  try {
    const { data, error } = await supabase
      .from('movie_cache')
      .select('*')
      .in('tmdb_id', ids)
      .limit(50000);

    if (error) throw error;

    (data || []).forEach((cached: any) => {
      const movie: Movie = {
        id: cached.tmdb_id,
        title: isPortuguese && cached.title_pt ? cached.title_pt : cached.title_en,
        poster_path: isPortuguese && cached.poster_path_pt ? cached.poster_path_pt : cached.poster_path,
        backdrop_path: cached.backdrop_path,
        overview: isPortuguese && cached.overview_pt ? cached.overview_pt : cached.overview_en,
        release_date: cached.release_date,
        vote_average: cached.vote_average,
        runtime: cached.runtime,
        number_of_seasons: cached.number_of_seasons,
        number_of_episodes: cached.number_of_episodes,
        status: cached.status,
        in_production: cached.in_production,
        media_type: cached.media_type as 'movie' | 'tv',
        genres: isPortuguese && cached.genres_pt ? cached.genres_pt : cached.genres_en,
        popularity: cached.popularity,
        credits: {
          cast: cached.cast_members || [],
          crew: cached.director ? [{ id: cached.director_id || 0, name: cached.director, job: 'Director' }] : []
        },
        watchProviders: cached.watch_providers,
        content_ratings: cached.content_ratings,
        keywords: cached.keywords || []
      };
      // Chave composta (id + tipo) — a correção real. Duas linhas com o
      // mesmo tmdb_id mas media_type diferente ocupam slots separados no
      // Map, em vez de uma sobrescrever a outra.
      map.set(`${cached.tmdb_id}_${cached.media_type}`, movie);
    });
  } catch (error) {
    console.error('Error batch-fetching movies from cache by type:', error);
  }

  return map;
};

// Helper to get movie details with media_type from database. Quem já sabe o
// tipo (filme ou série) passa mediaType e evita a consulta à tabela movies —
// que, por guardar um tipo só por id, erra quando um filme e uma série têm o
// mesmo número no TMDB.
export const getMovieDetailsFromDB = async (movieId: number, knownMediaType?: 'movie' | 'tv'): Promise<Movie> => {
  let mediaType: 'movie' | 'tv' = knownMediaType || 'movie';
  if (!knownMediaType) {
    const { data: dbMovie } = await supabase
      .from('movies')
      .select('media_type')
      .eq('id', movieId)
      .maybeSingle();
    mediaType = dbMovie?.media_type === 'tv' ? 'tv' : 'movie';
  }
  // Memória → banco (vencido: atualiza por trás) → cache-title.
  return getMovieDetails(movieId, mediaType);
};

// Bibliotecas do Oráculo — navegação paginada por um pool específico
// (oráculo + categoria). A RPC já retorna só a "fatia" pedida dos
// movie_ids (não o array inteiro, que em alguns pools passa de 900
// filmes) e o total real do pool, pra a interface saber quando parar de
// oferecer "carregar mais".
export interface OraclePoolPage {
  movies: Movie[];
  totalCount: number;
}

export interface PredictedShelfMovie {
  movie_id: number;
  media_type: 'movie' | 'tv';
  predicted_rating: number | null;
  // Na Watchlist da pessoa (desde 30/10/2026 os da Watchlist ficam na
  // prateleira, com a marca na capa).
  in_watchlist?: boolean;
}

// Chama a Edge Function que calcula a nota PREVISTA pra esse usuário
// específico, pra cada título de uma prateleira (oráculo + humor) — o
// mesmo modelo da nota prevista do menu do filme, da Watchlist e do Match
// (ver predict-oracle-shelf). mediaType escolhe a lista: os filmes
// (recommendation_pools.movie_ids) ou só as séries (tv_ids) — desde
// 09/10/2026 as duas não se misturam mais. Retorna a lista JÁ ordenada por
// essa nota, sem paginação — o cálculo é feito uma vez só; quem chama
// guarda o resultado e pagina localmente sobre ele (evita recalcular tudo
// de novo a cada "carregar mais 30"). poolCount é quantos títulos daquele
// tipo a prateleira tem ao todo, inclusive os que a pessoa já tem.
export interface OraclePoolPredictions {
  titles: PredictedShelfMovie[];
  poolCount: number;
}

export const getOraclePoolPredictions = async (
  cardType: 'bogart' | 'fincher' | 'cypher',
  moodKey: string,
  mediaType: 'movie' | 'tv' = 'movie'
): Promise<OraclePoolPredictions> => {
  // functions.invoke manda o token da sessão atual (renovado sozinho). Erro
  // agora é LANÇADO: antes virava lista vazia e a prateleira dizia "Você já
  // assistiu tudo dessa categoria" quando na verdade a busca tinha falhado.
  // includeWatchlist: os da Watchlist ficam, marcados (só os avaliados saem).
  const { data, error } = await supabase.functions.invoke('predict-oracle-shelf', { body: { cardType, moodKey, mediaType, includeWatchlist: true } });
  if (error) throw error;
  if (data?.error) throw new Error(String(data.error));
  const titles = ((data?.movies as PredictedShelfMovie[]) || []).map((item) => ({
    ...item,
    media_type: item.media_type === 'tv' ? ('tv' as const) : ('movie' as const),
    in_watchlist: item.in_watchlist === true,
  }));
  // Função antiga (sem poolCount): considera a prateleira cheia.
  const poolCount = typeof data?.poolCount === 'number' ? data.poolCount : titles.length;
  return { titles, poolCount };
};

// Busca os detalhes completos (poster, título, etc.) só pra uma FATIA
// já escolhida — usada junto com getOraclePoolPredictions pra não buscar
// detalhes de títulos que ainda não vão ser exibidos. Mantém a ordem da
// fatia.
export const getMoviesForPredictedSlice = async (
  items: { movie_id: number; media_type: 'movie' | 'tv' }[]
): Promise<Movie[]> => {
  if (items.length === 0) return [];

  const movieMap = await getMoviesFromCacheByType(items);

  // Chave EXATA `${id}_${tipo}`: o mesmo tmdb_id pode existir cacheado como
  // filme E como série (as numerações do TMDB são independentes) — a
  // prateleira sabe qual dos dois pediu, então nunca troca um pelo outro.
  return items
    .map((item) => movieMap.get(`${item.movie_id}_${item.media_type}`))
    .filter((m: Movie | undefined): m is Movie => m !== undefined);
};

export const getOraclePoolMovies = async (
  cardType: 'bogart' | 'fincher' | 'cypher',
  moodKey: string,
  userId: string,
  limit: number = 24,
  offset: number = 0
): Promise<OraclePoolPage> => {
  const { data, error } = await supabase.rpc('get_oracle_pool_movies', {
    p_card_type: cardType,
    p_mood_key: moodKey,
    p_user_id: userId,
    p_limit: limit,
    p_offset: offset,
  });

  if (error || !data || data.length === 0) {
    if (error) console.error('Error fetching oracle pool movies:', error);
    return { movies: [], totalCount: 0 };
  }

  const totalCount = data[0].total_count;
  const movieIds = data.map((r: any) => r.movie_id);

  const { data: cacheRows } = await supabase
    .from('movie_cache')
    .select('tmdb_id, media_type')
    .in('tmdb_id', movieIds);

  const entries = (cacheRows || []).map((row: any) => ({ movie_id: row.tmdb_id, media_type: row.media_type }));
  const movieMap = await getMoviesFromCacheByType(entries);

  // Chave EXATA `${id}_movie` — mesma correção de getMoviesForPredictedSlice
  // acima: nunca aceita `${id}_tv` como substituto quando o pool é de
  // filmes, mesmo que o cache também tenha uma série cacheada sob o
  // mesmo tmdb_id por coincidência de numeração entre os dois namespaces.
  const movies = movieIds
    .map((id: number) => movieMap.get(`${id}_movie`))
    .filter((m: Movie | undefined): m is Movie => m !== undefined);

  return { movies, totalCount };
};

// Busca, em uma única consulta, o progresso de cada série de uma lista
// de tmdb_ids — usado pela Biblioteca pra desenhar a barra de progresso
// de cada card sem uma consulta por série.
//
// Retorna watchedCount E airedCount (não o total de episódios da
// série). O bug original usava number_of_episodes — o TOTAL da série,
// incluindo episódios que ainda vão ao ar — como denominador, então uma
// série em andamento nunca chegava a 100%, mesmo com o usuário 100% em
// dia com tudo que já foi lançado. airedCount conta só o que já existe
// pra assistir de verdade (air_date <= hoje).
export interface TvProgress {
  watchedCount: number;
  airedCount: number;
}

// 18/11/2026 (otimização, rede.md A9): o progresso de cada série fica guardado
// por id (5 min). A Biblioteca pede o progresso de todas as séries visíveis e
// pedia de novo a lista inteira a cada lote de 10 pôsteres que entrava (6
// chamadas com ids repetidos numa visita, medido na prévia de rede); agora
// só as séries que ainda não vieram vão ao banco, e pedidos simultâneos de
// prateleiras diferentes esperam o mesmo. Marcar um episódio (aviso
// 'title:episodes' do barramento, emitido logo depois do onEpisodeToggle do
// menu do título) apaga o guardado: a leitura espera um microtask e já vê o
// apagado. 19/11/2026 (Reborn, onda 2b): o ouvinte era de window
// ('episodeToggled'); pelo barramento ele recebe os dois (o aviso novo e o
// antigo, que a ponte de lib/bus.ts repassa).
const TV_PROGRESS_TTL_MS = 5 * 60 * 1000;
const tvProgressMemo = new Map<string, { at: number; value: TvProgress | null }>();
const tvProgressInFlight = new Map<string, Promise<TvProgress | null>>();
let tvProgressGeneration = 0;
on('title:episodes', () => {
  tvProgressGeneration += 1;
  tvProgressMemo.clear();
  tvProgressInFlight.clear();
});

async function fetchTvProgress(userId: string, tmdbIds: number[]): Promise<Map<number, TvProgress> | null> {
  try {
    const { data, error } = await supabase.rpc('get_tv_progress_batch', {
      p_user_id: userId,
      p_tmdb_ids: tmdbIds,
    });

    if (error) throw error;

    const map = new Map<number, TvProgress>();
    (data || []).forEach((row: { tmdb_id: number; watched_count: number; aired_count: number }) => {
      map.set(row.tmdb_id, { watchedCount: row.watched_count, airedCount: row.aired_count });
    });
    return map;
  } catch (error) {
    console.error('Error fetching TV progress batch:', error);
    return null;
  }
}

export const getTvProgressBatch = async (
  userId: string,
  tmdbIds: number[]
): Promise<Map<number, TvProgress>> => {
  const map = new Map<number, TvProgress>();
  if (tmdbIds.length === 0) return map;

  // Espera o resto do toque atual: o aviso 'title:episodes' sai logo depois de quem
  // pede o progresso de novo, e precisa apagar o guardado antes desta leitura.
  await Promise.resolve();

  const now = Date.now();
  const generation = tvProgressGeneration;
  const missing: number[] = [];
  const waiting: Promise<void>[] = [];
  Array.from(new Set(tmdbIds)).forEach((id) => {
    const key = `${userId}:${id}`;
    const hit = tvProgressMemo.get(key);
    if (hit && now - hit.at < TV_PROGRESS_TTL_MS) {
      if (hit.value) map.set(id, hit.value);
      return;
    }
    const inFlight = tvProgressInFlight.get(key);
    if (inFlight) {
      waiting.push(inFlight.then((value) => {
        if (value) map.set(id, value);
      }));
      return;
    }
    missing.push(id);
  });

  if (missing.length > 0) {
    const request = fetchTvProgress(userId, missing);
    missing.forEach((id) => {
      const key = `${userId}:${id}`;
      const one = request.then((result) => {
        const value = result?.get(id) ?? null;
        // Erro não fica guardado; resposta de antes de um episódio marcado também não.
        if (result && generation === tvProgressGeneration) tvProgressMemo.set(key, { at: Date.now(), value });
        if (tvProgressInFlight.get(key) === one) tvProgressInFlight.delete(key);
        return value;
      });
      tvProgressInFlight.set(key, one);
      waiting.push(one.then((value) => {
        if (value) map.set(id, value);
      }));
    });
  }

  await Promise.all(waiting);
  return map;
};

// Variante de getTvProgressBatch pra visualizar o progresso do DONO de
// um perfil da comunidade, não de quem está olhando — usada em
// UserProfile.tsx. Respeita a mesma regra de visibilidade de perfil
// usada no resto do app (público, próprio dono, ou seguidor de perfil
// "só seguidores"); sem permissão, o backend retorna vazio.
export const getTvProgressBatchForProfile = async (
  viewerId: string,
  profileUserId: string,
  tmdbIds: number[]
): Promise<Map<number, TvProgress>> => {
  const map = new Map<number, TvProgress>();
  if (tmdbIds.length === 0) return map;

  try {
    const { data, error } = await supabase.rpc('get_tv_progress_batch_for_profile', {
      p_viewer_id: viewerId,
      p_profile_user_id: profileUserId,
      p_tmdb_ids: tmdbIds,
    });

    if (error) throw error;

    (data || []).forEach((row: { tmdb_id: number; watched_count: number; aired_count: number }) => {
      map.set(row.tmdb_id, { watchedCount: row.watched_count, airedCount: row.aired_count });
    });
  } catch (error) {
    console.error('Error fetching TV progress batch for profile:', error);
  }

  return map;
};

// Lista (não só a contagem) de episódios assistidos pelo DONO de um
// perfil — usada dentro do modal de temporadas quando um visitante está
// vendo o perfil de outra pessoa, pra marcar visualmente quais
// episódios têm check verde. Retorna chaves no mesmo formato
// "season-episode" usado internamente pelo MovieDetailsModal.
export const getWatchedEpisodesForProfile = async (
  viewerId: string,
  profileUserId: string,
  tmdbId: number
): Promise<Set<string>> => {
  const set = new Set<string>();

  try {
    const { data, error } = await supabase.rpc('get_watched_episodes_for_profile', {
      p_viewer_id: viewerId,
      p_profile_user_id: profileUserId,
      p_tmdb_id: tmdbId,
    });

    if (error) throw error;

    (data || []).forEach((row: { season_number: number; episode_number: number }) => {
      set.add(`${row.season_number}-${row.episode_number}`);
    });
  } catch (error) {
    console.error('Error fetching watched episodes for profile:', error);
  }

  return set;
};
// Orçamento de um filme que veio do cache sem ele (cache antigo): a
// cache-title busca no TMDB e grava, e a próxima abertura já tem.
// Devolve 0 quando o TMDB não tem (não divulgado) e null em caso de erro.
export async function fetchAndStoreBudget(movieId: number): Promise<number | null> {
  const row = (await cacheTitles([{ id: movieId, media_type: 'movie' }], { fresh: true })).get(`movie:${movieId}`);
  return typeof row?.budget === 'number' ? row.budget : null;
}
