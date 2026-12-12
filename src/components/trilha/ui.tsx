import React from 'react';
import toast from 'react-hot-toast';
import { overlays } from '../../overlays';
import { PopcornError } from '../../lib/popcorn';
import type { Bonus, CharId, EnemyId, ItemId, TrailState, TrapId } from '../../lib/trilha';
import { CHARS, ENEMIES, GIFTS, ITEMS, KLASSES, TRAPS, type Film } from './catalog';
import { fill, type TrailCopy } from './copy';
import { Star } from './art';

// As peças pequenas que as três abas da Trilha dividem (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero". A Trilha
// tem a mesma casca de pixel dos outros jogos, mas a sua própria pele (o vidro
// molhado de styles/trilha.css). Por isso o botão, o aviso e o link do filme
// daqui são outros: os da Pipoqueira são de papel creme e tinta, e no pântano
// noturno ficariam um remendo.

// O que cada aba recebe de quem monta o modal.
export interface TrailTabProps {
  c: TrailCopy;
  isPt: boolean;
  state: TrailState;
  userId: string;
  // a hora do banco, em milissegundos (o relógio do aparelho pode estar errado)
  clock: () => number;
  // um estado novo veio do banco (chips = o saldo de fichas pode ter mudado)
  apply: (next: TrailState, changed?: { chips?: boolean }) => void;
  // algo mudou no banco, mas o estado novo só entra na tela depois (a jogada em cena)
  touch: (chips?: boolean) => void;
  // 11/12/2026, 22h55 (Bruno: "a economia do jogo, bem como itens, devem estar
  // atrelados diretamente a banca da cobra"): fecha a Trilha e abre a banca
  goShop: () => void;
}

const TOAST: React.CSSProperties = {
  background: '#0f1a24',
  color: '#e8fbf6',
  border: '2px solid #5ef2e0',
  borderBottomWidth: 5,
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
export const say = (text: string) => toast(text, { style: TOAST, id: 'trilha', duration: 3600 });

const looksLikeState = (value: unknown): value is TrailState => !!value && typeof value === 'object' && Array.isArray((value as TrailState).tiles);

// O banco recusou (com o estado novo, quando ele manda) ou a rede caiu.
export function onTrailFail(error: unknown, c: TrailCopy, apply: TrailTabProps['apply']) {
  if (error instanceof PopcornError) {
    const fresh = error.extra.state;
    if (looksLikeState(fresh)) apply(fresh);
    say((c.errors as Record<string, string>)[error.code] ?? c.error);
    return;
  }
  console.error('Trilha:', error);
  say(c.error);
}

// A pílula de vidro. aqua = a ação principal; glass = o resto.
type Tone = 'aqua' | 'glass' | 'violet' | 'moss' | 'ember';
export const TBtn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean; big?: boolean; busy?: boolean }> = ({
  tone = 'glass',
  small,
  big,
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
    className={`tr-btn tr-btn--${tone} ${small ? 'tr-btn--small' : ''} ${big ? 'tr-btn--big' : ''} ${busy ? 'is-busy' : ''} ${className}`}
  >
    {children}
  </button>
);

// "lembra: Shrek": o único lugar onde o nome de um filme aparece. Tocar abre o título.
export const Remind: React.FC<{ film: Film | null; isPt: boolean; c: TrailCopy }> = ({ film, isPt, c }) =>
  film ? (
    <button type="button" className="tr-film" onClick={() => overlays.open('title', { id: film.id, mediaType: 'movie' })}>
      {c.remind} <span className="tr-film-title">{isPt ? film.pt : film.en}</span>
    </button>
  ) : null;

// as estrelas de um personagem (0 a 2)
export const Stars: React.FC<{ n: number; label?: string }> = ({ n, label }) => (
  <span className="tr-stars" role="img" aria-label={label ?? `${n}/2`}>
    <Star on={n >= 1} />
    <Star on={n >= 2} />
  </span>
);

// os nomes do catálogo, na língua da pessoa
export const nameOf = {
  char: (id: CharId, isPt: boolean) => (isPt ? CHARS[id].pt : CHARS[id].en),
  item: (id: ItemId, isPt: boolean) => (isPt ? ITEMS[id].pt : ITEMS[id].en),
  enemy: (id: EnemyId, isPt: boolean) => (isPt ? ENEMIES[id].pt : ENEMIES[id].en),
  trap: (id: TrapId, isPt: boolean) => (isPt ? TRAPS[id].pt : TRAPS[id].en),
};

// "+1 Pé na estrada", "+2 chuva", "-2 Luzes do Charco": de onde veio cada ponto
export function bonusLabel(bonus: Bonus, c: TrailCopy, isPt: boolean): string {
  const id = bonus.id ?? '';
  const pick = (entry: { pt: string; en: string } | undefined) => (entry ? (isPt ? entry.pt : entry.en) : null);
  const named =
    bonus.why === 'klass'
      ? pick(KLASSES[id as keyof typeof KLASSES])
      : bonus.why === 'gift'
        ? pick(GIFTS[id as keyof typeof GIFTS])
        : bonus.why === 'item'
          ? pick(ITEMS[id as ItemId])
          : bonus.why === 'char'
            ? pick(CHARS[id as CharId])
            : null;
  return `${bonus.n >= 0 ? '+' : ''}${bonus.n} ${named ?? c.bonus[bonus.why] ?? ''}`.trim();
}

export const powerText = (c: TrailCopy, n: number) => fill(c.power, { n });
