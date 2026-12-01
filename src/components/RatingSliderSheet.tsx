import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { BookmarkPlus, Loader2, Sparkles, Star, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PIXEL, ratingBarColor, ratingTone } from '../lib/oracleTheme';
import { useLayerEntry } from '../overlays';
import '../styles/pixelUi.css';
import '../styles/pixelSheet.css';
import '../styles/ratingSheet.css';

// A gaveta da nota: abre no "Adicionar à Biblioteca" do menu do título, no
// "+" das buscas, na troca de nota da Biblioteca e na calibragem da Conexão.
//
// 30/11/2026, no traço de pixel. Pedido do Bruno: "dentro do menu expandido dos
// filmes, tem um elemento que precisa do upgrade, mas sem perder a ideia do
// arrastador de notas, apenas adaptar design e smoothness dele. 'Adicionar a
// biblioteca' e seu interior." O que mudou, sem mexer no que cada botão faz:
//   • a régua continua sendo de arrastar, de 0 a 10. Agora o pino anda junto
//     com o dedo, ponto a ponto, e encaixa na nota mais próxima ao soltar.
//     Antes havia um campo invisível por cima: o pino pulava de nota em nota
//     com uma mola (balançava a cada passo) e o número grande só trocava
//     depois de soltar. Tocar em qualquer ponto da régua leva o pino até lá;
//   • o número e o nome da nota ("Ótimo", "Obra-Prima") trocam NA HORA em que
//     o pino cruza cada nota. Para o arraste não pesar, a posição do pino é
//     escrita direto no elemento (a variável --p do CSS); a gaveta só é
//     redesenhada quando a nota muda (no máximo 10 vezes num arraste inteiro);
//   • a régua virou dez blocos que acendem na cor da nota (as mesmas cores das
//     notas no resto do site; a 10 continua holográfica), com a escala de 0 a
//     10 embaixo. Saíram os brilhos borrados;
//   • a gaveta sobe ao abrir, na casca de pixel das outras gavetas.
// O teclado e o leitor de tela usam um campo de verdade (type="range"),
// escondido dentro da régua: setas mudam a nota, como antes.
//
// 01/12/2026: a gaveta de um título novo abre SEM nota marcada. Antes abria
// em 5, com "Confirmar nota 5" em destaque: o novato que só queria guardar o
// título se sentia empurrado a dar 5 (achado do estudo do Guia dos Oráculos,
// claude/guia-dos-oraculos.md; o Bruno pediu "Não quero pressionar usuários a
// adicionarem filmes que talvez não tenham certeza da nota" e aprovou o
// conserto: "Faça todos os ajustes recomendados"). Agora o mostrador diz "?",
// a régua fica apagada e "Confirmar" só acende depois do primeiro toque na
// régua (ou de uma seta do teclado). Quem já tem nota (trocar a nota) abre
// nela, como antes. `extraAction`: um botão a mais no pé (o "Tirar da
// Biblioteca" do menu do título).

interface RatingSliderSheetProps {
  movieTitle: string;
  isOpen: boolean;
  onClose: () => void;
  /** Chamado ao confirmar a nota escolhida no slider. */
  onConfirmRating: (rating: number) => Promise<void>;
  /** Se fornecido, mostra o botão azul de watchlist (clique único, sem
      confirmação dupla). Se omitido, o botão simplesmente não aparece —
      usado pra telas onde o filme já ESTÁ na watchlist (não faz sentido
      "adicionar à watchlist" de novo). */
  onAddToWatchlist?: () => Promise<void>;
  /** A nota atual do título, quando a pessoa está trocando a nota. Sem ela
      (título novo), a gaveta abre sem nota marcada (01/12/2026; antes, 5). */
  initialRating?: number;
  /** Um botão a mais no pé da gaveta (ex.: "Tirar da Biblioteca"). */
  extraAction?: { label: string; onClick: () => void };
  /** Texto do botão de watchlist, pra cada contexto poder ajustar a
      palavra ("Adicionar" vs "Mover para" Watchlist, por exemplo). */
  watchlistLabel?: { pt: string; en: string };
}

export const RATING_LABELS: Record<number, { pt: string; en: string }> = {
  10: { pt: 'Obra-Prima', en: 'Masterpiece' },
  9: { pt: 'Excepcional', en: 'Exceptional' },
  8: { pt: 'Ótimo', en: 'Great' },
  7: { pt: 'Bom', en: 'Good' },
  6: { pt: 'Razoável', en: 'Decent' },
  // 01/12/2026: "Mediocre" soava como ofensa; "Average" é o "Mediano" do português
  5: { pt: 'Mediano', en: 'Average' },
  4: { pt: 'Fraco', en: 'Weak' },
  3: { pt: 'Ruim', en: 'Bad' },
  2: { pt: 'Péssimo', en: 'Awful' },
  1: { pt: 'Doloroso', en: 'Painful' },
  0: { pt: 'Crime Cinematográfico', en: 'Cinematic Crime' },
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

const RatingSliderSheet: React.FC<RatingSliderSheetProps> = ({
  movieTitle,
  isOpen,
  onClose,
  onConfirmRating,
  onAddToWatchlist,
  initialRating,
  watchlistLabel,
  extraAction
}) => {
  const { i18n } = useTranslation();
  const isPt = i18n.language.startsWith('pt');
  const [loading, setLoading] = useState<'rate' | 'watchlist' | null>(null);

  // A nota (inteira, de 0 a 10): o que o mostrador mostra e o que é gravado.
  // Muda na hora em que o pino cruza cada nota.
  // null = ainda sem nota (título novo, antes do primeiro toque na régua)
  const [rating, setRating] = useState<number | null>(initialRating ?? null);
  // O dedo está arrastando (o pino anda sem transição, colado no dedo).
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  // Onde o pino está, de 0 a 1. Fica fora do estado do React de propósito:
  // é escrito direto no elemento a cada movimento do dedo.
  const pos = useRef((initialRating ?? 5) / 10);
  const place = useCallback((p: number) => {
    pos.current = p;
    trackRef.current?.style.setProperty('--p', String(p));
  }, []);

  // Esc (e o voltar) fecha a gaveta (e só ela — quem está por baixo continua
  // aberto), a não ser no meio de um salvamento. 18/11/2026 (Protocolo Reborn,
  // onda 2a): quem decide isso é a pilha de camadas do app (src/overlays);
  // antes a gaveta capturava o Esc por conta própria. `z: null`: ela não vai
  // em portal, então o z-[60] continua valendo dentro de quem a desenha.
  const layer = useLayerEntry(isOpen, onClose, { z: null, escape: loading === null });

  // Ao abrir, o pino já nasce no lugar (antes de pintar).
  useLayoutEffect(() => {
    if (isOpen) place(pos.current);
  }, [isOpen, place]);

  if (!isOpen) return null;

  const busy = loading !== null;

  // Leva o pino até onde o dedo está e acende a nota mais próxima.
  const follow = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const box = track.getBoundingClientRect();
    if (!box.width) return;
    const p = clamp01((clientX - box.left) / box.width);
    place(p);
    setRating(Math.round(p * 10));
  };
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    follow(e.clientX);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) follow(e.clientX);
  };
  // Soltou: o pino encaixa na nota (com a transição curta do CSS).
  const settle = () => {
    if (!dragging) return;
    setDragging(false);
    place(Math.round(pos.current * 10) / 10);
  };
  // Teclado e leitor de tela (o campo escondido dentro da régua).
  const onRange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = parseInt(e.target.value, 10);
    if (Number.isNaN(next)) return;
    setRating(next);
    place(next / 10);
  };

  const handleConfirmRating = async () => {
    if (loading !== null || rating === null) return;
    setLoading('rate');
    try {
      await onConfirmRating(rating);
      onClose();
    } catch (err) {
      console.error('Error confirming rating:', err);
      toast.error(isPt ? 'Erro ao classificar' : 'Error rating');
    } finally {
      setLoading(null);
    }
  };

  const handleWatchlist = async () => {
    if (loading !== null || !onAddToWatchlist) return;
    setLoading('watchlist');
    try {
      await onAddToWatchlist();
      onClose();
    } catch (err) {
      console.error('Error adding to watchlist:', err);
      toast.error(isPt ? 'Erro ao adicionar à Watchlist' : 'Error adding to watchlist');
    } finally {
      setLoading(null);
    }
  };

  const labelOf = (value: number) => (RATING_LABELS[value] ? (isPt ? RATING_LABELS[value].pt : RATING_LABELS[value].en) : '');
  const unset = rating === null;
  const shown = rating ?? 5;
  const label = unset ? (isPt ? 'Qual é a sua nota?' : "What's your rating?") : labelOf(shown);
  const top = rating === 10;

  const watchlistText = watchlistLabel
    ? (isPt ? watchlistLabel.pt : watchlistLabel.en)
    : (isPt ? 'Só quero assistir depois - Watchlist' : "I'll just watch it later - Watchlist");

  return (
    <>
      <div className="fixed inset-0 bg-black/75 z-[60]" onClick={onClose} />

      {/* Quem posiciona: embaixo no celular; no computador, solta e centralizada. */}
      <div
        {...layer.rootProps}
        role="dialog"
        aria-modal="true"
        aria-label={movieTitle}
        className="fixed bottom-0 left-0 right-0 sm:bottom-6 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 z-[60]"
      >
        <div className="os-pixel rs-pop">
          <div className="os-pixel-in">
            <div className="px-5 sm:px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <p style={PIXEL} className="text-center text-xl leading-tight truncate px-2 text-[#F3EAD3]">
                {movieTitle}
              </p>

              <div className="px-perf my-4" aria-hidden />

              {/* O mostrador: a nota e o nome dela, trocando enquanto o pino anda. */}
              <div className="rs-readout" style={{ '--rs-ink': top ? '#ff71ce' : unset ? '#A99DC4' : ratingTone(shown).color } as React.CSSProperties}>
                <span className={`rs-digits ${top ? 'is-top' : ''}`} style={PIXEL} aria-hidden>
                  {unset ? '?' : rating}
                </span>
                <span className="rs-word" style={PIXEL} aria-hidden>
                  {top && <Sparkles className="inline w-4 h-4 mr-1.5 -mt-1 text-pink-300" aria-hidden />}
                  {label}
                  <small>{isPt ? 'Arraste a régua para dar a nota' : 'Drag the ruler to rate'}</small>
                </span>
              </div>

              {/* A régua de arrastar. */}
              <div
                className={`rs-rail mt-4 ${dragging ? 'is-drag' : ''} ${busy ? 'is-off' : ''} ${unset ? 'is-unset' : ''}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={settle}
                onPointerCancel={settle}
                onLostPointerCapture={settle}
              >
                <div ref={trackRef} className="rs-track" style={{ '--rs-fill': ratingBarColor(shown) } as React.CSSProperties}>
                  <div className={`rs-fill ${top ? 'is-top' : ''}`} />
                  <div className="rs-cells" />
                  <div className="rs-knob" />
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="1"
                  value={shown}
                  onChange={onRange}
                  onKeyDown={(e) => {
                    // sem nota ainda: a primeira seta já marca o 5 (o range não muda
                    // de valor se ninguém mexeu, e o onChange não viria)
                    if (unset && /^Arrow|^Page|^Home$|^End$/.test(e.key)) setRating(shown);
                  }}
                  disabled={busy}
                  aria-label={isPt ? `Nota para ${movieTitle}` : `Rating for ${movieTitle}`}
                  aria-valuetext={unset ? (isPt ? 'Sem nota ainda' : 'No rating yet') : `${rating} — ${label}`}
                />
              </div>
              <div className="rs-scale" style={PIXEL} aria-hidden>
                {Array.from({ length: 11 }, (_, i) => (
                  <span key={i} className={i === rating ? 'is-on' : ''} style={{ left: `${i * 10}%` }}>
                    {i}
                  </span>
                ))}
              </div>

              <div className="mt-5 grid gap-2">
                <button onClick={handleConfirmRating} disabled={busy || unset} className="px-btn px-btn--primary w-full" style={{ minHeight: 48 }}>
                  {loading === 'rate' ? <Loader2 className="animate-spin" aria-hidden /> : <Star aria-hidden />}
                  {unset
                    ? isPt ? 'Toque na régua para dar a nota' : 'Tap the ruler to rate'
                    : isPt ? `Confirmar nota ${rating}` : `Confirm rating ${rating}`}
                </button>

                {onAddToWatchlist && (
                  <button onClick={handleWatchlist} disabled={busy} className="px-btn rs-later w-full">
                    {loading === 'watchlist' ? <Loader2 className="animate-spin" aria-hidden /> : <BookmarkPlus aria-hidden />}
                    {watchlistText}
                  </button>
                )}

                {extraAction && (
                  <button onClick={extraAction.onClick} disabled={busy} className="px-btn px-btn--quiet w-full rs-extra">
                    <Trash2 aria-hidden />
                    {extraAction.label}
                  </button>
                )}

                <button onClick={onClose} disabled={busy} className="px-btn px-btn--quiet w-full">
                  <X aria-hidden />
                  {isPt ? 'Cancelar' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default RatingSliderSheet;
