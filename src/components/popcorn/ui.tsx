import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { overlays } from '../../overlays';
import { copyInvite, getMyInvite, inviteLink, shareInvite } from '../../lib/invite';
import { PopcornError, type PopcornState, type PopTab } from '../../lib/popcorn';
import type { PopCopy } from './copy';
import type { Film } from './species';
import { CREAM, INK } from './art';

// As peças pequenas que as quatro abas da Pipoqueira dividem (11/12/2026).

// O que cada aba recebe de quem monta o modal.
export interface TabProps {
  c: PopCopy;
  isPt: boolean;
  state: PopcornState;
  userId: string;
  // a hora do banco, em milissegundos (o relógio do aparelho pode estar errado)
  clock: () => number;
  // um estado novo veio do banco (studio = a sala mostra algo que mudou; chips = o saldo de fichas mudou)
  apply: (next: PopcornState, changed?: { studio?: boolean; chips?: boolean }) => void;
  reload: () => void;
  go: (tab: PopTab) => void;
  // 11/12/2026: abre o Guia de Pesca por cima da aba (para quem o comprou)
  openGuide: () => void;
  // 11/12/2026: abre a escolha da cidade (a Passagem da Banca da Cobra)
  openTravel: () => void;
  // 12/12/2026: fecha a Pipoqueira e abre a Trilha do Brejo (o botão da canoa
  // na Banca da Cobra; a Trilha é outro modal, como o Aquário)
  openTrail?: () => void;
}

// 05:12:40
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

// 11/12/2026 (Bruno: "o 'comida de novo em' timer fica indo para cima e para
// baixo"): na Pixelify o "1" é mais estreito que os outros números, então o
// relógio mudava de largura a cada segundo e a linha do aquário quebrava e
// desquebrava. Cada número agora tem a mesma largura e o relógio fica parado.
export const Clock: React.FC<{ ms: number }> = ({ ms }) => (
  <b className="pop-clock-time" aria-label={fmtClock(ms)}>
    {fmtClock(ms)
      .split('')
      .map((ch, i) => (
        <span key={i} className={ch === ':' ? undefined : 'pop-clock-digit'} aria-hidden="true">
          {ch}
        </span>
      ))}
  </b>
);

// um render por segundo enquanto houver relógio na tela
export function useSecond(active: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
}

const TOAST: React.CSSProperties = {
  background: CREAM,
  color: INK,
  border: `3px solid ${INK}`,
  borderBottomWidth: 6,
  borderRadius: 0,
  boxShadow: 'none',
  padding: '8px 12px',
  maxWidth: 340,
  fontFamily: '"CineOracle Glyphs", "Pixelify Sans", ui-monospace, monospace',
  fontSize: 15,
  fontWeight: 600,
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "clig" 0',
};
export const say = (text: string) => toast(text, { style: TOAST, id: 'popcorn', duration: 3600 });

// O banco recusou (com o estado novo, quando ele manda) ou a rede caiu.
export function onFail(error: unknown, c: PopCopy, apply: TabProps['apply'], known: Record<string, string> = {}) {
  if (error instanceof PopcornError) {
    if (error.state) apply(error.state);
    say(known[error.code] ?? c.error);
    return;
  }
  console.error('Pipoqueira:', error);
  say(c.error);
}

type Tone = 'red' | 'butter' | 'cream' | 'water' | 'moss';
export const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean; busy?: boolean }> = ({
  tone = 'red',
  small,
  busy,
  className = '',
  disabled,
  children,
  ...rest
}) => (
  <button
    type="button"
    {...rest}
    disabled={disabled || busy}
    aria-busy={busy || undefined}
    className={`pop-btn pop-btn--${tone} ${small ? 'pop-btn--small' : ''} ${busy ? 'is-busy' : ''} ${className}`}
  >
    {children}
  </button>
);

// Convidar um amigo: abre a folha de compartilhar com o convite da pessoa (ou
// copia o link, onde não há folha). 11/12/2026, noite: o amigo que entra e
// quem convida ganham o robô. O convite vai com o cartaz do robô
// (lib/invitePoster.ts). 12/12/2026: o do cartão do Zima Blue vai com o cartaz
// do Zima Blue e o link com &premio=zima, e dá o Zima Blue aos dois, seja qual
// for a ordem dos amigos.
// o cartaz do convite já baixado, para estar pronto no toque de Convidar
// (na web, o compartilhamento exige um toque recente)
export function useInvitePoster(on: boolean, isPt: boolean, poster: 'robot' | 'zima' = 'robot'): void {
  useEffect(() => {
    if (on) void import('../../lib/invitePoster').then((m) => m.preloadInvitePoster(isPt ? 'pt' : 'en', poster));
  }, [on, isPt, poster]);
}

export async function inviteFriend(c: PopCopy, poster: 'robot' | 'zima' = 'robot'): Promise<void> {
  try {
    const mine = await getMyInvite();
    const link = inviteLink(mine.code, poster);
    const how = await shareInvite(link, poster);
    if (how === 'copied' || (how === 'failed' && (await copyInvite(link)))) say(c.machine.inviteCopied);
    else if (how === 'failed') say(c.machine.inviteFailed);
  } catch (error) {
    console.error('Pipoqueira (convite):', error);
    say(c.machine.inviteFailed);
  }
}

// O filme de onde o peixe (ou o enfeite) veio: abre o menu do título no catálogo.
// (tv = é uma série: a de onde veio o Zima Blue)
export const FilmLink: React.FC<{ film: Film; isPt: boolean; label: string; tv?: boolean }> = ({ film, isPt, label, tv = false }) => (
  <button type="button" className="pop-film" onClick={() => overlays.open('title', { id: film.id, mediaType: tv ? 'tv' : 'movie' })}>
    {label} <span className="pop-film-title">{isPt ? film.pt : film.en}</span>
  </button>
);

// a barra de vida de um peixe (o banco manda 0 a 100)
export const Life: React.FC<{ hp: number; label: string }> = ({ hp, label }) => (
  <span className={`pop-life ${hp < 45 ? 'is-low' : ''}`} role="img" aria-label={`${label}: ${hp}%`}>
    <span style={{ width: `${Math.max(4, hp)}%` }} />
  </span>
);
