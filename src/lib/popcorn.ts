import { supabase } from './supabase';
import { notifyJackpotChipsChanged } from './flyingChip';

// A Pipoqueira: o jogo do estúdio (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "Modal pipoqueira [...] terá um timer no estilo
// colheita feliz, a cada 24 horas ela vai dar um saquinho de pipocas."
//
// Aqui ficam só os tipos e as chamadas ao banco. Todas as regras moram lá
// (supabase/migrations/20261211000000_pipoqueira.sql): o que está pronto, o
// que cada região do lago esconde, quanto vale cada peixe. O aplicativo só
// desenha o que o banco devolve.

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ChipKind = 'common' | 'special' | 'legend';
export type PopTab = 'machine' | 'shop' | 'tank' | 'lake';
// 10/12/2026, 21h08 (Bruno: "Popcorn e aquário devem ser modais separados"):
// são dois modais. A Pipoqueira tem a máquina e a banca da Cobra; o Aquário
// tem o vidro e o lago. A aba diz de qual dos dois se trata.
export type PopGame = 'popcorn' | 'aquarium';
export const gameOf = (tab: PopTab | undefined): PopGame => (tab === 'tank' || tab === 'lake' ? 'aquarium' : 'popcorn');

export interface Mission {
  key: 'rate1' | 'watch1' | 'rate3';
  hours: number;
  goal: number;
  progress: number;
  claimed: boolean;
}

export interface ShopItem {
  id: string;
  // 11/12/2026: 'guide' = o Guia de Pesca (compra uma vez); 'chip' = a ficha comum (quantas quiser);
  // 'ticket' = a Passagem (troca a cidade do lago; gasta em travelTo, não em buyItem)
  // 12/12/2026 (Bruno, 11/12, 22h55: "a economia do jogo, bem como itens, devem
  // estar atrelados diretamente a banca da cobra assim como itens de pesca"):
  // 'trail' = a prateleira da Trilha do Brejo (o dado avulso, quantos quiser
  // até a canoa guardar 3, e os itens comuns; todos pedem a canoa)
  kind: 'studio' | 'kit' | 'decor' | 'guide' | 'chip' | 'ticket' | 'trail';
  price: number;
  open: boolean;
  requires: string | null;
  owned: boolean;
  // 11/12/2026: só Premium compra e veste (kits do Aquário e do Pântano, enfeites)
  premium?: boolean;
}

// 11/12/2026 (Bruno: "Cresce e vale mais"): o peixe chega filhote, vira adulto
// com 3 comidas e gigante com 7 (a mesma conta de popcorn_fish_size no banco).
export type FishSize = 0 | 1 | 2;
export const GROW_AT = [3, 7] as const;
export const sizeOf = (growth: number | undefined): FishSize => ((growth ?? 3) >= GROW_AT[1] ? 2 : (growth ?? 3) >= GROW_AT[0] ? 1 : 0);

export interface TankFish {
  id: number;
  sp: string;
  rarity: Rarity;
  hp: number;
  dead: boolean;
  friend: boolean;
  caught_at: string;
  fed_at: string;
  // 11/12/2026: o crescimento (comidas recebidas) e o tamanho (0 filhote, 1 adulto, 2 gigante)
  growth?: number;
  size?: FishSize;
}

export interface Tank {
  cap: number;
  fish: TankFish[];
  decor: string[];
  bait: number;
  bait_cap: number;
  cleaned_at: string | null;
  // 11/12/2026: o Zima Blue (de quem trouxe um amigo) limpa sozinho a cada 20 h
  zima?: boolean;
  // sem o Zima Blue: quando dá para limpar de novo (null = agora); com ele: quando ele limpa de novo
  clean_at: string | null;
  dirty: number;
  // o peixe no balde, esperando a decisão
  pending: string | null;
  // 11/12/2026: a comida. feed_at = quando dá para alimentar de novo (null = agora);
  // hungry = peixes que passaram dos 7 dias e perdem vida; fed_by = quem (outra
  // pessoa, pelo banner do perfil) deu a última comida
  feed_at?: string | null;
  hungry?: number;
  fed_by?: string | null;
  fed_by_at?: string | null;
  // 11/12/2026: o tubarão caça (há um vivo e nenhuma baleia viva de guarda)
  hunts?: boolean;
}

export interface PopcornState {
  ok: true;
  now: string;
  popcorn: number;
  ready: number;
  cap: number;
  period_s: number;
  // quando o próximo saquinho fica pronto (null = bandeja cheia)
  next_at: string | null;
  robot: boolean;
  zima?: boolean;
  // só a Conta Diretor: o painel de teste aparece
  tester?: boolean;
  // 11/12/2026: a cidade onde a pessoa pesca (null = ainda não escolheu)
  city?: string | null;
  missions: Mission[];
  resets_at: string;
  chips: Record<ChipKind, number>;
  // 11/12/2026: a pessoa é Premium (ou Diretor)
  premium?: boolean;
  shop: ShopItem[];
  // 12/12/2026 (a Trilha do Brejo): a canoa (kind 'studio', a primeira) e os
  // itens `kind: 'trail'` vêm nesta lista à parte, e não em `shop`, para o site
  // e o APK de antes não mostrarem na banca itens que não conhecem. Opcional:
  // o banco de antes da migração não a manda.
  trail_shop?: ShopItem[];
  equipped: { frame: string | null; banner: string | null } | null;
  tank: Tank | null;
}

export type Sky = 'clear' | 'cloudy' | 'drizzle' | 'wind' | 'fog' | 'storm';
export type Period = 'night' | 'dawn' | 'morning' | 'midday' | 'dusk';
export type Moon = 'full' | 'new' | 'waning' | 'waxing';
export interface WeatherBlock {
  from: string;
  until: string;
  sky: Sky;
  period: Period;
  wind: number;
  temp: number;
  moon: Moon;
}
export interface Weather extends WeatherBlock {
  key: string;
  pressure: 'falling' | 'rising' | 'steady';
  bite: number;
  next: WeatherBlock[];
  // 11/12/2026: 'met' = o tempo de verdade da cidade (MET Norway); 'sim' = o
  // simulado (sem cidade, ou enquanto o de verdade não chega: pending)
  source?: 'met' | 'sim';
  tz?: string;
  city?: string;
  pending?: boolean;
}

// Uma cidade onde se pesca (11/12/2026).
export interface City {
  id: string;
  name_pt: string;
  name_en: string;
  place_pt: string;
  place_en: string;
  region: 'br' | 'world';
  tz: string;
}

export type Sign = 'ripple' | 'glint' | 'shadow' | null;
export type Tile = { k: 'junk'; v: 'boot' | 'weeds' | 'can' } | { k: 'chip'; v: ChipKind } | { k: 'fish'; v: string; r: Rarity };

export interface Lake {
  ok: true;
  weather: Weather;
  // a cidade da pessoa (null = ainda não escolheu: o lago pede a escolha)
  city?: City | null;
  board: { id: number; signs: Sign[] };
  bait: number;
  pending: string | null;
  room: number;
  shark: boolean;
}

export interface CastResult {
  ok: true;
  region: number;
  pick: Tile;
  tiles: Tile[];
  bait: number;
  room: number;
  shark: boolean;
}

// O banco responde { ok: false, error } quando a regra não deixa.
export class PopcornError extends Error {
  code: string;
  state: PopcornState | null;
  extra: Record<string, unknown>;
  constructor(code: string, raw: Record<string, unknown>) {
    super(code);
    this.code = code;
    this.state = raw.state && typeof raw.state === 'object' ? (raw.state as PopcornState) : null;
    this.extra = raw;
  }
}

type Raw = Record<string, unknown>;
function unwrap<T>(reply: { data: unknown; error: unknown }): T {
  if (reply.error) throw reply.error;
  const raw = (reply.data ?? {}) as Raw;
  if (!raw.ok) throw new PopcornError(String(raw.error || 'unknown'), raw);
  return raw as T;
}

// O estúdio (a pipoqueira com o número, o aquário) e o saldo de fichas do
// Jackpot mostram coisas que o jogo muda: quem os desenha escuta estes avisos.
export const POPCORN_EVENT = 'cineoracle:popcorn';
export function popcornChanged(chips = false) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(POPCORN_EVENT));
  if (chips) notifyJackpotChipsChanged();
}

export async function fetchPopcorn(): Promise<PopcornState> {
  return unwrap<PopcornState>(await supabase.rpc('get_popcorn'));
}

export async function harvestPopcorn(): Promise<{ got: number; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_harvest'));
}

export async function claimMission(key: string): Promise<{ hours: number; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_claim_mission', { p_key: key }));
}

export async function buyItem(item: string): Promise<{ item: string; kind: ShopItem['kind']; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_buy', { p_item: item }));
}

export async function equipKit(item: string): Promise<{ frame_id: string; banner_id: string }> {
  return unwrap(await supabase.rpc('popcorn_equip_kit', { p_item: item }));
}

export async function cleanTank(): Promise<{ bait: number; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_tank_clean'));
}

export async function feedTank(): Promise<{ fed: number; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_tank_feed'));
}

// Alimentar os peixes de alguém pelo banner do perfil (11/12/2026): qualquer
// pessoa com conta, uma vez por dia por aquário, sem ganhar nada.
export async function feedAquarium(owner: string): Promise<{ fed: number; feed_at: string }> {
  return unwrap(await supabase.rpc('aquarium_feed', { p_owner: owner }));
}

export async function fetchLake(): Promise<Lake> {
  return unwrap<Lake>(await supabase.rpc('popcorn_lake'));
}

export async function castBait(board: number, region: number): Promise<CastResult> {
  return unwrap<CastResult>(await supabase.rpc('popcorn_cast', { p_board: board, p_region: region }));
}

export interface CatchResult {
  outcome: 'kept' | 'sold' | 'eaten';
  species: string;
  prize: ChipKind | null;
  state: PopcornState;
  // 11/12/2026: a troca (popcorn_swap): quem saiu do aquário e o que deixou
  swapped?: string;
  swap_prize?: ChipKind | null;
  swap_bonus?: ChipKind | null;
}
export async function decideCatch(keep: boolean): Promise<CatchResult> {
  return unwrap<CatchResult>(await supabase.rpc('popcorn_catch', { p_keep: keep }));
}

export async function sellFish(fish: number): Promise<{ prize: ChipKind; bonus?: ChipKind | null; size?: FishSize; species: string; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_fish_sell', { p_fish: fish }));
}

// 11/12/2026 (Bruno: "Trocar por um do aquário"): com o aquário cheio, um peixe
// da casa sai (vendido pelo tamanho; morto, só recolhido) e o do balde entra
export async function swapFish(fish: number): Promise<CatchResult> {
  return unwrap<CatchResult>(await supabase.rpc('popcorn_swap', { p_fish: fish }));
}

// recolher um peixe morto (11/12/2026: não deixa mais ficha, só libera o lugar)
export async function collectDead(owner: string, fish: number): Promise<{ prize: null | 'chip' | 'special'; species: string }> {
  return unwrap(await supabase.rpc('aquarium_collect', { p_owner: owner, p_fish: fish }));
}

// O Guia de Pesca (11/12/2026): cada espécie, onde mora e com que tempo
// aparece (null = com qualquer um; a lua vale por si, com qualquer céu).
export interface GuideSpecies {
  id: string;
  rarity: Rarity;
  zones: string[];
  skies: Sky[] | null;
  periods: Period[] | null;
  moons: Moon[] | null;
  predator: boolean;
  // 11/12/2026: viva no aquário, o tubarão não caça (as baleias)
  guard?: boolean;
  caught: boolean;
}
export async function fetchGuide(): Promise<GuideSpecies[]> {
  return unwrap<{ species: GuideSpecies[] }>(await supabase.rpc('get_fishing_guide')).species;
}

// As cidades onde se pesca e a Passagem (11/12/2026): a primeira é de graça;
// trocar gasta uma Passagem (o preço da Banca da Cobra).
export interface CityList {
  current: string | null;
  free: boolean;
  price: number;
  open: boolean;
  popcorn: number;
  cities: City[];
}
export async function fetchCities(): Promise<CityList> {
  return unwrap<CityList & { ok: true }>(await supabase.rpc('get_popcorn_cities'));
}
export async function travelTo(city: string): Promise<{ city: City; paid: number; state: PopcornState }> {
  return unwrap(await supabase.rpc('popcorn_travel', { p_city: city }));
}

// O painel de teste, que o banco só atende para a Conta Diretor.
// 11/12/2026: 'fish' (um peixe sorteado no aquário) e 'hunger' (a última comida há n horas)
// 12/12/2026: 'invite' (o convite de teste nos sussurros: 1 = robô, 2 = Zima Blue) e 'accept' (aceitá-lo)
export async function testPanel(what: 'friends' | 'popcorn' | 'bait' | 'dirty' | 'fish' | 'hunger' | 'grow' | 'invite' | 'accept', n?: number): Promise<PopcornState> {
  return unwrap<PopcornState>(await supabase.rpc('popcorn_test', { p_what: what, p_n: n ?? null }));
}

// quanto vale um peixe vivo na banca (a mesma regra do banco, só para o rótulo)
export const sellChip = (rarity: Rarity): ChipKind => (rarity === 'legendary' ? 'legend' : rarity === 'epic' ? 'special' : 'common');
// 11/12/2026: pelo tamanho (popcorn_size_chip): filhote vale menos; o gigante leva ainda +1 comum, à parte
export const sizeChip = (rarity: Rarity, size: FishSize): ChipKind => (size === 0 ? (rarity === 'legendary' ? 'special' : 'common') : sellChip(rarity));
