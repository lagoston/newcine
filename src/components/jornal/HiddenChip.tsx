import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { ChipFace } from '../posterJackpot/Chips';
import type { JornalChip } from '../../lib/jornal';

// A ficha escondida numa edição do jornal (07/12/2026). Pedido do Bruno: "em
// todas as futuras edições do jornal que sairem, automaticamente uma ficha do
// jackpot, seja ela basica ou especial (com essa ultima sendo mais rara)
// ficarem escondidas em algum lugar da edição que varia toda edição. Ao clicar
// nela o usuário ganha a ficha; porém versões "antigas" do jornal não devem
// perder a ficha na perspectiva do usuário que quer re-ler."
//
// Pequena (uma ficha de 22 px, torta pela semente da edição), dá uma
// chacoalhada de vez em quando. Pega: gira, sobe um "+1" e fica no lugar,
// apagada e com um ✓ (quem relê a edição continua vendo a ficha, sua). O lugar
// é escolhido em JornalEdition; quem pega (e os avisos) é a página do jornal.

export interface HiddenChipView extends JornalChip {
  busy?: boolean;
}

const COPY = {
  pt: {
    normal: 'Uma ficha do Poster Jackpot escondida nesta edição. Toque para pegar.',
    special: 'Uma ficha especial do Poster Jackpot escondida nesta edição. Toque para pegar.',
    claimed: 'A ficha escondida desta edição já é sua.',
  },
  en: {
    normal: 'A Poster Jackpot chip hidden in this issue. Tap to grab it.',
    special: 'A special Poster Jackpot chip hidden in this issue. Tap to grab it.',
    claimed: "This issue's hidden chip is already yours.",
  },
};

export default function HiddenChip({ chip, spot, lang, onClaim }: { chip: HiddenChipView; spot: string; lang: 'pt' | 'en'; onClaim?: () => void }) {
  const c = COPY[lang];
  // a ficha acabou de ser pega aqui (e não chegou já pega): gira e sobe o +1
  const [pop, setPop] = useState(false);
  const was = useRef(chip.claimed);
  useEffect(() => {
    if (chip.claimed && !was.current) {
      setPop(true);
      const id = window.setTimeout(() => setPop(false), 1400);
      was.current = true;
      return () => window.clearTimeout(id);
    }
    was.current = chip.claimed;
  }, [chip.claimed]);
  // torta pela semente: de -24° a +24°, a mesma em toda leitura
  const tilt = (chip.seed % 49) - 24;
  const label = chip.claimed ? c.claimed : chip.kind === 'special' ? c.special : c.normal;
  return (
    <button
      type="button"
      onClick={onClaim}
      disabled={chip.busy}
      aria-label={label}
      title={label}
      className={`jn-chip jn-chip-at-${spot.replace(/\d+$/, '')} ${chip.claimed ? 'is-claimed' : ''} ${pop ? 'is-pop' : ''}`}
      style={{ ['--jn-chip-tilt' as string]: `${tilt}deg` }}
      data-jornal-chip={spot}
      data-jornal-chip-kind={chip.kind}
      data-jornal-chip-claimed={chip.claimed ? '1' : undefined}
    >
      <span className="jn-chip-coin" aria-hidden>
        <ChipFace kind={chip.kind} className="w-full h-full" />
      </span>
      {chip.claimed && (
        <span className="jn-chip-check" aria-hidden>
          <Check className="w-2.5 h-2.5" strokeWidth={3.5} />
        </span>
      )}
      {pop && (
        <span className="jn-chip-plus" aria-hidden>
          +1
        </span>
      )}
    </button>
  );
}
