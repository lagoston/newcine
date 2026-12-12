import React, { useMemo } from 'react';
import type { CharId, EnemyId, ItemId, RegionId, TileKind, TrapId } from '../../lib/trilha';
import { Grid, sprite, type Sprite } from '../popcorn/pixel';
import { bannerGrid, canoeGrid, charGrid, chestGrid, dieGrid, enemyGrid, itemGrid, larvaGrid, markGrid, starGrid, tileGrid, trapGrid, wormGrid } from './sprites';

// Os desenhos da Trilha do Brejo como peças do React (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// É o mesmo molde da Pipoqueira (popcorn/art.tsx): cada desenho nasce numa
// grade pequena (sprites.ts), vira imagem uma vez só (o `sprite()` guarda pela
// chave, aqui sempre com o prefixo "tr:" para não bater com as da Pipoqueira)
// e a tela amplia cada ponto por um número inteiro, sem suavizar. As classes
// são as que já existem em styles/popcorn.css (pop-pixel, pop-actor, pop-f0,
// pop-f1): nenhum CSS novo é preciso para os dois quadros funcionarem.

const sized = (art: Sprite, scale: number): React.CSSProperties => ({ width: art.w * scale, height: art.h * scale });

// Um desenho parado, ampliado sem suavizar.
const Pixel: React.FC<{ id: string; make: () => Grid; scale: number; className?: string }> = ({ id, make, scale, className = '' }) => {
  const art = useMemo(() => sprite(id, make), [id, make]);
  if (!art) return null;
  return <img src={art.url} alt="" aria-hidden draggable={false} className={`pop-pixel ${className}`} style={sized(art, scale)} />;
};

// Um personagem de dois quadros: o CSS da Pipoqueira troca um pelo outro e, com
// "reduzir movimento", fica no primeiro. Lá o tamanho vem de --pop-px no CSS;
// aqui quem chama escolhe a escala, então --pop-px vai no próprio elemento.
const Actor: React.FC<{ id: string; frame: (n: number) => Grid; scale: number; className?: string }> = ({ id, frame, scale, className = '' }) => {
  const a = useMemo(() => sprite(`${id}:0`, () => frame(0)), [id, frame]);
  const b = useMemo(() => sprite(`${id}:1`, () => frame(1)), [id, frame]);
  if (!a) return null;
  return (
    <span className={`pop-actor ${className}`} style={{ '--w': a.w, '--h': a.h, '--pop-px': `${scale}px` } as React.CSSProperties} aria-hidden>
      <img src={a.url} alt="" draggable={false} className="pop-f0" />
      {b ? <img src={b.url} alt="" draggable={false} className="pop-f1" /> : null}
    </span>
  );
};

// Um companheiro. `still` = só o primeiro quadro (nas listas compridas, para
// não ter dezenas de figuras piscando ao mesmo tempo). Parado, é uma imagem
// simples: o pop-f0 sozinho sumiria na metade do tempo.
export const CharArt: React.FC<{ id: CharId; scale?: number; className?: string; still?: boolean }> = ({ id, scale = 2, className = '', still = false }) => {
  const frame = useMemo(() => (n: number) => charGrid(id, n), [id]);
  const first = useMemo(() => () => charGrid(id, 0), [id]);
  if (still) return <Pixel id={`tr:char:${id}:0`} make={first} scale={scale} className={`tr-char tr-char--${id} ${className}`} />;
  return <Actor id={`tr:char:${id}`} frame={frame} scale={scale} className={`tr-char tr-char--${id} ${className}`} />;
};

// Um inimigo (virado para a esquerda, de frente para o grupo).
export const EnemyArt: React.FC<{ id: EnemyId; scale?: number; className?: string }> = ({ id, scale = 2, className = '' }) => {
  const frame = useMemo(() => (n: number) => enemyGrid(id, n), [id]);
  return <Actor id={`tr:enemy:${id}`} frame={frame} scale={scale} className={`tr-enemy tr-enemy--${id} ${className}`} />;
};

// A lagarta: o líder de quem ainda não tem mariposa.
export const LarvaArt: React.FC<{ scale?: number; className?: string }> = ({ scale = 2, className = '' }) => <Actor id="tr:larva" frame={larvaGrid} scale={scale} className={`tr-larva ${className}`} />;

export const ItemArt: React.FC<{ id: ItemId; scale?: number; className?: string }> = ({ id, scale = 2, className = '' }) => {
  const make = useMemo(() => () => itemGrid(id), [id]);
  return <Pixel id={`tr:item:${id}`} make={make} scale={scale} className={`tr-item ${className}`} />;
};

export const TrapArt: React.FC<{ id: TrapId; scale?: number; className?: string }> = ({ id, scale = 2, className = '' }) => {
  const make = useMemo(() => () => trapGrid(id), [id]);
  return <Pixel id={`tr:trap:${id}`} make={make} scale={scale} className={`tr-trap ${className}`} />;
};

// O ícone grande de uma casa do mapa.
export const TileIcon: React.FC<{ kind: TileKind | 'hidden' | 'start'; scale?: number; className?: string }> = ({ kind, scale = 2, className = '' }) => {
  const make = useMemo(() => () => tileGrid(kind), [kind]);
  return <Pixel id={`tr:tile:${kind}`} make={make} scale={scale} className={`tr-tile-icon ${className}`} />;
};

const chestShut = () => chestGrid(false);
const chestOpen = () => chestGrid(true);
export const ChestArt: React.FC<{ open?: boolean; scale?: number; className?: string }> = ({ open = false, scale = 3, className = '' }) => (
  <Pixel id={open ? 'tr:chest:open' : 'tr:chest'} make={open ? chestOpen : chestShut} scale={scale} className={`tr-chest ${open ? 'is-open' : ''} ${className}`} />
);

// O dado: faces 1 a 6; qualquer outro número (0) = girando.
export const Die: React.FC<{ face: number; scale?: number; className?: string }> = ({ face, scale = 3, className = '' }) => {
  const n = face >= 1 && face <= 6 ? Math.round(face) : 0;
  const make = useMemo(() => () => dieGrid(n), [n]);
  return <Pixel id={`tr:die:${n}`} make={make} scale={scale} className={`tr-die ${n ? '' : 'is-rolling'} ${className}`} />;
};

// A canoa no cais (a loja e o topo do modal). `lit` = a lanterna acesa.
export const CanoeArt: React.FC<{ lit?: boolean; scale?: number; className?: string }> = ({ lit = false, scale = 3, className = '' }) => {
  const frame = useMemo(() => (n: number) => canoeGrid(lit, n), [lit]);
  return <Actor id={`tr:canoe:${lit}`} frame={frame} scale={scale} className={`tr-canoe ${lit ? 'is-lit' : ''} ${className}`} />;
};

// A minhoca (a isca).
export const Worm: React.FC<{ scale?: number; className?: string }> = ({ scale = 2, className = '' }) => <Pixel id="tr:worm" make={wormGrid} scale={scale} className={`tr-worm ${className}`} />;

const starOn = () => starGrid(true);
const starOff = () => starGrid(false);
export const Star: React.FC<{ on?: boolean; scale?: number }> = ({ on = true, scale = 2 }) => <Pixel id={on ? 'tr:star:on' : 'tr:star:off'} make={on ? starOn : starOff} scale={scale} className={`tr-star ${on ? 'is-on' : ''}`} />;

// A marca de expedição vencida.
export const Mark: React.FC<{ scale?: number; className?: string }> = ({ scale = 2, className = '' }) => <Pixel id="tr:mark" make={markGrid} scale={scale} className={`tr-mark ${className}`} />;

// A faixa de cenário de uma região: ocupa a largura toda de onde estiver, então
// o tamanho não é um múltiplo inteiro e o "sem suavizar" vai no próprio estilo
// (a classe pop-pixel fixaria a largura do desenho).
export const RegionBanner: React.FC<{ region: RegionId; className?: string }> = ({ region, className = '' }) => {
  const art = useMemo(() => sprite(`tr:banner:${region}`, () => bannerGrid(region)), [region]);
  if (!art) return null;
  return <img src={art.url} alt="" aria-hidden draggable={false} className={`tr-banner tr-banner--${region} ${className}`} style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${art.w} / ${art.h}`, imageRendering: 'pixelated' }} />;
};
