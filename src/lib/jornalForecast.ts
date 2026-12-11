import { supabase } from './supabase';

// Previsão da Semana no jornal (11/12/2026): a cidade de cada pessoa, sete
// títulos da semana (terça a segunda) e um título extra pelo clima.
// Funções jornal_wx_* e get_jornal_forecast da migração
// 20261211180000_jornal_previsao_clima.sql. Quem fala com o Nominatim
// (OpenStreetMap) e com a MET Norway é o banco, nunca o aparelho.

export type WxClimate = 'sol' | 'calor' | 'nublado' | 'chuva' | 'tempestade' | 'neblina' | 'neve' | 'frio' | 'vento';
export type WxOracle = 'bogart' | 'fincher' | 'cypher';
export type WxMedia = 'movie' | 'tv';

export interface WxPick {
  id: number;
  mt: WxMedia;
  tp: string | null;
  te: string | null;
  pp: string | null;
  ppt: string | null;
  y: number | null;
  mood: string | null;
  oracle: WxOracle | null;
  tags: string[];
  climate: boolean;
}

export interface WxDay {
  date: string;
  climate: WxClimate | null;
  tmax: number | null;
  tmin: number | null;
  pick: WxPick | null;
}

export interface WxNamed {
  key: string;
  pt: string;
  en: string;
}

export interface WxTag extends WxNamed {
  kind: 'season' | 'epoch' | 'fest';
}

export interface WxFest extends WxNamed {
  from: string;
  on: boolean;
}

export interface WxPrefs {
  moods: string[];
  oracles: WxOracle[];
  media: WxMedia[];
  use_season: boolean;
  use_epoch: boolean;
  fest_off: string[];
}

export interface WxCity {
  name: string | null;
  region: string | null;
  country: string | null;
  cc: string | null;
}

export type WxForecast =
  | { status: 'off' }
  | { status: 'needs_setup'; moods: WxNamed[] }
  | {
      status: 'ok';
      moods: WxNamed[];
      city: WxCity;
      week_start: string;
      today: string;
      weather: 'ok' | 'pending' | 'error';
      climate: WxClimate | null;
      climate_moods: string[] | null;
      days: WxDay[];
      bonus: WxPick | null;
      bonus_climate: WxClimate | null;
      bonus_pending: boolean;
      tags: WxTag[];
      fests: WxFest[];
      prefs: WxPrefs;
    };

export interface WxPlace {
  name: string;
  region: string | null;
  country: string | null;
  cc: string | null;
  lat: number;
  lon: number;
}

export type WxSearch =
  | { status: 'ok'; q: string; results: WxPlace[] }
  | { status: 'pending' | 'error' | 'limit' | 'short' };

export async function fetchForecast(): Promise<WxForecast> {
  const { data, error } = await supabase.rpc('get_jornal_forecast');
  if (error) throw error;
  return data as WxForecast;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A busca no Nominatim é pedida pelo banco e chega um instante depois: o app
// pergunta de novo enquanto a resposta for "pending" (no máximo ~12 s).
export async function searchCity(q: string, lang: 'pt' | 'en'): Promise<WxSearch> {
  for (let i = 0; i < 10; i++) {
    const { data, error } = await supabase.rpc('jornal_wx_city_search', { p_q: q, p_lang: lang });
    if (error) throw error;
    const res = data as WxSearch;
    if (res.status !== 'pending') return res;
    await wait(1200);
  }
  return { status: 'error' };
}

export async function setCity(q: string, lang: 'pt' | 'en', index: number): Promise<boolean> {
  const { data, error } = await supabase.rpc('jornal_wx_set_city', { p_q: q, p_lang: lang, p_index: index });
  if (error) throw error;
  return Boolean((data as { ok?: boolean } | null)?.ok);
}

export async function setPrefs(p: WxPrefs): Promise<boolean> {
  const { data, error } = await supabase.rpc('jornal_wx_set_prefs', {
    p_moods: p.moods,
    p_oracles: p.oracles,
    p_media: p.media,
    p_use_season: p.use_season,
    p_use_epoch: p.use_epoch,
    p_fest_off: p.fest_off,
  });
  if (error) throw error;
  return Boolean((data as { ok?: boolean } | null)?.ok);
}
