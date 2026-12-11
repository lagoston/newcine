import { IS_NATIVE_APP } from './platform';
import { shareImageFile } from './shareImage';

// O cartaz do convite (11/12/2026).
//
// Pedido do Bruno (11/12/2026, 20h03): "vamos deixar os convites muito mais
// atrativos, fazer uma belíssima propaganda dos itens para quando o amigo
// receber o convite ficar embasbacado com tamanho capricho e curioso com o
// design pra saber do que se trata". Das opções, ele escolheu a "Imagem junto
// com o convite": o cartaz do Robô Pipoqueiro (com o Zima Blue e as obras de
// onde os dois vêm) vai junto com o link quando a pessoa toca em Convidar.
//
// O cartaz é um arquivo do site (public/convite/, 1080 × 1350, em português e
// em inglês), feito a partir dos bonecos do jogo; não passa pelo Supabase.
// Quem tem a tela do convite aberta já baixa o cartaz (preloadInvitePoster):
// na web o navigator.share exige um toque recente, e o arquivo precisa estar
// pronto na hora. Onde o navegador não manda arquivo (o computador, quase
// sempre), o convite segue como antes, só com o texto e o link.

const langOf = (lang: string) => (lang.startsWith('en') ? 'en' : 'pt');
export const invitePosterUrl = (lang: string, mini = false) => `/convite/robo-pipoqueiro-${langOf(lang)}${mini ? '-mini' : ''}.jpg`;

let cached: Promise<Blob | null> | null = null;
let cachedLang = '';

export function preloadInvitePoster(lang: string): Promise<Blob | null> {
  const key = langOf(lang);
  if (!cached || cachedLang !== key) {
    cachedLang = key;
    cached = fetch(invitePosterUrl(key))
      .then((reply) => (reply.ok ? reply.blob() : null))
      .catch(() => null);
  }
  return cached;
}

// Compartilha o cartaz com o texto (que leva o link). Devolve null quando não
// deu para mandar o arquivo: quem chama segue o caminho de antes.
export async function sharePosterInvite(lang: string, opts: { title: string; text: string; dialogTitle: string }): Promise<'shared' | 'cancelled' | null> {
  const blob = await preloadInvitePoster(lang);
  if (!blob) return null;
  const name = `cineoracle-robo-pipoqueiro-${langOf(lang)}.jpg`;
  if (!IS_NATIVE_APP) {
    let canShare = false;
    try {
      const file = new File([blob], name, { type: 'image/jpeg' });
      canShare = typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
    } catch {
      canShare = false;
    }
    if (!canShare) return null;
  }
  const route = await shareImageFile(blob, name, opts);
  if (route === 'cancelled') return 'cancelled';
  // 'download': o navegador recusou o envio e baixou o cartaz; o link segue pelo caminho de antes
  return route === 'download' ? null : 'shared';
}
