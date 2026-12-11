import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PopcornError, harvestPopcorn, popcornChanged } from '../../lib/popcorn';
import { pokeItem } from '../personaWorld/pixel';
import { fill, plural, popCopy } from './copy';
import { FishSprite, Kernel } from './art';
import { say } from './ui';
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
// 11/12/2026, 18h41 (Bruno: "A pipoca não está podendo ser colhida apenas com
// um toque no balão como no jackpot, corrija. Inclusive ao invés de
// apresentar 3 ícones de pipoca lado a lado na pipoca acumulada, os apresente
// sobrepostos com uma leve borda lateral de maneira estética"): tocar no
// balão colhe ali mesmo, sem abrir o modal. O balão estoura em faíscas, sobe
// o "+N" com uma pipoca, o aviso diz quantas entraram e a pipoqueira mexe; o
// estúdio relê a sala (o balão some porque a bandeja ficou vazia). As pipocas
// ficam em pilha, uma por cima da outra, cada uma com um filete escuro do lado
// (popBalloon.css). Se o banco disser que não há nada pronto, só relê a sala;
// qualquer outro problema abre o modal da Pipoqueira, que explica.
//
// E (10/12, 23h46: "será que o usuário sabe o risco de não alimenta-los?") o
// mesmo balão, de aro vermelho, em cima do aquário quando há peixe com fome:
// um medalhão por peixe faminto (até três), com o desenho dele, lado a lado.
// Tocar nele abre o modal do Aquário. Este arquivo só baixa para quem tem algo
// esperando.

type Props = { ready: number; hungry?: undefined; onOpen: () => void } | { ready?: undefined; hungry: { count: number; fish: string[] }; onOpen: () => void };

// as faíscas do estouro, nas cores da pipoca (as mesmas contas do balão do Jackpot)
const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  const dist = 30 + (i % 3) * 12;
  return {
    dx: `${Math.round(Math.cos(angle) * dist * 1.4)}px`,
    dy: `${Math.round(Math.sin(angle) * dist)}px`,
    s: `${6 + (i % 3) * 3}px`,
    c: i % 4 === 0 ? '#FFFFFF' : i % 2 ? '#FFF4D6' : '#F4C454',
    delay: `${(i % 4) * 0.025}s`,
  };
});

const PopBalloon: React.FC<Props> = ({ ready, hungry, onOpen }) => {
  const { i18n } = useTranslation();
  const c = popCopy(i18n.language);
  const n = Math.max(1, Math.min(3, hungry ? hungry.count : (ready ?? 1)));
  const label = hungry ? plural(c.tank.hungryShort, hungry.count) : fill(c.machine.harvestTap, { what: plural(c.machine.ready, ready ?? 0) });
  // idle → busy (o banco colhendo) → done (estourou; espera a sala ser relida)
  const [step, setStep] = useState<'idle' | 'busy' | 'done'>('idle');
  const [got, setGot] = useState(0);
  // a bandeja mudou (outro saquinho ficou pronto depois): o balão volta a valer
  useEffect(() => setStep('idle'), [ready]);

  const tap = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (hungry) {
      onOpen();
      return;
    }
    if (step !== 'idle') return;
    setStep('busy');
    pokeItem('robot');
    try {
      const out = await harvestPopcorn();
      setGot(out.got);
      setStep('done');
      navigator.vibrate?.(18);
      say(plural(c.machine.got, out.got));
      // a sala é relida depois do estouro (o balão some com a bandeja vazia)
      window.setTimeout(() => popcornChanged(), 900);
    } catch (error) {
      setStep('idle');
      if (error instanceof PopcornError && error.code === 'not_ready') {
        popcornChanged();
        return;
      }
      onOpen();
    }
  };

  return (
    <div className={`pop-balloon absolute z-20 ${hungry ? 'pop-balloon--hungry' : 'pop-balloon--ready'} ${step === 'done' ? 'is-popped' : ''}`}>
      <div className="pj-daily-anchor pop-balloon-anchor">
        <div className="pj-daily-float">
          <button type="button" className="pj-daily pop-balloon-pill" aria-label={label} aria-busy={step === 'busy'} disabled={step === 'done'} onClick={tap}>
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
      {step === 'done' ? (
        <span className="pop-balloon-burst" aria-hidden>
          {SPARKS.map((spark, i) => (
            <span
              key={i}
              className="pj-spark pop-balloon-spark"
              style={{ ['--dx' as string]: spark.dx, ['--dy' as string]: spark.dy, ['--s' as string]: spark.s, ['--c' as string]: spark.c, ['--delay' as string]: spark.delay, ['--d' as string]: '0.75s' }}
            />
          ))}
          <span className="pop-balloon-gain">
            +{got} <Kernel scale={2} className="pop-balloon-kernel" />
          </span>
        </span>
      ) : null}
    </div>
  );
};

export default PopBalloon;
