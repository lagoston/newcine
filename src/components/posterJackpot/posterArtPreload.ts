import { posterUrl } from '../../lib/posterJackpot';
import { hasPosterArt, keepPosterArt } from './PosterArt';

// 11/12/2026 (Bruno: "Todo pôster que sai na roleta, fica invisível nos
// segundos iniciais até aparecer"): o pôster grande da revelação (w500) só
// começava a baixar quando a revelação abria. Agora quem já sabe o prêmio (a
// roleta, enquanto a fita gira; o contrato, enquanto o selo carimba) baixa e
// decodifica antes, e a revelação abre com ele pronto. Resolve quando a
// imagem chega, quando falha, ou no máximo em `maxMs` (a revelação não espera
// para sempre por uma rede lenta).
export function preloadPosterArt(filePath: string, size: 'w185' | 'w342' | 'w500' | 'w780' = 'w500', maxMs = 1500): Promise<void> {
  const src = posterUrl(filePath, size);
  if (hasPosterArt(src)) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const img = new Image();
    img.onload = () => {
      keepPosterArt(src, img);
      if (typeof img.decode === 'function') img.decode().catch(() => undefined).then(finish);
      else finish();
    };
    img.onerror = finish;
    img.src = src;
    window.setTimeout(finish, maxMs);
  });
}
