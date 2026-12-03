import { supabase } from './supabase';
import { tmdbFetch } from './tmdb';
import type { TransmissionMedia, TransmissionOracle } from './transmissionEmail';

// Transmissões dos Oráculos (03/12/2026): a carta do CineOracle por e-mail,
// escrita na aba Transmissões do Correio da Conta Diretor. Qualquer obra (filme
// ou série do TMDB) a cada transmissão. Ler e salvar: funções do banco
// (director_transmission_*, nível 2). Teste, envio, agendamento e cancelamento:
// a função de borda director-mail, que fala com o Resend (mandar para todos e
// agendar pedem o código recente, nível 3). Ver a migração
// 20261203130000_transmissoes_dos_oraculos.sql.

export type TransmissionStatus = 'draft' | 'scheduled' | 'sent' | 'failed';

export interface TransmissionRow {
  id: string;
  number: number;
  headline: string;
  subject: string;
  media_type: TransmissionMedia | null;
  tmdb_id: number | null;
  title_name: string | null;
  title_year: number | null;
  poster_path: string | null;
  oracle: TransmissionOracle;
  status: TransmissionStatus;
  scheduled_for: string | null;
  sent_at: string | null;
  recipients: number | null;
  last_error: string | null;
  updated_at: string;
}

export interface Transmission extends TransmissionRow {
  preview: string;
  body: string;
  backdrop_path: string | null;
  question: string;
  cta_label: string;
  html_body: string | null;
  text_body: string | null;
  resend_broadcast_id: string | null;
}

export interface TransmissionInput {
  id?: string | null;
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
  subject: string;
  html_body: string;
  text_body: string;
}

export async function fetchTransmissions(): Promise<{ items: TransmissionRow[]; audience: number; nextNumber: number }> {
  const { data, error } = await supabase.rpc('director_transmission_list');
  if (error) throw error;
  const d = (data ?? {}) as { items?: TransmissionRow[]; audience?: number; next_number?: number };
  return { items: d.items ?? [], audience: Number(d.audience) || 0, nextNumber: Number(d.next_number) || 1 };
}

export async function fetchTransmission(id: string): Promise<Transmission> {
  const { data, error } = await supabase.rpc('director_transmission_get', { p_id: id });
  if (error) throw error;
  return data as Transmission;
}

export async function saveTransmission(item: TransmissionInput): Promise<Transmission> {
  const { data, error } = await supabase.rpc('director_transmission_save', { p_item: item });
  if (error) throw error;
  return data as Transmission;
}

export async function discardTransmission(id: string): Promise<void> {
  const { error } = await supabase.rpc('director_transmission_discard', { p_id: id });
  if (error) throw error;
}

export interface TransmissionCall {
  ok: boolean;
  error?: string;
  status?: TransmissionStatus;
  recipients?: number;
  to?: string;
  remote?: string;
}

async function call(body: Record<string, unknown>): Promise<TransmissionCall> {
  const { data, error } = await supabase.functions.invoke('director-mail', { body });
  if (error) throw error;
  return (data ?? { ok: false, error: 'failed' }) as TransmissionCall;
}

export const testTransmission = (id: string, to?: string) => call({ action: 'transmission_test', id, to: to || undefined });
// at: quando sair (ISO 8601); sem at, sai agora
export const sendTransmission = (id: string, at?: string | null) => call({ action: 'transmission_send', id, at: at || undefined });
export const cancelTransmission = (id: string) => call({ action: 'transmission_cancel', id });
export const transmissionStatus = (id: string) => call({ action: 'transmission_status', id });

// A obra: busca no TMDB (pelo tmdb-proxy), em português, com o pôster e a cena.
export interface WorkHit {
  id: number;
  media: TransmissionMedia;
  title: string;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  overview: string;
}

const yearOf = (value: unknown): number | null => {
  const y = Number(String(value ?? '').slice(0, 4));
  return Number.isFinite(y) && y > 1800 ? y : null;
};

export async function searchWorks(query: string): Promise<WorkHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await tmdbFetch(`/search/multi?query=${encodeURIComponent(q)}&include_adult=false&page=1&language=pt-BR`);
  return ((data?.results || []) as Record<string, unknown>[])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 10)
    .map((r) => ({
      id: Number(r.id),
      media: r.media_type as TransmissionMedia,
      title: String(r.title || r.name || ''),
      year: yearOf(r.release_date || r.first_air_date),
      poster: (r.poster_path as string) || null,
      backdrop: (r.backdrop_path as string) || null,
      overview: String(r.overview || ''),
    }));
}
