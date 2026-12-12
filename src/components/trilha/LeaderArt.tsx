import React, { useMemo } from 'react';
import type { Leader } from '../../lib/trilha';
import { drawMoth, mothScale, type MothSpec } from '../personaWorld/draw';
import { usePatronus } from '../patronus/patronus';
import { sprite } from '../popcorn/pixel';
import { LarvaArt } from './art';

// O líder do grupo: a MESMA mariposa da pessoa (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria". No
// projeto do jogo, quem lidera o grupo é a mariposa da Persona de cada um, e
// não um boneco genérico: a asa do humor mais forte, as faixas e as pintas são
// as da cabine (o modal Sua Persona).
//
// O jeito barato: a receita da mariposa (MothSpec) já fica guardada pelo
// Patrono (patronus.ts): 10 minutos na memória e a última no aparelho. Então,
// para quem já abriu um título ou a própria Persona, o desenho sai na hora,
// sem baixar o estúdio de novo. Só no primeiro uso de um aparelho o Patrono
// busca a cena (uma vez) e a guarda.
//
// O desenho é o da cabine (drawMoth), em cor, no modo chapado que o Patrono
// usa para tamanhos pequenos. Todo mundo sai do mesmo tamanho, qualquer que
// seja o nível (a meia envergadura é dividida por mothScale). Dois quadros (a
// asa aberta e a asa fechando) que o CSS alterna; com "reduzir movimento" ou
// `still`, fica a asa aberta.
//
// Lagarta (ainda sem Persona) ou mariposa indisponível: a lagarta do art.tsx.

// meia envergadura em pontos do desenho
const SPAN = 8;
const PAD = 2;
const W = SPAN * 2 + PAD * 2 + 2;
const H = SPAN * 2 + PAD * 2 + 1;

const keyOf = (spec: MothSpec): string =>
  `${spec.shape}.${spec.third}.${spec.stage}.${spec.bands.map((b) => `${b.letter}${Math.round(b.upTo * 100)}`).join('')}.${spec.eyes.map((e) => `${e.letter}${e.gold ? 1 : 0}`).join('')}`;

function mothCanvas(spec: MothSpec, flap: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawMoth(ctx, PAD + SPAN + 1, PAD + SPAN, SPAN / mothScale(spec.stage), spec, flap, true);
  return canvas;
}

const LeaderArt: React.FC<{ leader: Leader; userId: string; scale?: number; className?: string; still?: boolean }> = ({ leader, userId, scale = 2, className = '', still = false }) => {
  const moth = leader.kind === 'moth';
  const { spec, settled } = usePatronus(moth ? userId : null);
  const frames = useMemo(() => {
    if (!spec) return null;
    const id = keyOf(spec);
    const open = sprite(`trilha-leader:${id}:1`, () => mothCanvas(spec, 1));
    const shut = sprite(`trilha-leader:${id}:0`, () => mothCanvas(spec, 0.62));
    return open ? { open, shut } : null;
  }, [spec]);

  const size: React.CSSProperties = { width: W * scale, height: H * scale };
  // a receita ainda está chegando: guarda o lugar, para nada pular quando ela vier
  if (moth && !settled) return <span className={`tr-leader ${className}`} style={size} aria-hidden />;
  if (!moth || !frames) return <LarvaArt scale={scale} className={className} />;
  return (
    <span className={`tr-leader ${still ? 'is-still' : ''} ${className}`} style={size} aria-hidden>
      <img src={frames.open.url} alt="" draggable={false} className="tr-leader-a" />
      {frames.shut ? <img src={frames.shut.url} alt="" draggable={false} className="tr-leader-b" /> : null}
    </span>
  );
};

export default LeaderArt;
