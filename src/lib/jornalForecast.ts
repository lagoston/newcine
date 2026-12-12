import { supabase } from './supabase';

// A Previsão da Semana do jornal: a cidade de cada pessoa e 3 recomendações
// pela semana de lá.
//
// 11/12/2026: nasceu como sete títulos (um por dia) e um título extra pelo
// clima (migração 20261211180000_jornal_previsao_clima.sql).
// 12/12/2026 (Bruno: "no próximo jornal virão 3 recomendações para a semana
// com base no clima, nao uma todo dia, voce vai interpretar a semana"): a tela
// passou a ler get_jornal_week (migração 20261212160000_jornal_semana_tres.sql),
// que divide a semana em até 3 momentos e dá um título a cada um. A cidade, a
// busca e o tempo são os mesmos de antes. Quem fala com o Nominatim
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
}

export interface WxCity {
  name: string | null;
  region: string | null;
  country: string | null;
  cc: string | null;
}

// Um momento da semana e o título dele:
//   week    = o clima que domina a semana
//   weekend = o fim de semana, quando o clima dele é outro
//   days    = outro clima que aparece, com os dias ('AAAA-MM-DD')
//   tag     = uma festa, a época ou a estação da região (sem clima)
//   free    = sem nada disso: um título das prateleiras
export interface WxMoment {
  kind: 'week' | 'weekend' | 'days' | 'tag' | 'free';
  climate?: WxClimate | null;
  days?: string[];
  tag?: { key: string; kind: 'season' | 'epoch' | 'fest'; pt: string; en: string } | null;
  pick: WxPick | null;
}

export type WxWeek =
  | { status: 'off' }
  | { status: 'needs_city' }
  | {
      status: 'ok';
      city: WxCity;
      week_start: string;
      today: string;
      // pending = o tempo ainda está chegando (items vem null; a tela pergunta de novo)
      weather: 'ok' | 'pending' | 'error';
      climate: WxClimate | null;
      days: WxDay[];
      items: WxMoment[] | null;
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

export async function fetchWeek(): Promise<WxWeek> {
  const { data, error } = await supabase.rpc('get_jornal_week');
  if (error) throw error;
  return data as WxWeek;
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
