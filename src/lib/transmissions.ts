import { supabase } from './supabase';
import { tmdbFetch } from './tmdb';
import type { TransmissionMedia, TransmissionOracle } from './transmissionEmail';
import type { CrossWork, JornalSection } from './jornalShared';
import { getPersonPage } from './people';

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
  // a segunda obra da transmissão cruzada (migração 20261204150000)
  cross_work?: CrossWork | null;
  // a agenda do CineOracle (migração 20261204210000): agendada no Resend (o
  // jeito antigo, travada) e já saindo (travada)
  in_resend?: boolean;
  dispatching?: boolean;
}

// O filtro de cor da cena da obra (04/12/2026)
export type HeroTint = 'rosa' | 'roxo' | 'dourado';

export interface Transmission extends TransmissionRow {
  preview: string;
  body: string;
  backdrop_path: string | null;
  question: string;
  cta_label: string;
  html_body: string | null;
  text_body: string | null;
  resend_broadcast_id: string | null;
  // o GIF (03/12/2026; migração 20261203140000)
  gif_url?: string | null;
  gif_after?: number | null;
  gif_caption?: string | null;
  gif_width?: number | null;
  gif_height?: number | null;
  // as seções do jornal (migração 20261203160000)
  sections?: JornalSection[] | null;
  // o carimbo de spoiler (migração 20261203190000)
  spoiler?: boolean;
  // o tamanho do GIF (30 a 100% da largura) e o filtro da cena (migração 20261204210000)
  gif_scale?: number | null;
  hero_tint?: HeroTint | null;
  dispatch_started_at?: string | null;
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
  gif_url: string | null;
  gif_after: number | null;
  gif_caption: string | null;
  gif_width: number | null;
  gif_height: number | null;
  sections: JornalSection[];
  spoiler: boolean;
  // null tira o cruzamento (04/12/2026)
  cross_work: CrossWork | null;
  gif_scale: number | null;
  hero_tint: HeroTint | null;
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
// o agendamento que o Resend guardava (o jeito antigo, até 04/12/2026)
export const cancelTransmission = (id: string) => call({ action: 'transmission_cancel', id });

// A agenda do CineOracle (04/12/2026, migração 20261204210000): agendar só anota
// a hora no banco (pede o código recente do app); no dia, o banco manda sozinho.
// Dá para mudar a data e voltar a rascunho até sair.
export async function scheduleTransmission(id: string, at: string): Promise<TransmissionCall> {
  const { data, error } = await supabase.rpc('director_transmission_schedule', { p_id: id, p_at: at });
  if (error) throw error;
  return (data ?? { ok: false, error: 'failed' }) as TransmissionCall;
}
export async function unscheduleTransmission(id: string): Promise<TransmissionCall> {
  const { data, error } = await supabase.rpc('director_transmission_unschedule', { p_id: id });
  if (error) throw error;
  return (data ?? { ok: false, error: 'failed' }) as TransmissionCall;
}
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

// ---------------------------------------------------------------- o GIF
// (03/12/2026) Um GIF por transmissão, por link: o e-mail busca a imagem onde
// ela já mora (Giphy, Tenor…). Nada sobe para o Storage do Supabase, cujo
// Cached Egress do plano grátis já passou do teto neste ciclo.

// O link que a pessoa colou → o endereço da imagem, ou null.
//   giphy.com/gifs/nome-ID, giphy.com/embed/ID, media*.giphy.com/media/…/ID/…
//   → https://media.giphy.com/media/ID/giphy.gif (sem os rastreadores);
//   qualquer https que termine em .gif (o "copiar endereço da imagem" do Tenor).
export function gifFromLink(raw: string): string | null {
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text) || /[\s"'<>]/.test(text) || text.length > 600) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  if (host === 'giphy.com' || host.endsWith('.giphy.com')) {
    const page = path.match(/^\/(?:gifs|embed|stickers)\/(?:[^/]*-)?([A-Za-z0-9]{6,})\/?$/);
    const media = path.match(/^\/media\/(?:v1\.[^/]+\/)?([A-Za-z0-9]{6,})\//);
    const direct = host === 'i.giphy.com' ? path.match(/^\/([A-Za-z0-9]{6,})\.gif$/) : null;
    const id = page?.[1] ?? media?.[1] ?? direct?.[1];
    return id ? `https://media.giphy.com/media/${id}/giphy.gif` : null;
  }
  if (!/\.gif$/i.test(path)) return null;
  url.protocol = 'https:';
  return url.toString();
}

// Abre a imagem para saber se existe e o tamanho dela (a largura e a altura).
export function measureGif(src: string, timeoutMs = 15000): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => reject(new Error('timeout')), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve({ width: img.naturalWidth, height: img.naturalHeight });
      else reject(new Error('empty'));
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('error'));
    };
    img.referrerPolicy = 'no-referrer';
    img.src = src;
  });
}

// O peso do arquivo, quando o servidor conta (sem contar, null).
export async function gifBytes(src: string): Promise<number | null> {
  try {
    const res = await fetch(src, { method: 'HEAD', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const n = Number(res.headers.get('content-length'));
    return res.ok && n > 0 ? n : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------- o jornal
// (03/12/2026) As seções do jornal: imagem por link (como o GIF, nada sobe
// para o Storage) e, na homenagem, a pessoa buscada no TMDB.

// O link de uma imagem: o do GIF (Giphy ou .gif) ou um .jpg/.jpeg/.png em https.
export function imageFromLink(raw: string): string | null {
  const gif = gifFromLink(raw);
  if (gif) return gif;
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text) || /[\s"'<>]/.test(text) || text.length > 600) return null;
  try {
    const url = new URL(text);
    if (!/\.(jpe?g|png)$/i.test(url.pathname)) return null;
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return null;
  }
}

// O link da fonte: qualquer https (o "http" vira "https").
export function sourceFromLink(raw: string): string | null {
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text) || /[\s"'<>]/.test(text) || text.length > 600) return null;
  try {
    const url = new URL(text);
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return null;
  }
}

export interface PersonHit {
  id: number;
  name: string;
  department: string | null;
  photo: string | null;
}

export async function searchPeople(query: string): Promise<PersonHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await tmdbFetch(`/search/person?query=${encodeURIComponent(q)}&include_adult=false&page=1&language=pt-BR`);
  return ((data?.results || []) as Record<string, unknown>[]).slice(0, 8).map((r) => ({
    id: Number(r.id),
    name: String(r.name || ''),
    department: (r.known_for_department as string) || null,
    photo: (r.profile_path as string) || null,
  }));
}

// "1938–2026" (ou "1938–" para quem está vivo), pela página da pessoa.
export async function personYears(id: number): Promise<string | null> {
  const page = await getPersonPage(id).catch(() => null);
  const born = page?.birthday?.slice(0, 4);
  if (!born) return null;
  const died = page?.deathday?.slice(0, 4);
  return `${born}–${died ?? ''}`;
}
