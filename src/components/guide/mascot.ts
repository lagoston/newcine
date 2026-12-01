import { drawMentor, SPRITE_H, SPRITE_W, type PixelCtx } from '../oracleAcervo/mentorArt';
import { ORACLE_BY_ID } from '../../lib/oracleTheme';
import type { GuideWho } from '../../lib/guide/types';

// O mascote do Guia dos Oráculos (01/12/2026): o mentor em pixel da
// Biblioteca dos Oráculos (oracleAcervo/mentorArt.ts, 21 × 23), na cor do
// oráculo, com olhos grandes de "zoiudo" por cima. O Bruno pediu "no estilo do
// 'clips zoiudo' mascote do windows retrô que dava dicas": o Clippy era os
// olhos. Aqui cada olho é um quadrado de 4 × 4 de cantos cortados, branco, com
// a pupila de 2 × 2 que olha para o que a dica aponta.

export const MASCOT_W = SPRITE_W;
export const MASCOT_H = SPRITE_H;

// o canto de cima de cada olho, em pixels do desenho
const EYES: Record<GuideWho, [number, number][]> = {
  bogart: [
    [5, 6],
    [12, 6],
  ],
  fincher: [
    [4, 7],
    [13, 7],
  ],
  cypher: [
    [5, 5],
    [12, 5],
  ],
};
const INK = '#150E26';
const WHITE = '#FFFFFF';

// look: para onde as pupilas olham, de -1 a 1 em cada eixo
export function paintMascot(ctx: CanvasRenderingContext2D, who: GuideWho, look: [number, number], blink: boolean): void {
  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
  const tint = ORACLE_BY_ID[who].color;
  drawMentor(ctx as unknown as PixelCtx, who, 0, 0, tint, blink);
  EYES[who].forEach(([x, y]) => {
    if (blink) {
      // a pálpebra: a cor do bicho e um risco no meio
      ctx.fillStyle = tint;
      ctx.fillRect(x, y + 1, 4, 2);
      ctx.fillRect(x + 1, y, 2, 4);
      ctx.fillStyle = INK;
      ctx.fillRect(x, y + 2, 4, 1);
      return;
    }
    ctx.fillStyle = WHITE;
    ctx.fillRect(x, y + 1, 4, 2);
    ctx.fillRect(x + 1, y, 2, 4);
    const px = Math.max(0, Math.min(2, 1 + Math.round(look[0])));
    const py = Math.max(0, Math.min(2, 1 + Math.round(look[1])));
    ctx.fillStyle = INK;
    ctx.fillRect(x + px, y + py, 2, 2);
  });
}
