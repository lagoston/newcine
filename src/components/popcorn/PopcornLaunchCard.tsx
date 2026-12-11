import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bag, FishSprite, Kernel } from './art';
import { fetchPopcorn, PopcornError } from '../../lib/popcorn';
import { supabase } from '../../lib/supabase';
import { FOCUS_RING } from '../../lib/oracleTheme';

// O anúncio da Pipoqueira e da pesca nos sussurros (11/12/2026), com as 10
// pipocas de presente (popcorn_launch_send, migração 20261211161000). Quem já
// tem a pipoqueira no estúdio vê o "Abrir a pipoqueira"; quem ainda não tem
// vê quantos títulos faltam para ela chegar (100 avaliados).
// 11/12/2026 (Bruno escolheu "Mudar o aviso"): o aviso de quem ainda não tem a
// pipoqueira cita o nível 4 do estúdio, quantos títulos faltam para a pessoa e
// o guia do estúdio. O cartão é montado na hora, então vale também para os
// sussurros já enviados.

export const LAUNCH_POPCORN_GIFT = 10;
const NEEDED_RATINGS = 100;

const COPY = {
  pt: {
    header: 'A pipoqueira e a pesca chegaram',
    title: 'Pipoqueira e Pescaria',
    body: 'A pipoqueira chegou ao estúdio: ela estoura um saquinho de pipocas por dia, e as missões adiantam o relógio. Com 20 pipocas você leva o aquário da Banca da Cobra e começa a pescar no lago.',
    gift: 'Você ganhou 10 pipocas de presente.',
    play: 'Abrir a pipoqueira',
    locked: (missing: number | null) =>
      `A pipoqueira chega com o estúdio no nível 4, aos ${NEEDED_RATINGS} títulos avaliados.` +
      (missing && missing > 0 ? ` Faltam ${missing} para você.` : '') +
      ' O guia do estúdio, o livro da estante, mostra o que cada nível traz. Suas pipocas ficam guardadas até lá.',
  },
  en: {
    header: 'The popcorn machine and fishing are here',
    title: 'Popcorn Machine and Fishing',
    body: 'The popcorn machine is in the studio: it pops one bag of popcorn a day, and missions speed up the clock. With 20 popcorn you take the aquarium from the Cobra’s stall and start fishing in the lake.',
    gift: 'You got 10 popcorn as a gift.',
    play: 'Open the popcorn machine',
    locked: (missing: number | null) =>
      `The popcorn machine arrives with studio level 4, at ${NEEDED_RATINGS} rated titles.` +
      (missing && missing > 0 ? ` You need ${missing} more.` : '') +
      ' The studio guide, the book on the shelf, shows what each level brings. Your popcorn is saved until then.',
  },
};

export const popcornLaunchTitle = (lang: string | undefined) => (lang?.startsWith('pt') ? COPY.pt : COPY.en).header;

const PopcornLaunchCard: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  const { i18n } = useTranslation();
  const copy = i18n.language?.startsWith('pt') ? COPY.pt : COPY.en;
  // null = ainda perguntando; o jogo responde "closed" para quem não tem a pipoqueira
  const [canPlay, setCanPlay] = useState<boolean | null>(null);
  // quantos títulos (filmes e séries com nota) faltam para os 100, a mesma conta do popcorn_allowed
  const [missing, setMissing] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchPopcorn()
      .then(() => alive && setCanPlay(true))
      .catch((error) => alive && setCanPlay(error instanceof PopcornError && error.code === 'closed' ? false : true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (canPlay !== false) return undefined;
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id;
      if (!uid) return;
      const { count } = await supabase
        .from('user_movies')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', uid)
        .not('rating', 'is', null)
        .in('media_type', ['movie', 'tv']);
      if (alive && typeof count === 'number') setMissing(Math.max(0, NEEDED_RATINGS - count));
    })();
    return () => {
      alive = false;
    };
  }, [canPlay]);

  return (
    <div
      className="mt-3 rounded-2xl px-4 pt-5 pb-4 text-center"
      style={{ background: 'radial-gradient(circle at 50% 0%, #3a2a14, #120d1f 72%)', boxShadow: 'inset 0 0 0 1.5px rgba(243,231,201,0.35)' }}
    >
      <div className="flex items-end justify-center gap-4" style={{ imageRendering: 'pixelated' }} aria-hidden>
        <Bag scale={3} />
        <Kernel scale={3} />
        <FishSprite species="clown" scale={3} />
      </div>
      <p className="mt-3 text-[20px] font-black leading-tight" style={{ color: '#F3E7C9' }}>
        {copy.title}
      </p>
      <p className="mt-2 mx-auto max-w-sm text-[13.5px] leading-relaxed" style={{ color: '#E4DDF7' }}>
        {copy.body}
      </p>
      <p className="mt-2 text-[13px] font-semibold" style={{ color: '#FFE8A3' }}>
        {copy.gift}
      </p>
      {canPlay === false ? (
        <p className="mt-3 mx-auto max-w-sm text-[13px] leading-relaxed" style={{ color: '#C9C2DE' }}>
          {copy.locked(missing)}
        </p>
      ) : (
        <button
          type="button"
          onClick={onPlay}
          disabled={canPlay === null}
          className={`mt-4 inline-flex items-center justify-center h-11 px-6 rounded-full text-[15px] font-bold transition disabled:opacity-60 ${FOCUS_RING}`}
          style={{ background: '#F3E7C9', color: '#1a1206' }}
        >
          {copy.play}
        </button>
      )}
    </div>
  );
};

export default PopcornLaunchCard;
