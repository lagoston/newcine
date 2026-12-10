// O crédito do TMDB (10/12/2026). Os termos da API pedem o aviso "This
// product uses the TMDB API but is not endorsed or certified by TMDB." e o
// logo do TMDB (menor que o do CineOracle) numa área de Sobre/Créditos. O logo
// é o oficial (public/brand/tmdb-logo.svg, baixado da página de logos do TMDB).
// Os dados de onde assistir vêm do JustWatch, que também pede crédito.
import { useTranslation } from 'react-i18next';
import { MIST } from '../lib/oracleTheme';

interface TmdbCreditProps {
  size?: 'sm' | 'lg';
  className?: string;
}

export default function TmdbCredit({ size = 'sm', className = '' }: TmdbCreditProps) {
  const { i18n } = useTranslation();
  const en = (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en');
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="inline-flex w-fit">
        <img
          src="/brand/tmdb-logo.svg"
          alt="TMDB — The Movie Database"
          width={size === 'lg' ? 150 : 96}
          height={size === 'lg' ? 20 : 12}
          loading="lazy"
          decoding="async"
        />
      </a>
      <p className={size === 'lg' ? 'text-sm' : 'text-xs'} style={{ color: MIST }}>
        This product uses the TMDB API but is not endorsed or certified by TMDB.
        {en ? ' Where-to-watch data provided by JustWatch.' : ' Dados de onde assistir: JustWatch.'}
      </p>
    </div>
  );
}
