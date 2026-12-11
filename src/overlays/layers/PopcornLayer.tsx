// A camada `popcorn`: os modais da Pipoqueira e do Aquário (11/12/2026).
//   overlays.open('popcorn', {})               a Pipoqueira (a máquina e a banca da Cobra)
//   overlays.open('popcorn', { tab: 'tank' })  o Aquário (o vidro e o lago)
// São dois modais separados (pedido do Bruno, 10/12/2026, 21h08); a aba pedida
// diz qual abre. Hoje quem abre é o estúdio: a pipoqueira e o robô, e o aquário
// (personaWorld/useStudioDoors.tsx).
import React, { useEffect } from 'react';
import PopcornSheet from '../../components/popcorn/PopcornSheet';
import { useAuth } from '../../lib/auth';
import { useLayer } from '../hooks';
import type { PopcornParams } from '../registry';

const PopcornLayer: React.FC<{ params: PopcornParams }> = ({ params }) => {
  const layer = useLayer();
  const { session } = useAuth();
  const signedIn = !!session?.user?.id;
  const close = layer.close;
  // sem conta não há jogo: a camada sai
  useEffect(() => {
    if (!signedIn) close();
  }, [signedIn, close]);
  if (!signedIn) return null;
  return <PopcornSheet open={layer.open} onClose={close} initialTab={params.tab} />;
};

export default PopcornLayer;
