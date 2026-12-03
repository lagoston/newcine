import { supabase } from './supabase';
import type { JornalSection, JornalSectionKind } from './jornalShared';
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
  sections: JornalSection[];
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
