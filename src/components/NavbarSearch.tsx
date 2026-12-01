import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, Loader2, Star, Film, Tv, X, History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { searchMovies, getMovieDetails, getCachedMovieDetails, Movie } from '../lib/tmdb';
import { useAuth } from '../lib/auth';
import { useSearchHistory, type SearchHistoryItem } from '../lib/searchHistory';
import OptimizedPoster from './OptimizedPoster';

import EquippedCover from './EquippedCover';
// Busca do topo (computador). Desde 11/10/2026: as linhas entram subindo e
// acendendo, em sequência, e, com o campo vazio, a lista mostra as buscas
// recentes — os 10 últimos títulos abertos por aqui ou pela busca do celular
// (lib/searchHistory).

interface NavbarSearchProps {
  onClose?: () => void;
  fullWidth?: boolean;
  onMovieSelect: (movie: Movie) => void;
}

export default function NavbarSearch({ onClose, fullWidth = false, onMovieSelect }: NavbarSearchProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuth();
  const history = useSearchHistory(session?.user?.id);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Chave "tipo:id": filme e série podem ter o mesmo número no TMDB.
  const prefetchRef = useRef<Map<string, Promise<Movie | null>>>(new Map());

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      // Campo vazio: a lista volta para as buscas recentes (se aberta).
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const data = await searchMovies(q);
      const sliced = data.slice(0, 6);
      setResults(sliced);
      setOpen(true);
      // 18/11/2026 (otimização): os 6 resultados de cada busca não são mais
      // adiantados de uma vez (6 linhas inteiras do movie_cache por pesquisa);
      // só o resultado em que o mouse ou o dedo chega (prefetchResult).
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Só o que já está no banco (resultado que ninguém abre não é buscado no
  // TMDB nem gravado).
  const prefetchResult = (movie: Movie) => {
    const mediaType = movie.media_type || 'movie';
    const key = `${mediaType}:${movie.id}`;
    if (prefetchRef.current.has(key)) return;
    const pending = getCachedMovieDetails(movie.id, mediaType);
    pending.catch(() => {});
    prefetchRef.current.set(key, pending);
  };

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(query), 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, search]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMovieClick = async (movie: Movie) => {
    setOpen(false);
    setLoading(true);
    try {
      const mediaType = movie.media_type || 'movie';
      const pending = prefetchRef.current.get(`${mediaType}:${movie.id}`);
      const details = (pending ? await pending.catch(() => null) : null) ?? (await getMovieDetails(movie.id, mediaType));
      onMovieSelect(details);
      history.add({ ...details, id: movie.id, media_type: mediaType });
      if (onClose) onClose();
    } catch {
      navigate(`/add-movies?search=${encodeURIComponent(query)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setOpen(false);
    navigate(`/add-movies?search=${encodeURIComponent(query.trim())}`);
    setQuery('');
    if (onClose) onClose();
  };

  const clearQuery = () => {
    setQuery('');
    setResults([]);
    inputRef.current?.focus();
  };

  const openHistoryItem = (item: SearchHistoryItem) =>
    handleMovieClick({ id: item.id, media_type: item.media_type, title: item.title, poster_path: item.poster_path ?? undefined, vote_average: item.vote_average } as Movie);

  const showHistory = !query.trim() && history.items.length > 0;

  // Uma linha de título (resultado ou busca recente).
  const rowBody = (title: string, posterPath: string | null | undefined, year: string, isTV: boolean, vote: number, id?: number) => (
    <>
      <div className="relative w-9 h-[52px] flex-shrink-0 rounded-md overflow-hidden bg-slate-700">
        {posterPath ? (
          <EquippedCover id={id} type={isTV ? 'tv' : 'movie'} size="w185" animated={false}>
            <OptimizedPoster src={`https://image.tmdb.org/t/p/w92${posterPath}`} alt="" className="absolute inset-0 w-full h-full object-cover" />
          </EquippedCover>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-600">
            <Film className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate group-hover:text-blue-300 transition-colors">{title}</p>
        <div className="flex items-center gap-2 mt-0.5">
          {year && <span className="text-xs text-gray-400">{year}</span>}
          {isTV ? (
            <span className="flex items-center gap-0.5 text-xs text-cyan-400/80">
              <Tv className="w-3 h-3" />
              <span>TV</span>
            </span>
          ) : (
            <span className="flex items-center gap-0.5 text-xs text-gray-500">
              <Film className="w-3 h-3" />
            </span>
          )}
          {vote > 0 && (
            <span className="flex items-center gap-0.5 text-xs text-yellow-400/80">
              <Star className="w-3 h-3 fill-current" />
              <span>{vote.toFixed(1)}</span>
            </span>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div ref={containerRef} data-guide="busca" className={`relative ${fullWidth ? 'w-full' : 'w-36 xl:w-52 2xl:w-64'}`}>
      <form onSubmit={handleSubmit} className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={t('nav.searchMovies')}
          className={`${fullWidth ? 'w-full' : 'w-full'} px-3 py-2 pl-9 pr-8 text-sm bg-white/5 border border-white/10 rounded-xl outline-none ring-0 ring-transparent focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 text-white placeholder-gray-400 transition-colors duration-150`}
          autoComplete="off"
        />
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin" />
        )}
        {!loading && query && (
          <button
            type="button"
            onClick={clearQuery}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </form>

      {open && showHistory && (
        <div className="absolute top-full right-0 mt-2 w-72 bg-slate-800/95 border border-white/10 rounded-xl shadow-2xl overflow-hidden z-50">
          <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300">
              <History className="w-3.5 h-3.5 text-violet-300" aria-hidden />
              {t('mobileSearch.recentTitle')}
            </span>
            <button
              type="button"
              onClick={() => {
                history.clear();
                inputRef.current?.focus();
              }}
              className="text-xs text-gray-400 hover:text-white transition-colors"
            >
              {t('mobileSearch.recentClear')}
            </button>
          </div>
          {history.items.map((item, index) => (
            <div key={`${item.media_type}:${item.id}`} className="search-row flex items-center" style={{ '--row-i': index } as React.CSSProperties}>
              <button
                type="button"
                onClick={() => openHistoryItem(item)}
                className="flex-1 min-w-0 flex items-center gap-3 pl-3 py-2 hover:bg-white/10 transition-colors text-left group"
              >
                {rowBody(item.title, item.poster_path, item.year, item.media_type === 'tv', item.vote_average, item.id)}
              </button>
              <button
                type="button"
                onClick={() => {
                  history.remove(item);
                  inputRef.current?.focus();
                }}
                aria-label={t('mobileSearch.recentRemove', { title: item.title })}
                className="shrink-0 w-9 h-9 grid place-items-center text-gray-400 hover:text-white hover:bg-white/10 rounded-lg mr-1 transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}

      {open && !showHistory && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800/95 border border-white/10 rounded-xl shadow-2xl overflow-hidden z-50">
          {results.map((movie, index) => (
            <button
              key={`${movie.media_type || 'movie'}:${movie.id}`}
              type="button"
              onClick={() => handleMovieClick(movie)}
              onPointerEnter={() => prefetchResult(movie)}
              onPointerDown={() => prefetchResult(movie)}
              onFocus={() => prefetchResult(movie)}
              className="search-row w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/10 transition-colors text-left group"
              style={{ '--row-i': index } as React.CSSProperties}
            >
              {rowBody(movie.title || movie.name || '', movie.poster_path, (movie.release_date || movie.first_air_date || '').slice(0, 4), movie.media_type === 'tv', movie.vote_average || 0, movie.id)}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSubmit as any}
            className="search-row w-full px-3 py-2.5 text-xs text-blue-400 hover:text-blue-300 hover:bg-white/5 transition-colors border-t border-white/10 text-center"
            style={{ '--row-i': results.length } as React.CSSProperties}
          >
            {t('nav.searchMovies')} &ldquo;{query}&rdquo; &rarr;
          </button>
        </div>
      )}
    </div>
  );
}