import { supabase } from './supabase';
import { ensureMovieCached } from './tmdb';
import { notifyJackpotChipsChanged } from './flyingChip';
import type { CrossWork, JornalMe, JornalRelation, JornalSection, JornalSectionKind } from './jornalShared';
import type { TransmissionMedia, TransmissionOracle } from './transmissionEmail';

// O jornal no site (03/12/2026): as edições que já saíram (enviadas, ou
// agendadas com a hora já passada), lidas por qualquer conta logada.
// Funções get_jornal_* da migração 20261203160000_jornal_dos_oraculos.sql.

export interface JornalIndexItem {
  number: number;
  headline: string;
  preview: string;
  media_type: TransmissionMedia | null;
  tmdb_id: number | null;
  title_name: string | null;
  title_year: number | null;
  poster_path: string | null;
  oracle: TransmissionOracle;
  published_at: string;
  kinds: JornalSectionKind[];
  // o carimbo de spoiler (migração 20261203190000)
  spoiler?: boolean;
  // a segunda obra da transmissão cruzada (migração 20261204150000)
  cross_work?: CrossWork | null;
}

export interface JornalEditionData {
  number: number;
  headline: string;
  preview: string;
  body: string;
  media_type: TransmissionMedia | null;
  tmdb_id: number | null;
  title_name: string | null;
  title_year: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
  oracle: TransmissionOracle;
  question: string;
  cta_label: string;
  gif_url: string | null;
  gif_after: number | null;
  gif_caption: string | null;
  gif_width: number | null;
  gif_height: number | null;
  // o tamanho do GIF e o filtro da cena (migração 20261204210000)
  gif_scale?: number | null;
  hero_tint?: 'rosa' | 'roxo' | 'dourado' | null;
  sections: JornalSection[];
  spoiler?: boolean;
  // 04/12/2026 (migração 20261204150000): a segunda obra da cruzada e as
  // edições citadas no texto que viram link (anteriores e já publicadas)
  cross_work?: CrossWork | null;
  refs?: { number: number; headline: string }[];
  published_at: string | null;
  prev: number | null;
  next: number | null;
}

export async function fetchJornalLatest(): Promise<{ number: number; published_at: string } | null> {
  const { data, error } = await supabase.rpc('get_jornal_latest');
  if (error) throw error;
  return (data as { number: number; published_at: string } | null) ?? null;
}

export async function fetchJornalIndex(before?: number | null): Promise<JornalIndexItem[]> {
  const { data, error } = await supabase.rpc('get_jornal_index', { p_before: before ?? null, p_limit: 24 });
  if (error) throw error;
  return (data ?? []) as JornalIndexItem[];
}

export async function fetchJornalEdition(number?: number | null): Promise<JornalEditionData | null> {
  const { data, error } = await supabase.rpc('get_jornal_edition', { p_number: number ?? null });
  if (error) throw error;
  return (data as JornalEditionData | null) ?? null;
}

// uma obra que ainda não estava no banco de filmes: guarda e pede a previsão de novo, uma vez
async function retryUncached(rel: JornalRelation): Promise<void> {
  if (rel.rating != null || rel.prediction?.status !== 'not_cached' || !rel.tmdb_id || !rel.media_type) return;
  try {
    await ensureMovieCached(rel.tmdb_id, rel.media_type);
    const again = await supabase.rpc('get_title_prediction', { p_id: rel.tmdb_id, p_media_type: rel.media_type });
    if (!again.error) rel.prediction = again.data as JornalRelation['prediction'];
  } catch {
    // fica sem previsão: o ingresso diz que não deu para prever agora
  }
}

// O ingresso de quem lê (03/12/2026; get_jornal_me, migração 20261203190000):
// a nota que a pessoa deu à obra da edição, se escreveu resenha e, quando não
// viu, a previsão. Como no menu do título, uma obra que ainda não estava no
// banco de filmes é guardada e a previsão é pedida de novo, uma vez.
export async function fetchJornalMe(number: number): Promise<JornalMe> {
  const { data, error } = await supabase.rpc('get_jornal_me', { p_number: number });
  if (error) throw error;
  const me = (data ?? { status: 'no_title' }) as JornalMe;
  if (me.status === 'ok') {
    // as duas obras da cruzada (04/12/2026) passam pela mesma conferência
    await Promise.all([retryUncached(me), me.cross ? retryUncached(me.cross) : Promise.resolve()]);
  }
  return me;
}


// A última edição lida neste aparelho (o ponto de "nova" no ícone da Home).
const READ_KEY = 'jornal.read';
export function lastReadEdition(): number {
  try {
    return Number(localStorage.getItem(READ_KEY)) || 0;
  } catch {
    return 0;
  }
}
export function markEditionRead(n: number): void {
  try {
    if (n > lastReadEdition()) localStorage.setItem(READ_KEY, String(n));
  } catch {
    // sem armazenamento: o ponto volta na próxima visita, nada mais
  }
}

// ---------------------------------------------------------------------------
// A ficha escondida (07/12/2026; get_jornal_chip e claim_jornal_chip, migração
// 20261207120000_jornal_ficha_escondida.sql). Toda edição a partir da #02 tem
// uma ficha do Poster Jackpot (comum, ou especial em ~1 de cada 4) escondida
// num lugar que muda de edição para edição (a semente vem do banco; o lugar é
// escolhido em JornalEdition). Cada conta pega a de cada edição uma vez, a
// qualquer tempo; quem relê vê a ficha no lugar, já marcada como sua.
// ---------------------------------------------------------------------------
export type JornalChipKind = 'normal' | 'special';
export interface JornalChip {
  kind: JornalChipKind;
  seed: number;
  claimed: boolean;
}
export type JornalChipClaim =
  | { ok: true; kind: JornalChipKind; tickets: number; specialTickets: number }
  | { ok: false; reason: 'anon' | 'bot' | 'none' | 'already' | 'error'; kind?: JornalChipKind };

export async function fetchJornalChip(number: number): Promise<JornalChip | null> {
  const { data, error } = await supabase.rpc('get_jornal_chip', { p_number: number });
  if (error) throw error;
  const d = (data ?? {}) as { status?: string; kind?: string; seed?: number; claimed?: boolean };
  if (d.status !== 'ok' || (d.kind !== 'normal' && d.kind !== 'special') || typeof d.seed !== 'number') return null;
  return { kind: d.kind, seed: Math.max(0, Math.floor(d.seed)), claimed: !!d.claimed };
}

export async function claimJornalChip(number: number): Promise<JornalChipClaim> {
  const { data, error } = await supabase.rpc('claim_jornal_chip', { p_number: number });
  if (error) {
    console.error('Jornal (ficha):', error);
    return { ok: false, reason: 'error' };
  }
  const d = (data ?? {}) as { ok?: boolean; reason?: string; kind?: string; tickets?: number; special_tickets?: number };
  const kind = d.kind === 'special' ? 'special' : d.kind === 'normal' ? 'normal' : undefined;
  if (d.ok && kind) {
    const tickets = Number(d.tickets ?? 0);
    // a porta do Jackpot na Home e o porta-fichas leem o saldo de novo
    notifyJackpotChipsChanged({ tickets });
    return { ok: true, kind, tickets, specialTickets: Number(d.special_tickets ?? 0) };
  }
  const reason = d.reason === 'anon' || d.reason === 'bot' || d.reason === 'none' || d.reason === 'already' ? d.reason : 'error';
  return { ok: false, reason, kind };
}
