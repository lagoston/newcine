import React from 'react';
import { useTranslation } from 'react-i18next';
import { plural, popCopy } from './copy';
import { Kernel } from './art';
import '../../styles/popBalloon.css';

// O balão em cima da pipoqueira do estúdio (11/12/2026).
//
// Pedido do Bruno (10/12/2026, 22h35): "O símbolo na pipoqueira deve ser
// parecido com o da ficha do jackpot em estilo de origem, porém com o símbolo
// de uma duas ou três pipocas".
//
// É o mesmo balão da ficha do dia da máquina do Jackpot (o vidro azul-noite
// com aro de ouro, as estrelas, o brilho que passa e o rabicho apontando para
// o móvel; as classes pj-daily* de posterJackpot.css), só que no lugar da
// ficha vêm as pipocas: uma por saquinho pronto na bandeja, até três. Tocar
// abre a Pipoqueira. Este arquivo só baixa para quem tem saquinho esperando.

const PopBalloon: React.FC<{ ready: number; onOpen: () => void }> = ({ ready, onOpen }) => {
  const { i18n } = useTranslation();
  const n = Math.max(1, Math.min(3, ready));
  return (
    <div className="pop-balloon absolute z-20">
      <div className="pj-daily-anchor pop-balloon-anchor">
        <div className="pj-daily-float">
          <button type="button" className="pj-daily pop-balloon-pill" aria-label={plural(popCopy(i18n.language).machine.ready, ready)} onClick={onOpen}>
            <span className="pj-daily-clip" aria-hidden>
              <span className="pj-stars" />
              <span className="pj-daily-sheen" />
            </span>
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className="pj-daily-coin" aria-hidden>
                <Kernel scale={2} className="pop-balloon-kernel" />
              </span>
            ))}
            <span className="pj-daily-tail pop-balloon-tail" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PopBalloon;
