import React from 'react';
import { useTranslation } from 'react-i18next';
import { plural, popCopy } from './copy';
import { FishSprite, Kernel } from './art';
import '../../styles/popBalloon.css';

// Os balões do estúdio (11/12/2026).
//
// Pedido do Bruno (10/12/2026, 22h35): "O símbolo na pipoqueira deve ser
// parecido com o da ficha do jackpot em estilo de origem, porém com o símbolo
// de uma duas ou três pipocas".
//
// É o mesmo balão da ficha do dia da máquina do Jackpot (o vidro azul-noite
// com aro de ouro, as estrelas, o brilho que passa e o rabicho apontando para
// o móvel; as classes pj-daily* de posterJackpot.css), só que no lugar da
// ficha vêm as pipocas: uma por saquinho pronto na bandeja, até três.
//
// E (10/12, 23h46: "será que o usuário sabe o risco de não alimenta-los?") o
// mesmo balão, de aro vermelho, em cima do aquário quando há peixe com fome:
// um medalhão por peixe faminto (até três), com o desenho dele. Tocar abre o
// modal. Este arquivo só baixa para quem tem algo esperando.

type Props = { ready: number; hungry?: undefined; onOpen: () => void } | { ready?: undefined; hungry: { count: number; fish: string[] }; onOpen: () => void };

const PopBalloon: React.FC<Props> = ({ ready, hungry, onOpen }) => {
  const { i18n } = useTranslation();
  const c = popCopy(i18n.language);
  const n = Math.max(1, Math.min(3, hungry ? hungry.count : (ready ?? 1)));
  const label = hungry ? plural(c.tank.hungryShort, hungry.count) : plural(c.machine.ready, ready ?? 0);
  return (
    <div className={`pop-balloon absolute z-20 ${hungry ? 'pop-balloon--hungry' : ''}`}>
      <div className="pj-daily-anchor pop-balloon-anchor">
        <div className="pj-daily-float">
          <button type="button" className="pj-daily pop-balloon-pill" aria-label={label} onClick={onOpen}>
            <span className="pj-daily-clip" aria-hidden>
              <span className="pj-stars" />
              <span className="pj-daily-sheen" />
            </span>
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className="pj-daily-coin pop-balloon-coin" aria-hidden>
                {hungry ? (
                  <FishSprite species={hungry.fish[i % Math.max(1, hungry.fish.length)] ?? 'clown'} scale={1} className="pop-balloon-fish" />
                ) : (
                  <Kernel scale={2} className="pop-balloon-kernel" />
                )}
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
