import type { TFunction } from 'i18next';
import { supabase } from './supabase';
import { Q, isMissingFunction, useCached, useOwner } from './data';
import type { SeasonalEventState } from './seasonalEvents';

// O amigo secreto do Natal: a raspadinha (28/11/2026).
//
// Pedido do Bruno: "o primeiro desafio ao invés de um sussurrar deve ser um
// presentinho de verdade, que pode ser dado de 'amigo secreto' de Natal para um
// amigo que só poderá receber um. Uma raspadinha de Natal que poderá dar até 3
// fichas especiais, e com um mínimo de 2 fichas comuns."
//
// As regras moram no banco (migração 20261128110000_amigo_secreto.sql): cada
// pessoa dá uma e ganha no máximo uma por Natal; quem não tem amigo livre deixa
// o Oráculo entregar; quem ganhou só descobre quem deu depois de raspar; o
// sorteio é feito lá, na hora da raspada. Aqui ficam só o formato das
// respostas e as três chamadas.
//
// 28/11/2026 (tarde), pedido do Bruno: "ao invés de dar fichas garantidas ao
// leo, faça com que elas estejam dentro da raspadinha, mantendo o padrão com
// floco de neve para 'nada'". A raspadinha tem seis casas (`cells`): as fichas
// comuns e as especiais ficam espalhadas nelas e o resto é floco de neve. As
// chances são as mesmas; o banco só passou a dizer onde cada ficha está.

export interface SecretPerson {
  id: string;
  username: string | null;
  avatar_url: string | null;
  avatar_frame?: string | null;
  plan_type?: string | null;
}

export interface SecretFriendCandidate extends SecretPerson {
  // já ganhou a raspadinha deste Natal (de qualquer pessoa)
  taken: boolean;
}

export interface SecretFriendSent {
  // null: o Oráculo entregou (ou é o ensaio da Conta Diretor)
  to: SecretPerson | null;
  via: 'friend' | 'oracle' | 'trial';
  at?: string;
  // quem ganhou já raspou
  scratched: boolean;
}

// O que há em cada casa da raspadinha: ficha comum, ficha especial ou nada (o floco de neve).
export type ScratchCell = 'chip' | 'special' | 'none';
export const SCRATCH_CELLS = 6;

export interface SecretFriendReceived {
  scratched: boolean;
  // a raspadinha de mostruário do ensaio da Conta Diretor
  trial?: boolean;
  at?: string;
  edition?: number;
  // só depois de raspada:
  tickets?: number;
  special?: number;
  cells?: ScratchCell[];
  from?: SecretPerson | null;
}

export interface SecretFriendState {
  // o Natal está no ar (ou é o ensaio do diretor)
  open: boolean;
  trial: boolean;
  edition: number;
  sent: SecretFriendSent | null;
  received: SecretFriendReceived | null;
  friends: SecretFriendCandidate[];
}

export interface ScratchPrize {
  tickets: number;
  special: number;
  // as casas, na ordem do bilhete (da esquerda para a direita, de cima para baixo)
  cells: ScratchCell[];
  from: SecretPerson | null;
  trial?: boolean;
}

// As casas como o banco mandou. Sem elas (uma resposta de antes das casas), as
// fichas são distribuídas numa ordem fixa: o prêmio é o mesmo, só a posição é que
// não foi sorteada.
const FALLBACK_ORDER = [1, 3, 5, 0, 4, 2];
export function scratchCells(raw: unknown, tickets: number, special: number): ScratchCell[] {
  if (Array.isArray(raw) && raw.length > 0 && raw.every((cell) => cell === 'chip' || cell === 'special' || cell === 'none')) return raw as ScratchCell[];
  const size = Math.max(SCRATCH_CELLS, tickets + special);
  const cells: ScratchCell[] = Array.from({ length: size }, () => 'none');
  const order = [...FALLBACK_ORDER, ...Array.from({ length: size }, (_, i) => i).filter((i) => !FALLBACK_ORDER.includes(i))];
  order.slice(0, tickets).forEach((i) => (cells[i] = 'chip'));
  order.slice(tickets, tickets + special).forEach((i) => (cells[i] = 'special'));
  return cells;
}

// "2 fichas" · "2 fichas e 1 ficha especial"
export const prizeText = (t: TFunction, tickets: number, special: number): string => {
  const common = t('events.christmas.scratch.tickets', { count: tickets });
  if (special <= 0) return common;
  return t('events.christmas.scratch.and', { a: common, b: t('events.christmas.scratch.special', { count: special }) });
};

export type SendError = 'taken' | 'already_sent' | 'not_friend' | 'pick_friend' | 'not_open' | 'bot' | 'failed';

async function fetchSecretFriend(preview: string | null): Promise<SecretFriendState | null> {
  const { data, error } = await supabase.rpc('get_secret_friend', { p_preview: preview });
  if (error) {
    // o site novo antes da migração: o painel segue sem a raspadinha
    if (isMissingFunction(error)) return null;
    throw error;
  }
  const raw = data as Partial<SecretFriendState> | null;
  if (!raw || typeof raw.open !== 'boolean') return null;
  const received = raw.received ?? null;
  return {
    open: raw.open,
    trial: raw.trial === true,
    edition: Number(raw.edition) || 0,
    sent: raw.sent ?? null,
    received:
      received && received.scratched
        ? { ...received, cells: scratchCells(received.cells, Number(received.tickets) || 0, Number(received.special) || 0) }
        : received,
    friends: Array.isArray(raw.friends) ? raw.friends : [],
  };
}

// A prévia que o banco precisa saber: só o ensaio da Conta Diretor.
export const secretFriendPreview = (event: Pick<SeasonalEventState, 'id' | 'is_trial'> | null): string | null =>
  event?.is_trial ? event.id : null;

// undefined = ainda chegando; null = não há (visitante, outro evento, função ausente).
export function useSecretFriend(event: SeasonalEventState | null): SecretFriendState | null | undefined {
  const owner = useOwner();
  const on = event?.id === 'christmas' && typeof owner === 'string';
  const preview = secretFriendPreview(event);
  const { data, error } = useCached(Q.secretFriend(on ? owner : undefined, preview), () => fetchSecretFriend(preview));
  if (!on) return null;
  if (data !== undefined) return data;
  return error ? null : undefined;
}

// Dar a raspadinha a um amigo (ou, sem `to`, deixar o Oráculo entregar).
export async function sendSecretFriend(to: string | null, preview: string | null): Promise<{ ok: true; sent: SecretFriendSent } | { ok: false; error: SendError }> {
  const { data, error } = await supabase.rpc('secret_friend_send', { p_to: to, p_preview: preview });
  const raw = data as { ok?: boolean; error?: string; via?: SecretFriendSent['via']; to?: SecretPerson | null } | null;
  if (error || !raw) return { ok: false, error: 'failed' };
  if (!raw.ok) return { ok: false, error: (raw.error as SendError) || 'failed' };
  return { ok: true, sent: { to: raw.to ?? null, via: raw.via ?? 'friend', scratched: false } };
}

// Raspar a que eu ganhei: o banco sorteia e credita as fichas.
export async function scratchSecretFriend(preview: string | null): Promise<ScratchPrize | null> {
  const { data, error } = await supabase.rpc('secret_friend_scratch', { p_preview: preview });
  const raw = data as ({ ok?: boolean } & Partial<ScratchPrize>) | null;
  if (error || !raw?.ok) return null;
  const tickets = Number(raw.tickets) || 0;
  const special = Number(raw.special) || 0;
  return { tickets, special, cells: scratchCells(raw.cells, tickets, special), from: raw.from ?? null, trial: raw.trial === true };
}
