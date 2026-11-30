import { supabase } from './supabase';
import { ownerNow } from './data';
import { MOOD_BY_KEY } from './moods';
import type { OracleTints, PersonaWorld } from './personaWorld';

// As cores dos bichinhos do estúdio (30/11/2026).
//
// Pedido do Bruno: "Adeque os animais de estimação de acordo com as cores que
// o usuário apresenta seus oráculos na biblioteca dos oráculos."
//
// Na Biblioteca, cada oráculo veste a cor da prateleira que a pessoa mais
// avalia com ele (lib/oracleAffinity.ts). O sapo do estúdio é o Bogart, a
// raposa é o Fincher e a cobra é a Cypher: cada um usa a cor do seu oráculo,
// e sempre a do DONO do estúdio (quem visita vê as cores de quem mora lá).
//
// O banco responde em get_oracle_tints(uuid): a prateleira de cada oráculo. A
// conta lê as notas de todo mundo (o gosto geral desempata) e leva alguns
// décimos de segundo, então:
//   • só é pedida quando o estúdio tem algum bichinho (hoje, quase ninguém);
//   • não segura a cena: o estúdio abre com as cores de sempre e os bichinhos
//     trocam de cor quando a resposta chega;
//   • fica guardada por 10 minutos neste aparelho, por dono.
// Sem sessão, com erro ou no banco de antes da migração: as cores de sempre.

const KEEP_MS = 10 * 60 * 1000;
const SLOTS = ['bogart', 'fincher', 'cypher'] as const;
const kept = new Map<string, { at: number; value: OracleTints | null }>();
const asking = new Map<string, Promise<OracleTints | null>>();

export function parseOracleTints(raw: unknown): OracleTints | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const out = {} as OracleTints;
  for (const slot of SLOTS) {
    const key = row[slot];
    const color = typeof key === 'string' ? MOOD_BY_KEY[key]?.color : undefined;
    if (!color) return null;
    out[slot] = color;
  }
  return out;
}

const hasAnyPet = (world: PersonaWorld): boolean => world.pets.frog !== null || world.pets.fox !== null || world.pets.snake !== null;

// O que já está guardado (para a cena nascer com as cores quando a resposta
// já chegou antes): undefined = ainda não se sabe.
export function knownOracleTints(userId: string): OracleTints | null | undefined {
  const hit = kept.get(userId);
  return hit && Date.now() - hit.at < KEEP_MS ? hit.value : undefined;
}

function askOracleTints(userId: string): Promise<OracleTints | null> {
  const running = asking.get(userId);
  if (running) return running;
  const request = Promise.resolve(supabase.rpc('get_oracle_tints', { p_user_id: userId }))
    .then(({ data, error }) => (error ? null : parseOracleTints(data)))
    .catch(() => null)
    .then((value) => {
      asking.delete(userId);
      kept.set(userId, { at: Date.now(), value });
      return value;
    });
  asking.set(userId, request);
  return request;
}

// A cena com as cores dos bichinhos, quando já se sabe quais são.
export function withKnownOracleTints(world: PersonaWorld, userId: string): PersonaWorld {
  if (!hasAnyPet(world)) return world;
  const tints = knownOracleTints(userId);
  return tints ? { ...world, oracleTints: tints } : world;
}

// Depois de mostrar a cena: se o dono tem bichinho e as cores ainda não
// chegaram, pede e avisa quando chegarem (uma vez). Nunca falha.
export function oracleTintsLater(world: PersonaWorld, userId: string, apply: (tints: OracleTints) => void): void {
  // visitante (sem sessão): o banco só responde a quem entrou; nem pede
  if (ownerNow() === null) return;
  if (!hasAnyPet(world) || world.oracleTints || knownOracleTints(userId) !== undefined) return;
  void askOracleTints(userId).then((tints) => {
    if (tints) apply(tints);
  });
}
