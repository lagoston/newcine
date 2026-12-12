import React, { useMemo } from 'react';
import { anyFishGrid, fishCanvas, type AnySpecies, type FishSize } from '../liveBanners/fishMore';
import { decorSprite } from '../liveBanners/decorArt';
import { chipSprite } from '../liveBanners/kit';
import type { Sky } from '../../lib/popcorn';
import { Grid, INK, sprite, type Sprite } from './pixel';
import { algaeGrid, bagGrid, baitGrid, bobberGrid, burstCanvas, cartGrid, cobraGrid, guideGrid, junkGrid, kernelGrid, robotGrid, signGrid, skyGrid, ticketGrid, weatherGrid, zimaGrid, zoneGrid } from './sprites';
import type { Zone } from './species';
// 12/12/2026: a canoa, o dado e os itens comuns da Trilha do Brejo na vitrine da Cobra (os desenhos são os do jogo)
import { canoeGrid, dieGrid, itemGrid } from '../trilha/sprites';

// Os desenhos do modal da Pipoqueira e do Aquário, como peças do React (11/12/2026).
//
// Pedido do Bruno (10/12/2026): a Cobra "com bigode no estilo rubber hose
// cuphead misturado com habbo" e, vendo a primeira versão em traço liso
// (21h09): "apenas quero a textura da arte coerente com o todo".
//
// Por isso TUDO aqui é pixel, na mesma grade dos peixes: os personagens
// (sprites.ts, dois quadros cada um), os ícones, o céu, as regiões do lago. A
// tela amplia cada ponto por um número inteiro (--pop-px nos personagens; 2 ou
// 3 nos ícones), sem suavizar.

export { INK };
export const CREAM = '#F3E7C9';

const sized = (art: Sprite, scale: number): React.CSSProperties => ({ width: art.w * scale, height: art.h * scale });

// Um desenho parado, ampliado sem suavizar.
const Pixel: React.FC<{ id: string; make: () => HTMLCanvasElement | Grid | null; scale: number; className?: string }> = ({ id, make, scale, className = '' }) => {
  const art = useMemo(() => sprite(id, make), [id, make]);
  if (!art) return null;
  return <img src={art.url} alt="" aria-hidden draggable={false} className={`pop-pixel ${className}`} style={sized(art, scale)} />;
};

// Um personagem de dois quadros. O CSS troca um pelo outro ("de dois em dois")
// e, com "reduzir movimento", fica no primeiro. O tamanho vem de --pop-px.
const Actor: React.FC<{ id: string; frame: (n: number) => Grid; className?: string }> = ({ id, frame, className = '' }) => {
  const a = useMemo(() => sprite(`${id}:0`, () => frame(0)), [id, frame]);
  const b = useMemo(() => sprite(`${id}:1`, () => frame(1)), [id, frame]);
  if (!a) return null;
  return (
    <span className={`pop-actor ${className}`} style={{ '--w': a.w, '--h': a.h } as React.CSSProperties} aria-hidden>
      <img src={a.url} alt="" draggable={false} className="pop-f0" />
      {b ? <img src={b.url} alt="" draggable={false} className="pop-f1" /> : null}
    </span>
  );
};

// A pipoqueira. `level` = saquinhos prontos (enche o vidro); `cooking` = ainda estourando.
export const Cart: React.FC<{ level: number; cap: number; cooking: boolean; happy?: boolean }> = ({ level, cap, cooking, happy = false }) => {
  const frame = useMemo(() => (n: number) => cartGrid(level, cap, cooking, happy, n), [level, cap, cooking, happy]);
  return <Actor id={`cart:${level}:${cap}:${cooking}:${happy}`} frame={frame} className={`pop-cart ${cooking ? 'is-cooking' : ''}`} />;
};

// A Cobra atrás da banca: chapéu-coco, bigodão, a ponta do rabo de luva.
export const Cobra: React.FC = () => <Actor id="cobra" frame={cobraGrid} className="pop-cobra" />;

// O robô pipoqueiro: lata, barriga de saquinho, antena de lâmpada.
export const Robot: React.FC<{ off?: boolean }> = ({ off = false }) => {
  const frame = useMemo(() => (n: number) => robotGrid(n, off), [off]);
  return <Actor id={`robot:${off}`} frame={frame} className={`pop-robot ${off ? 'is-off' : ''}`} />;
};

// O Zima Blue: o limpador do aquário de quem trouxe um amigo (11/12/2026).
export const Zima: React.FC<{ off?: boolean }> = ({ off = false }) => {
  const frame = useMemo(() => (n: number) => zimaGrid(n, off), [off]);
  return <Actor id={`zima:${off}`} frame={frame} className={`pop-zima ${off ? 'is-off' : ''}`} />;
};

// Uma pipoca estourada (o símbolo do balão em cima da pipoqueira do estúdio).
export const Kernel: React.FC<{ scale?: number; className?: string }> = ({ scale = 2, className = '' }) => <Pixel id="kernel" make={kernelGrid} scale={scale} className={className} />;

// O saquinho de pipoca (a moeda do jogo).
const bagFull = () => bagGrid(false);
const bagEmpty = () => bagGrid(true);
export const Bag: React.FC<{ className?: string; empty?: boolean; scale?: number }> = ({ className = '', empty, scale = 2 }) => (
  <Pixel id={empty ? 'bag:empty' : 'bag'} make={empty ? bagEmpty : bagFull} scale={scale} className={`pop-bag ${empty ? 'is-empty' : ''} ${className}`} />
);

// A isca: a minhoca no anzol.
export const Bait: React.FC<{ className?: string; scale?: number }> = ({ className = '', scale = 2 }) => <Pixel id="bait" make={baitGrid} scale={scale} className={`pop-bait ${className}`} />;

// A ficha do Jackpot: o mesmo desenho de pixel que sobe no banner do aquário.
const CHIP_OF = { common: 'chip', special: 'special', legend: 'legend' } as const;
export const Chip: React.FC<{ kind: 'common' | 'special' | 'legend'; className?: string; scale?: number }> = ({ kind, className = '', scale = 2 }) => {
  const make = useMemo(() => () => chipSprite(CHIP_OF[kind]), [kind]);
  return <Pixel id={`chip:${kind}`} make={make} scale={scale} className={`pop-chip ${className}`} />;
};

// 11/12/2026: quanto um peixe vivo vale na banca, pelo tamanho: +1 ficha; o
// gigante, ainda +1 comum (dois comuns viram "+2")
export const Worth: React.FC<{ chip: 'common' | 'special' | 'legend'; giant: boolean }> = ({ chip, giant }) => (
  <span className="pop-btn-count">
    {giant && chip === 'common' ? '+2' : '+1'} <Chip kind={chip} />
    {giant && chip !== 'common' ? (
      <>
        {' '}
        +1 <Chip kind="common" />
      </>
    ) : null}
  </span>
);

// 11/12/2026: a escala de um peixe na lista do aquário, a mesma nos três
// tamanhos (para o crescimento aparecer) e com o gigante cabendo na caixa
export const listScale = (species: string): number => Math.max(2, Math.min(3, Math.floor(66 / anyFishGrid(species as AnySpecies, false, 0, 2).w)));

// 11/12/2026: `size` = o tamanho no aquário (0 filhote, 1 adulto, 2 gigante)
export const FishSprite: React.FC<{ species: string; scale?: number; className?: string; size?: FishSize }> = ({ species, scale = 3, className, size = 1 }) => {
  const make = useMemo(() => () => fishCanvas(species as AnySpecies, 0, size), [species, size]);
  return <Pixel id={`fish:${species}:${size}`} make={make} scale={scale} className={className} />;
};

// O céu do boletim.
export const SkyIcon: React.FC<{ sky: Sky; night?: boolean; scale?: number }> = ({ sky, night = false, scale = 3 }) => {
  const make = useMemo(() => () => skyGrid(sky, night), [sky, night]);
  return <Pixel id={`sky:${sky}:${night}`} make={make} scale={scale} className="pop-sky-icon" />;
};

// O desenho de cada região do lago e o que a superfície mostra.
export const ZoneArt: React.FC<{ zone: Zone }> = ({ zone }) => {
  const make = useMemo(() => () => zoneGrid(zone), [zone]);
  return <Pixel id={`zone:${zone}`} make={make} scale={3} className="pop-zone-art" />;
};
export const SignArt: React.FC<{ sign: 'ripple' | 'glint' | 'shadow' }> = ({ sign }) => {
  const frame = useMemo(() => (n: number) => signGrid(sign, n), [sign]);
  return <Actor id={`sign:${sign}`} frame={frame} className={`pop-sign pop-sign--${sign}`} />;
};
export const Junk: React.FC<{ kind: 'boot' | 'weeds' | 'can' }> = ({ kind }) => {
  const make = useMemo(() => () => junkGrid(kind), [kind]);
  return <Pixel id={`junk:${kind}`} make={make} scale={3} className="pop-found" />;
};
export const Bobber: React.FC = () => <Pixel id="bobber" make={bobberGrid} scale={3} className="pop-bobber" />;

// Fundos que o CSS usa como imagem (ampliados sem suavizar): os raios atrás da
// pipoqueira, a mancha de limo e o que cai sobre o lago.
const cssUrl = (art: Sprite | null) => (art ? `url(${art.url})` : 'none');
export const burstUrl = () => cssUrl(sprite('burst', burstCanvas));
export const algaeUrl = () => cssUrl(sprite('algae', algaeGrid));
export const weatherUrl = (sky: Sky) => cssUrl(sprite(`weather:${sky}`, () => weatherGrid(sky)));

// ---------------------------------------------------------------------------
// A vitrine da Cobra
// ---------------------------------------------------------------------------
type Rows = { rows: string[]; pal: Record<string, string> };
const TANK: Rows = {
  pal: { l: '#102A40', g: '#102A40', b: '#2F86C8', B: '#58A8E0', o: '#F2741F', w: '#FBF5EA', t: '#2F63E8', y: '#FFD23A', p: '#4F8A44', s: '#D9C08A', W: '#5B3B22', d: '#3A2616', h: '#E8B33C' },
  rows: [
    'llllllllllllllllllll',
    'gBBBBBBBBBBBBBBBBBBg',
    'gbbbbbbbbbbbbbbbbbbg',
    'gbbbowobbbbbbbbbbbbg',
    'gbbbbbbbbbbbbbbbbbbg',
    'gbbbbbbbbbbbyttbbbbg',
    'gbbpbbbbbbbbbbbbbbbg',
    'gbbpbbbbbbbbbbbbpbbg',
    'gbppbbbbbbbbbbbbpbbg',
    'gssssssssssssssssssg',
    'gggggggggggggggggggg',
    '.WWWWWWWWWWWWWWWWWW.',
    '.WdddddddWWdddddddW.',
    '.WddddddhWWhddddddW.',
    '.WdddddddWWdddddddW.',
    '.WWWWWWWWWWWWWWWWWW.',
  ],
};
// 12/12/2026: a Casinha do pântano saiu da Banca da Cobra (Bruno, 11/12/2026,
// 22h49: "A estufa sai da loja e entra uma canoa amarrada num cais com
// lanterna"). O desenho fica guardado para um evento (outhouseGrid, logo
// abaixo): hoje ninguém o usa, e o empacotador o deixa fora do site.
const OUTHOUSE: Rows = {
  pal: { r: '#3A2616', W: '#9A6A3A', d: '#6B4420', D: '#7D5230', m: '#120C18', h: '#E8B33C' },
  rows: [
    '.....rrrr.....',
    '...rrrrrrrr...',
    '.rrrrrrrrrrrr.',
    'rrrrrrrrrrrrrr',
    '.WdWWWWWWWWdW.',
    '.WdWDDDDDDWdW.',
    '.WdWDDmmDDWdW.',
    '.WdWDmmDDDWdW.',
    '.WdWDmmDDDWdW.',
    '.WdWDDmmDDWdW.',
    '.WdWDDDDDDWdW.',
    '.WdWDDDDDDWdW.',
    '.WdWDDDDDhWdW.',
    '.WdWDDDDDDWdW.',
    '.WdWDDDDDDWdW.',
    '.WdWDDDDDDWdW.',
    '.WWWWWWWWWWWW.',
  ],
};

function rowsGrid(art: Rows): Grid {
  const g = new Grid(Math.max(...art.rows.map((r) => r.length)), art.rows.length);
  g.rows(0, 0, art.rows, art.pal);
  return g;
}

// a casinha, desligada da vitrine em 12/12/2026 (guardada para um evento)
export const outhouseGrid = (): Grid => rowsGrid(OUTHOUSE);

// a tira de um banner (a água com dois peixes, ou a noite do pântano)
function stripCanvas(kind: 'aquarium' | 'swamp'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 40;
  c.height = 18;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  if (kind === 'aquarium') {
    ctx.fillStyle = '#2F86C8';
    ctx.fillRect(0, 0, 40, 18);
    ctx.fillStyle = '#58A8E0';
    ctx.fillRect(0, 0, 40, 3);
    ctx.fillStyle = '#D9C08A';
    ctx.fillRect(0, 15, 40, 3);
    ctx.drawImage(fishCanvas('clown'), 2, 2);
    ctx.drawImage(fishCanvas('tang'), 19, 5);
  } else {
    ctx.fillStyle = '#12261C';
    ctx.fillRect(0, 0, 40, 18);
    ctx.fillStyle = '#F4E9B0';
    ctx.fillRect(30, 2, 4, 4);
    ctx.fillStyle = '#0B1A12';
    ctx.fillRect(0, 12, 40, 6);
    ctx.fillStyle = '#2C5A3A';
    for (let x = 2; x < 40; x += 5) ctx.fillRect(x, 8 + (x % 3), 1, 6);
    ctx.fillStyle = '#4F8A44';
    ctx.fillRect(14, 13, 6, 1);
    ctx.fillRect(26, 15, 5, 1);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, 40, 1);
  ctx.fillRect(0, 17, 40, 1);
  ctx.fillRect(0, 0, 1, 18);
  ctx.fillRect(39, 0, 1, 18);
  return c;
}

const SHOP_ART: Record<string, () => HTMLCanvasElement | Grid | null> = {
  tank: () => rowsGrid(TANK),
  guide: guideGrid,
  ticket: ticketGrid,
  'chip-common': () => chipSprite('chip'),
  // 12/12/2026: a canoa da Trilha, de lanterna acesa (no lugar da casinha), e a prateleira da Trilha
  canoe: () => canoeGrid(true, 0),
  'trail-die': () => dieGrid(5),
  'trail-lantern': () => itemGrid('lantern'),
  'trail-boots': () => itemGrid('boots'),
  'trail-oar': () => itemGrid('oar'),
  'kit-aquarium': () => stripCanvas('aquarium'),
  'kit-swamp': () => stripCanvas('swamp'),
};
export const ShopSprite: React.FC<{ item: string; scale?: number; className?: string }> = ({ item, scale = 3, className }) => {
  const make = useMemo(() => SHOP_ART[item] ?? (() => decorSprite(item)), [item]);
  return <Pixel id={`shop:${item}`} make={make} scale={scale} className={className} />;
};
