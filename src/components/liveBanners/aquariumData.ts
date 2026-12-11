import { supabase } from '../../lib/supabase';

// O aquário de alguém, como o banco devolve (get_aquarium), guardado por um
// minuto e dividido entre quem o desenha (11/12/2026): o banner do perfil
// (LiveBannerStage) e a moldura de vidro em volta da foto (LiveKitFrame), que
// no cartão do perfil aparecem juntos e fariam a mesma pergunta duas vezes.
//
// Pedido do Bruno (10/12/2026, 23h46): "Na moldura do aquário faça com que os
// peixes do aquário passem por ele, e não somente o Nemo como está".

export interface AquariumFish {
  id: number;
  sp: string;
  hp: number;
  dead: boolean;
}
export interface AquariumData {
  ok: boolean;
  // false: quem veste o kit não tem o aquário do jogo (mostra o casal de mostruário)
  tank?: boolean;
  zima?: boolean;
  can_collect?: boolean;
  can_feed?: boolean;
  fish?: AquariumFish[];
  decor?: string[];
  dirty?: number;
  alive?: number;
  hungry?: number;
  // quando dá para alimentar de novo (null = agora)
  feed_at?: string | null;
  now?: string;
}

const TTL = 60 * 1000;
const cache = new Map<string, { at: number; data: AquariumData | null }>();
const waiting = new Map<string, Promise<AquariumData | null>>();
const listeners = new Map<string, Set<(data: AquariumData | null) => void>>();

export const peekAquarium = (owner: string): AquariumData | null => cache.get(owner)?.data ?? null;

// fresh = pergunta de novo mesmo com a cópia guardada (depois de alimentar ou recolher)
export function loadAquarium(owner: string, fresh = false): Promise<AquariumData | null> {
  const hit = cache.get(owner);
  if (!fresh && hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  const pending = waiting.get(owner);
  if (pending && !fresh) return pending;
  const ask = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_aquarium', { p_owner: owner });
      if (error) throw error;
      const out = (data ?? null) as AquariumData | null;
      cache.set(owner, { at: Date.now(), data: out });
      listeners.get(owner)?.forEach((fn) => fn(out));
      return out;
    } catch (err) {
      console.error('Aquário:', err);
      return hit?.data ?? null;
    } finally {
      waiting.delete(owner);
    }
  })();
  waiting.set(owner, ask);
  return ask;
}

// avisa quem desenha o mesmo aquário quando ele muda (o banner relê; a moldura acompanha)
export function onAquarium(owner: string, fn: (data: AquariumData | null) => void): () => void {
  let set = listeners.get(owner);
  if (!set) {
    set = new Set();
    listeners.set(owner, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}
