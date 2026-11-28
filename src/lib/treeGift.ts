import { useCallback } from 'react';
import { supabase } from './supabase';
import { Q, invalidate, isMissingFunction, useCached, useOwner } from './data';
import { scratchCells, type ScratchCell, type ScratchPrize } from './secretFriend';

// O presente da árvore de latinha (28/11/2026, tarde).
//
// Pedido do Bruno: "A árvore de Natal no estúdio deve dar um presente de Natal
// todo dia 25 de todo mês, uma raspadinha. Dia 26 ela some."
//
// Quem tem a árvore (a tag 🎄 Spark of Grace) encontra um presente ao pé dela
// em todo dia 25, no calendário de Brasília. Tocar na árvore abre a raspadinha
// (a mesma do amigo secreto: mesmas casas, mesmas chances). Não acumula: o que
// não foi raspado no dia 25 não existe mais no dia 26. As regras e o sorteio
// moram no banco (migração 20261128150000_raspadinha_casas_e_presente_da_arvore.sql);
// aqui ficam o formato da resposta e as duas chamadas.
//
// Fora do dia 25 a tela nem pergunta ao banco. A exceção é a Conta Diretor com
// o ensaio do Natal ligado (ou ?presente=1): um presente de mostruário, que
// sorteia de verdade e não credita nada.

export interface TreeGiftState {
  // há um presente esperando ao pé da árvore
  available: boolean;
  // o de hoje já foi raspado: o que saiu
  scratched: { tickets: number; special: number; cells: ScratchCell[] } | null;
  // o presente de mostruário da Conta Diretor
  trial: boolean;
}

// O dia de hoje no calendário de Brasília ('2026-12-25').
export function brasiliaDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export const isTreeGiftDay = (now = new Date()): boolean => brasiliaDay(now).endsWith('-25');

async function fetchTreeGift(preview: boolean): Promise<TreeGiftState | null> {
  const { data, error } = await supabase.rpc('get_tree_gift', { p_preview: preview });
  if (error) {
    // o site novo antes da migração: a árvore segue sem o presente
    if (isMissingFunction(error)) return null;
    throw error;
  }
  const raw = data as { available?: boolean; scratched?: boolean; trial?: boolean; tickets?: number; special?: number; cells?: unknown } | null;
  if (!raw || typeof raw.available !== 'boolean') return null;
  const tickets = Number(raw.tickets) || 0;
  const special = Number(raw.special) || 0;
  return {
    available: raw.available,
    scratched: raw.scratched ? { tickets, special, cells: scratchCells(raw.cells, tickets, special) } : null,
    trial: raw.trial === true,
  };
}

// O presente de hoje de quem está logado. `on`: a pessoa tem a árvore e este é
// o estúdio dela. Devolve também como raspar e como reler depois.
export function useTreeGift(on: boolean, preview: boolean): { gift: TreeGiftState | null; scratch: () => Promise<ScratchPrize | null>; refresh: () => void } {
  const owner = useOwner();
  const day = brasiliaDay();
  const wanted = on && typeof owner === 'string' && (preview || day.endsWith('-25'));
  const { data } = useCached(Q.treeGift(wanted ? owner : undefined, day, preview), () => fetchTreeGift(preview));

  const scratch = useCallback(async (): Promise<ScratchPrize | null> => {
    const { data: answer, error } = await supabase.rpc('tree_gift_scratch', { p_preview: preview });
    const raw = answer as { ok?: boolean; trial?: boolean; tickets?: number; special?: number; cells?: unknown } | null;
    if (error || !raw?.ok) return null;
    const tickets = Number(raw.tickets) || 0;
    const special = Number(raw.special) || 0;
    return { tickets, special, cells: scratchCells(raw.cells, tickets, special), from: null, trial: raw.trial === true };
  }, [preview]);
  const refresh = useCallback(() => {
    void invalidate(['treeGift']);
  }, []);

  return { gift: wanted ? (data ?? null) : null, scratch, refresh };
}
