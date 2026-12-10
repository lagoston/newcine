// O add-on do CineOracle para o Stremio (10/12/2026; claude/stremio.md).
//
// A página /stremio cria a chave da pessoa (stremio_link_*) e mostra os botões
// de instalar. Quem responde ao Stremio é a função stremio do Supabase, atrás
// de cineoracle.com/stremio/addon/<chave>/… (public/_redirects).

import { supabase, supabaseUrl } from './supabase';

export type StremioModule = 'watchlist' | 'bogart' | 'fincher' | 'cypher' | 'ten' | 'whispers' | 'library' | 'lists';
export type StremioType = 'movie' | 'series';
export type StremioLang = 'pt' | 'en';

// A ordem padrão das fileiras (é a ordem em que aparecem no Stremio).
export const STREMIO_MODULES: StremioModule[] = ['watchlist', 'bogart', 'fincher', 'cypher', 'ten', 'whispers', 'library', 'lists'];
export const STREMIO_TYPES: StremioType[] = ['movie', 'series'];

export interface StremioLink {
  token: string;
  modules: StremioModule[];
  types: StremioType[];
  lang: StremioLang;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string | null;
  hits: number;
  lists: { id: string; name: string }[];
}

// O endereço que vai para o Stremio (o Netlify repassa para a função).
const ADDON_BASE = 'https://cineoracle.com/stremio/addon';
// A prévia da página pede direto à função (sem passar pelo Netlify nem pelo
// service worker do site).
const FUNCTION_BASE = `${supabaseUrl}/functions/v1/stremio`;

export const manifestUrl = (token: string) => `${ADDON_BASE}/${token}/manifest.json`;
// Abre o app do Stremio já perguntando se quer instalar.
export const stremioAppLink = (token: string) => manifestUrl(token).replace(/^https:\/\//, 'stremio://');
// Para quem não tem o app: o Stremio Web abre o mesmo pedido.
export const stremioWebLink = (token: string) => `https://web.stremio.com/#/addons?addon=${encodeURIComponent(manifestUrl(token))}`;
// O endereço com a chave escondida, para mostrar na tela.
export const maskedManifestUrl = (token: string) => `${ADDON_BASE}/${token.slice(0, 4)}••••••••/manifest.json`;

const asLink = (data: unknown): StremioLink | null => {
  if (!data || typeof data !== 'object' || !('token' in (data as Record<string, unknown>))) return null;
  const raw = data as Partial<StremioLink>;
  return {
    token: String(raw.token),
    modules: (raw.modules || []).filter((m): m is StremioModule => STREMIO_MODULES.includes(m as StremioModule)),
    types: (raw.types || []).filter((t): t is StremioType => STREMIO_TYPES.includes(t as StremioType)),
    lang: raw.lang === 'en' ? 'en' : 'pt',
    createdAt: raw.createdAt || '',
    updatedAt: raw.updatedAt || '',
    lastSeenAt: raw.lastSeenAt || null,
    hits: Number(raw.hits) || 0,
    lists: Array.isArray(raw.lists) ? raw.lists : [],
  };
};

export async function getStremioLink(): Promise<StremioLink | null> {
  const { data, error } = await supabase.rpc('stremio_link_get');
  if (error) throw error;
  return asLink(data);
}

export async function saveStremioLink(modules: StremioModule[], types: StremioType[], lang: StremioLang): Promise<StremioLink | null> {
  const { data, error } = await supabase.rpc('stremio_link_save', { p_modules: modules, p_types: types, p_lang: lang });
  if (error) throw error;
  return asLink(data);
}

export async function rotateStremioLink(): Promise<StremioLink | null> {
  const { data, error } = await supabase.rpc('stremio_link_rotate');
  if (error) throw error;
  return asLink(data);
}

export async function deleteStremioLink(): Promise<void> {
  const { error } = await supabase.rpc('stremio_link_delete');
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// A prévia: a mesma resposta que o Stremio recebe
// ---------------------------------------------------------------------------

export interface StremioMeta {
  id: string;
  type: StremioType;
  name: string;
  poster?: string;
  description?: string;
  releaseInfo?: string;
}

export const catalogIdFor = (module: StremioModule, listId?: string) =>
  module === 'lists' ? (listId ? `co.list.${listId}` : null) : `co.${module}`;

export async function fetchStremioPreview(token: string, type: StremioType, catalogId: string, signal?: AbortSignal): Promise<StremioMeta[]> {
  const res = await fetch(`${FUNCTION_BASE}/${token}/catalog/${type}/${catalogId}.json`, { signal });
  if (!res.ok) throw new Error(`stremio_preview_${res.status}`);
  const body = await res.json();
  return Array.isArray(body?.metas) ? body.metas : [];
}

// A primeira parte da descrição é o recado do CineOracle (a previsão, a nota,
// o comentário do oráculo); depois vem a sinopse.
export const metaNote = (meta: StremioMeta): string => (meta.description || '').split('\n\n').slice(0, 2).filter((part, i) => i === 0 || part.startsWith('“')).join('\n\n');
