import React, { Suspense, lazy } from 'react';
import { frames, type FrameId } from '../../lib/frames';
import { GhostRiderFrame } from '../GhostRiderFrame';
import { KitFrame, type KitFrameId } from './KitFrame';

// 03/12/2026: o vidro do Aquário e a madeira do Pântano Encantado moram num
// pedaço à parte (com o CSS deles), carregado só quando alguém usa.
const LiveKitFrame = lazy(() => import('./LiveKitFrame'));

// As molduras que são componente (11/11/2026): o Motoqueiro Fantasma (giro
// para a caveira) e os quatro kits da Cobra (cada um com a sua segunda
// face). Quem desenha avatar pergunta frameUsesComponent() e, se vier algo,
// usa este componente no lugar da foto com a classe da moldura.

interface FlipFrameProps {
  frameId: string;
  src: string;
  alt?: string;
  size: number;
  className?: string;
  // 11/12/2026: de quem é a foto (a moldura do Aquário mostra os peixes dele)
  ownerId?: string | null;
}

export const FlipFrame: React.FC<FlipFrameProps> = ({ frameId, src, alt = '', size, className = '', ownerId = null }) => {
  const frame = frames[frameId as FrameId];
  if (frame && 'component' in frame && frame.component === 'LiveKitFrame') {
    const fallback = (
      <span className={`block shrink-0 rounded-full overflow-hidden ${className}`} style={{ width: size, height: size }}>
        <img src={src || '/placeholder.svg'} alt={alt} className="w-full h-full object-cover" loading="lazy" decoding="async" />
      </span>
    );
    return (
      <Suspense fallback={fallback}>
        <LiveKitFrame kit={frame.id as 'aquarium' | 'swamp'} src={src} alt={alt} size={size} className={className} ownerId={ownerId} />
      </Suspense>
    );
  }
  if (frame && 'component' in frame && frame.component === 'KitFrame') {
    return <KitFrame kit={frame.id as KitFrameId} src={src} alt={alt} size={size} className={className} />;
  }
  return <GhostRiderFrame src={src} alt={alt} size={size} className={className} />;
};

export default FlipFrame;
