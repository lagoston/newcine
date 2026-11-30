import React from 'react';
import PixelSprite from '../../pixel/PixelSprite';

// Os itens de estúdio que o pôquer dá, desenhados pequenos para a Coleção
// (30/11/2026). Pedido do Bruno: "os itens que podem ser liberados para o
// estúdio, a espingarda e o toca discos (que devem ficar escuros com
// interrogação no nome, itens que só serão descobertos quando o usuário
// conquista-los em jogo".
//
// São desenhos próprios, de frente, no mesmo traço e nas mesmas cores dos
// móveis do estúdio (personaWorld/cobraItems.ts e draw.ts): trazer o desenho
// de lá carregaria o estúdio inteiro para dentro do pôquer. Quem ainda não
// ganhou vê só o vulto (todas as cores viram uma só).

const TURNTABLE = [
  '..DDDDDDDDDDDDDDDD..',
  '..D..VVVVVV....sSD..',
  '..D.VVggggVV...sdD..',
  '..D.VggLLggV..s..D..',
  '..D.VggLlggV.s...D..',
  '..D.VVggggVV.....D..',
  '..D..VVVVVV...r..D..',
  '..DDDDDDDDDDDDDDDD..',
  '.WWWWWWWWWWWWWWWWWW.',
  '.WkRkYkGkBkOkkkkkkW.',
  '.WkRkYkGkBkOkkkkkkW.',
  '.WkRkYkGkBkOkkkkkkW.',
  '.wwwwwwwwwwwwwwwwww.',
  '.w................w.',
];
const TURNTABLE_COLORS: Record<string, string> = {
  D: '#2B2333',
  V: '#141019',
  g: '#2C2634',
  L: '#22C55E',
  l: '#86EFAC',
  s: '#C9CDD6',
  S: '#7B8090',
  d: '#7B8090',
  r: '#FF5A5F',
  W: '#6A4630',
  w: '#4E3222',
  k: '#2A1A14',
  R: '#E5484D',
  Y: '#F4C454',
  G: '#4ADE80',
  B: '#818CF8',
  O: '#FB923C',
};

// O rifle de parede, deitado nos dois ganchos de latão (as mesmas peças do estúdio).
const RIFLE = [
  '.................K.K............',
  '.................KKK......hhhhhB',
  '......ttttttttttGGGGGnnTTTTTTTTB',
  '......TTTTTTTTTTGGGGGnnTTTTTTTTB',
  'cccccccccccccccccGGGGnnTTTTTTTTB',
  '.ssssssssssssssssggggg.TTTTTTTTB',
  '.c.....................LLLLLLLL.',
  '........b................b......',
  '........y................y......',
];
const RIFLE_COLORS: Record<string, string> = {
  K: '#2E3139',
  c: '#2E3139',
  s: '#6C7282',
  t: '#A8683A',
  T: '#7A4A2A',
  G: '#3A3E48',
  g: '#8A90A0',
  n: '#5A341E',
  h: '#5A341E',
  L: '#A8683A',
  B: '#2A1A12',
  b: '#B8862B',
  y: '#F4C454',
};

const ART: Record<string, { rows: string[]; colors: Record<string, string> }> = {
  'studio-turntable': { rows: TURNTABLE, colors: TURNTABLE_COLORS },
  'studio-rifle': { rows: RIFLE, colors: RIFLE_COLORS },
};

const shadow = (colors: Record<string, string>, tone: string): Record<string, string> =>
  Object.fromEntries(Object.keys(colors).map((key) => [key, tone]));

// `hidden`: só o vulto (quem ainda não ganhou). Item que a tela não conhece
// (um novo no banco) vira uma caixa fechada.
const StudioPrizeArt: React.FC<{ id: string; hidden?: boolean; pixel?: number; className?: string }> = ({ id, hidden = false, pixel = 3, className = '' }) => {
  const art = ART[id];
  if (!art) {
    return (
      <PixelSprite
        rows={['.kkkkkkkk.', 'kBBBBBBBBk', 'kBbbbbbbBk', 'kkkkyykkkk', 'kBBByyBBBk', 'kBBBBBBBBk', 'kBBBBBBBBk', '.kkkkkkkk.']}
        palette={hidden ? { k: '#1A1210', B: '#1A1210', b: '#1A1210', y: '#1A1210' } : { k: '#2A1A12', B: '#7A4A2A', b: '#A8683A', y: '#F4C454' }}
        pixel={pixel}
        className={className}
      />
    );
  }
  return <PixelSprite rows={art.rows} palette={hidden ? shadow(art.colors, '#170F14') : art.colors} pixel={pixel} className={className} />;
};

export default StudioPrizeArt;
