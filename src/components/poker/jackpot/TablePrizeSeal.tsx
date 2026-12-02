import React from 'react';
import { useTranslation } from 'react-i18next';
import { Spade } from 'lucide-react';
// 04/11/2026: o selo importa o próprio CSS. O fundo de veludo (.pe-velvet) mora
// em pokerEntry.css, que só as telas do pôquer carregavam: dentro da gaveta do
// Jackpot, sem nenhuma tela do pôquer aberta antes, o selo aparecia sem fundo.
// O arquivo só tem seletores .pe-*, então não mexe em mais nada da gaveta.
import '../../../styles/pokerEntry.css';

// Selo "Pôster Poker" (03/11/2026): marca o pôster ganho no pôquer, que não
// entra em trocas (user_posters.tradeable = false). `size="xs"` cabe no canto
// de uma miniatura; `md` vai no detalhe do pôster, ao lado da raridade e do
// efeito. 02/12/2026 (pedido do Bruno: "precisa estar no mesmo padrão de
// tamanho das outras como 'brilho dourado' 'holográfico' e 'negativo'"): o `md`
// tem a medida do RarityTag e do EffectTag (posterJackpot/PosterArt.tsx), sem a
// sombra funda do veludo.
const TablePrizeSeal: React.FC<{ size?: 'xs' | 'md'; className?: string }> = ({ size = 'md', className = '' }) => {
  const { t } = useTranslation();
  const small = size === 'xs';
  return (
    <span
      className={`pe-velvet inline-flex items-center gap-1 rounded-full font-semibold leading-none ${small ? 'h-[18px] px-1.5 text-[9.5px]' : 'px-2 py-0.5 text-[11px]'} ${className}`}
      style={{ color: '#FFE8A3', ...(small ? null : { boxShadow: 'inset 0 0 0 1px rgba(244, 196, 84, 0.62)' }) }}
    >
      <Spade className={small ? 'w-2.5 h-2.5' : 'w-3 h-3 -ml-0.5'} aria-hidden />
      {t('pokerEntry.trades.seal')}
    </span>
  );
};

export default TablePrizeSeal;
