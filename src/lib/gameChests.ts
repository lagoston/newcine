import { supabase } from './supabase';
import { popcornChanged } from './popcorn';

// O baú das tags de Jogos (12/12/2026).
//
// Pedido do Bruno (12/12, 00h03): "precisamos avisar os que vao ganhar as
// recompensas atrasadas que as tags de jogos estão dando itens agora, e dar uma
// bauzinho habbo pra eles abrirem referentes as tags ja ganhas". Toda tag de
// Jogos ganha vira um baú; quem já tinha tags ganhou um baú com todas de uma
// vez. O prêmio só entra quando o baú é aberto, e uma vez só (as regras moram
// no banco: supabase/migrations/20261212010000_conquistas_jogos_recompensas.sql).

export interface ChestItem {
  tag_id: string;
  name: string;
  emoji: string;
  source: string | null;
  tickets: number;
  special: number;
  legend: number;
  popcorn: number;
  items: string[];
}

export interface GameChest {
  id: number;
  kind: 'retro' | 'unlock';
  created_at: string;
  items: ChestItem[];
}

// Uma ida só ao banco, mesmo com vários sussurros na tela.
let pending: Promise<GameChest[]> | null = null;
const listeners = new Set<() => void>();

export function fetchMyChests(): Promise<GameChest[]> {
  if (!pending) {
    pending = (async () => {
      const { data, error } = await supabase.rpc('game_tag_chests_mine');
      if (error) throw error;
      return Array.isArray(data) ? (data as GameChest[]) : [];
    })();
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

export function onChestsChanged(handler: () => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

// Abre todos os baús fechados e devolve o que saiu deles.
export async function openChests(ids: number[]): Promise<ChestItem[]> {
  const out: ChestItem[] = [];
  let failure: unknown = null;
  for (const id of ids) {
    const { data, error } = await supabase.rpc('game_tag_chest_open', { p_chest: id });
    const raw = (data ?? {}) as { ok?: boolean; error?: string; items?: ChestItem[] };
    if (error || !raw.ok) {
      // já aberto em outra aba: não é erro para quem está vendo
      if (raw.error !== 'opened') failure = error ?? new Error(raw.error || 'unknown');
      continue;
    }
    out.push(...(raw.items ?? []));
  }
  pending = null;
  listeners.forEach((fn) => fn());
  if (out.length) popcornChanged(true);
  if (!out.length && failure) throw failure;
  return out;
}
