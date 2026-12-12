import { useEffect, useState } from 'react';
import type { Ctx } from './pixel';
import { festLevel, type FestLevel } from './festLevel';
import type { PersonaWorld } from '../../lib/personaWorld';
import type { ItemEnv, Kit } from './studio';

// Os desenhos II e III da árvore e do portal chegam sob demanda (01/12/2026).
//
// Os níveis II e III (festArt.ts) pesam alguns KB, e o desenho do estúdio vai
// no pedaço que a Home baixa ao abrir: com eles ali, a abertura logada passou
// do orçamento (check:size). Ninguém tem o nível II antes de outubro de 2027,
// então eles ficam num pedaço à parte, que só baixa quando alguém tem a tag
// II ou III (ou quando o painel da festa de uma edição II ou III abre).
// Enquanto não chegam, o objeto aparece no nível I, e o estúdio se redesenha
// quando chegam (o nível vai na chave do arranjo).
//
// Este arquivo é a vaga: pequeno, sem desenho nenhum.

export interface FestArt {
  tree: Record<2 | 3, { rows: string[]; w: number; h: number; lit: Record<string, string>; rest: Record<string, string> }>;
  // o que se mexe na árvore II ou III (x0, y0 = o canto de cima do desenho)
  paintTree: (ctx: Ctx, x0: number, y0: number, tick: number, level: 2 | 3, burst: boolean) => void;
  // o portal II ou III, parado (tone apaga as cores) e o que se mexe nele
  drawPortal: (ctx: Ctx, fx: number, fy: number, level: 2 | 3, tone: (color: string) => string) => void;
  paintPortal: (ctx: Ctx, fx: number, fy: number, level: 2 | 3, tick: number, still: boolean) => void;
}

let slot: FestArt | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

// 11/12/2026 (a Pipoqueira): a mesma vaga serve o aquário e o robô pipoqueiro
// (popArt.ts), que só baixam para quem tem um dos dois.
// 12/12/2026: e a canoa da Trilha do Brejo (comprada na Banca da Cobra)
type PopId = 'fishtank' | 'robot' | 'canoe';
export interface PopArt {
  draw: (id: PopId, k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv) => void;
  paint: (id: PopId, k: Kit, ctx: Ctx, x: number, y: number, env: ItemEnv, tick: number, still: boolean) => void;
}
let pop: PopArt | null = null;
let popAsked = false;
// o desenho, ou null enquanto não chega (e já pede para ele vir)
export function popArt(): PopArt | null {
  if (!pop && !popAsked) {
    popAsked = true;
    import('./popArt').catch(() => {
      popAsked = false;
    });
  }
  return pop;
}
export function registerPopArt(art: PopArt): void {
  pop = art;
  listeners.forEach((listener) => listener());
}

export const festArt = (): FestArt | null => slot;

// festArt.ts chama ao ser carregado
export function registerFestArt(art: FestArt): void {
  slot = art;
  listeners.forEach((listener) => listener());
}

export function loadFestArt(): Promise<void> {
  if (slot) return Promise.resolve();
  if (!pending) {
    pending = import('./festArt')
      .then(() => undefined)
      .catch((error) => {
        // sem rede: tenta de novo na próxima vez; o objeto fica no nível I
        console.error('Festa (desenhos II e III):', error);
        pending = null;
      });
  }
  return pending;
}

// avisa quem desenha (a cena do estúdio) quando os desenhos chegam
export function onFestArt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// O nível que dá para desenhar AGORA: o da tag, ou o I enquanto os desenhos
// II e III não chegaram (e já pede para eles virem).
export function drawableLevel(level: FestLevel | 0): FestLevel | 0 {
  if (level <= 1 || slot) return level;
  void loadFestArt();
  return 1;
}
export const drawableFestLevel = (world: Pick<PersonaWorld, 'tags'>, base: string): FestLevel | 0 => drawableLevel(festLevel(world, base));

// Para quem desenha num efeito (a cena do estúdio, a sala do painel): true
// quando os desenhos chegaram, para entrar nas dependências e redesenhar.
// 11/12/2026: virou um número (1 = os da festa, 2 = os da Pipoqueira, 3 = os
// dois), para a cena se redesenhar também quando chega o segundo.
export function useFestArtReady(): number {
  const count = () => (slot ? 1 : 0) + (pop ? 2 : 0);
  const [ready, setReady] = useState(count);
  useEffect(() => (ready === 3 ? undefined : onFestArt(() => setReady(count()))), [ready]);
  return ready;
}
