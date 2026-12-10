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

// ---------------------------------------------------------------------------
// Pôr o CineOracle no topo do Stremio (10/12/2026)
// ---------------------------------------------------------------------------
// O Stremio mostra as fileiras na ordem dos add-ons da conta, e o app não deixa
// mudar essa ordem: o Cinemeta (Popular, Em alta…) fica sempre em cima. Aqui a
// pessoa entra na conta do Stremio pelo código oficial (link.stremio.com, o
// mesmo das TVs), e esta página, no próprio navegador:
//   1. lê a lista de add-ons da conta;
//   2. põe o CineOracle em primeiro (instala, se ainda não estava, e tira os
//      endereços antigos do CineOracle, de chaves trocadas);
//   3. grava a lista com os outros add-ons na mesma ordem de antes;
//   4. sai da conta (a chave da sessão deixa de valer).
// Nada passa pelo servidor do CineOracle; a chave da conta do Stremio fica só
// na memória da página, durante esses passos.
// O CineOracle só tem fileiras (nenhuma ficha de título), então ir para cima
// do Cinemeta não muda de onde vêm as fichas, os episódios nem a busca.

const STREMIO_API = 'https://api.strem.io/api';
const STREMIO_LINK_API = 'https://link.stremio.com/api/v2';

export interface StremioLinkCode {
  code: string;
  link: string;
  qrcode: string;
}

type StremioDescriptor = {
  transportUrl: string;
  transportName?: string;
  manifest: { id?: string; name?: string; [key: string]: unknown };
  flags?: { official?: boolean; protected?: boolean; [key: string]: unknown };
  [key: string]: unknown;
};

export class StremioAccountError extends Error {}

// O corpo vai como texto puro (sem Content-Type de JSON): é um pedido simples
// para o navegador, sem a consulta prévia de CORS. É assim que o próprio
// Stremio Web e as ferramentas da comunidade falam com essa API.
async function stremioApi<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${STREMIO_API}/${method}`, { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!data || data.error || !('result' in data)) {
    throw new StremioAccountError(data?.error?.message || `stremio_${method}_failed`);
  }
  return data.result as T;
}

export async function createStremioLinkCode(): Promise<StremioLinkCode> {
  const res = await fetch(`${STREMIO_LINK_API}/create?type=Create`);
  const data = await res.json().catch(() => null);
  const result = data?.result;
  if (!result?.code || !result?.link) throw new StremioAccountError('stremio_link_create_failed');
  return { code: String(result.code), link: String(result.link), qrcode: String(result.qrcode || '') };
}

// A chave da sessão, quando a pessoa já confirmou o código; null enquanto não.
export async function readStremioLinkCode(code: string): Promise<string | null> {
  const res = await fetch(`${STREMIO_LINK_API}/read?type=Read&code=${encodeURIComponent(code)}`);
  const data = await res.json().catch(() => null);
  const key = data?.result?.authKey;
  return typeof key === 'string' && key ? key : null;
}

const isCineOracleAddon = (addon: StremioDescriptor) =>
  addon?.manifest?.id === 'com.cineoracle.addon' || /cineoracle\.com\/stremio\/addon\//.test(addon?.transportUrl || '');

export type StremioTopResult = 'moved' | 'installed' | 'already';

export async function putCineOracleOnTop(authKey: string, token: string): Promise<StremioTopResult> {
  const got = await stremioApi<{ addons?: StremioDescriptor[] }>('addonCollectionGet', { type: 'AddonCollectionGet', authKey, update: true });
  const addons = got?.addons;
  if (!Array.isArray(addons)) throw new StremioAccountError('stremio_collection_unreadable');

  const mine = manifestUrl(token);
  const current = addons.find((a) => isCineOracleAddon(a) && (a.transportUrl || '').includes(token));
  const others = addons.filter((a) => !isCineOracleAddon(a));
  const stale = addons.length - others.length - (current ? 1 : 0);
  if (current && addons[0] === current && stale === 0) return 'already';

  let ours = current;
  if (!ours) {
    // ainda não estava instalado: o mesmo descritor que o Stremio monta ao instalar
    const res = await fetch(`${FUNCTION_BASE}/${token}/manifest.json`);
    if (!res.ok) throw new StremioAccountError('cineoracle_manifest_failed');
    const manifest = await res.json();
    ours = { transportUrl: mine, transportName: 'http', manifest, flags: { official: false, protected: false } };
  }

  const next = [ours, ...others];
  // conferência antes de gravar: nenhum outro add-on some nem troca de lugar
  if (next.length !== others.length + 1 || next.slice(1).some((a, i) => a !== others[i])) {
    throw new StremioAccountError('stremio_collection_mismatch');
  }
  await stremioApi('addonCollectionSet', { type: 'AddonCollectionSet', authKey, addons: next });
  return current ? 'moved' : 'installed';
}

// Encerra a sessão aberta pelo código (a chave deixa de valer). Erro aqui não
// atrapalha: a ordem já foi gravada.
export async function closeStremioSession(authKey: string): Promise<void> {
  try {
    await stremioApi('logout', { type: 'Logout', authKey });
  } catch {
    // a sessão vence sozinha
  }
}
