import React, { Suspense, lazy } from 'react';

// A porta dos banners vivos (03/12/2026, kits Aquário e Pântano Encantado).
// Quem desenha um banner põe <LiveBanner /> dentro dele, junto do <BannerFx />:
// nos banners comuns não aparece nada; nos vivos, a cena (canvas) é carregada
// sob demanda, só quando alguém usa um desses banners (o desenho, o CSS e a
// conversa com o banco ficam fora da abertura do site).

export const LIVE_BANNERS = ['aquarium', 'swamp'] as const;
export type LiveBannerKind = (typeof LIVE_BANNERS)[number];
export const isLiveBanner = (id?: string | null): id is LiveBannerKind => !!id && (LIVE_BANNERS as readonly string[]).includes(id);

const Stage = lazy(() => import('./LiveBannerStage'));
const Ambient = lazy(() => import('./LiveBannerStage').then((m) => ({ default: m.LiveBannerAmbient })));

interface LiveBannerProps {
  banner?: string | null;
  // o dono do banner: arruma o aquário (cada um é único) e, com live, lê o estado dele
  ownerId?: string | null;
  // o cartão do perfil: os peixes e o sapo de verdade, com toque
  live?: boolean;
  // um quadro só (as miniaturas do Personalizar)
  still?: boolean;
}

export const LiveBanner: React.FC<LiveBannerProps> = ({ banner, ownerId = null, live = false, still = false }) => {
  if (!isLiveBanner(banner)) return null;
  return (
    <Suspense fallback={null}>
      <Stage banner={banner} ownerId={ownerId} live={live} still={still} />
    </Suspense>
  );
};

// A luz e os bichos no resto do cartão do perfil (atrás do nome e da bio).
export const LiveBannerAmbient: React.FC<{ banner?: string | null }> = ({ banner }) => {
  if (!isLiveBanner(banner)) return null;
  return (
    <Suspense fallback={null}>
      <Ambient banner={banner} />
    </Suspense>
  );
};

export default LiveBanner;
