// A camada `trilha`: o modal da Trilha do Brejo, o jogo do pântano (12/12/2026).
//   overlays.open('trilha', {})                 abre no Mapa
//   overlays.open('trilha', { tab: 'party' })   abre no Grupo ('album' = no Álbum)
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero". Quem abre
// é o estúdio (a canoa comprada na Banca da Cobra).
import React, { useEffect } from 'react';
import TrilhaSheet from '../../components/trilha/TrilhaSheet';
import { useAuth } from '../../lib/auth';
import { useLayer } from '../hooks';
import type { TrilhaParams } from '../registry';

const TrilhaLayer: React.FC<{ params: TrilhaParams }> = ({ params }) => {
  const layer = useLayer();
  const { session } = useAuth();
  const signedIn = !!session?.user?.id;
  const close = layer.close;
  // sem conta não há jogo: a camada sai
  useEffect(() => {
    if (!signedIn) close();
  }, [signedIn, close]);
  if (!signedIn) return null;
  return <TrilhaSheet open={layer.open} onClose={close} initialTab={params.tab} />;
};

export default TrilhaLayer;
