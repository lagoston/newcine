import type { OracleSlot } from '../../lib/mesa/types';

// A entrada sorteada da Biblioteca dos Oráculos (04/12/2026). Pedido do Bruno:
// "atualmente quando aberto ele abre sempre em bogart primeira letra, de uma
// apimentada nisso ai, deixe mais aleatorio a entrada".
//
// Quem chega sem mentor no endereço (a porta da home, o menu, a aba do
// Oráculo) cai num dos três, sorteado. Sem humor nem ocasião, a runa também é
// sorteada, na ordem daquele mentor: as primeiras (as prateleiras da pessoa)
// têm mais chance, mas qualquer uma pode sair. A mesma dupla mentor + runa da
// última entrada não se repete. Um link com mentor ou humor continua abrindo
// exatamente o que pede.

const SLOTS: OracleSlot[] = ['bogart', 'fincher', 'cypher'];
const KEY = 'acervo.lastEntry';

export interface EntryDraw {
  oracle: OracleSlot;
  // o sorteio da runa, guardado: a ordem do mentor chega depois
  roll: number;
  // a última entrada, lida uma vez (a escolha não muda quando ela é gravada)
  last: { oracle?: string; mood?: string };
}

const readLast = (): EntryDraw['last'] => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};

export function drawEntry(): EntryDraw {
  return { oracle: SLOTS[Math.floor(Math.random() * SLOTS.length)], roll: Math.random(), last: readLast() };
}

// O peso de cada casa: com 9 runas, a 1ª vale 12 e a 9ª vale 4 (a primeira
// sai três vezes mais que a última).
export function pickEntryMood(order: string[], oracle: OracleSlot, draw: EntryDraw): string | null {
  if (!order.length) return null;
  const weights = order.map((mood, i) => (draw.last.oracle === oracle && draw.last.mood === mood ? 0 : order.length + 3 - i));
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (!total) return order[0];
  let x = draw.roll * total;
  for (let i = 0; i < order.length; i += 1) {
    x -= weights[i];
    if (x < 0) return order[i];
  }
  return order[order.length - 1];
}

export function rememberEntry(oracle: OracleSlot, mood: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ oracle, mood }));
  } catch {
    // sem armazenamento: só não evita repetir a entrada
  }
}
