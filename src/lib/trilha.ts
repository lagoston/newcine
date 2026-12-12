import { supabase } from './supabase';
import type { ChipKind, Rarity } from './popcorn';
import { PopcornError } from './popcorn';

// A Trilha do Brejo: o jogo do pântano (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49, com o documento "Projeto: o jogo do
// pântano"): "Implante esse modal com maestria [...] se encontrar obstaculos na
// lógica do game ou tiver ideias [...] de melhorias e lapidações pode alterar a
// vontade. Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// Um modo aventura num mapa de 30 casas. A mariposa da pessoa lidera o grupo
// (a 1ª letra da Persona dá a classe, a 2ª dá o dom, os títulos avaliados dão a
// força). A canoa dá 1 dado a cada 8 h (guarda 3). Cada dado anda o grupo e a
// casa onde ele para decide o que acontece. Nada morre e nada depende de som.
//
// Aqui ficam só os tipos e as chamadas ao banco. Todas as regras e todos os
// sorteios moram lá (supabase/migrations/20261212010000_trilha_do_brejo.sql).
// O aplicativo só desenha o que o banco devolve.

export type Klass = 'warrior' | 'scout' | 'healer';
// a letra da prateleira (a 2ª do código da Persona) que dá o dom
export type Gift = 'M' | 'X' | 'P' | 'A' | 'C' | 'Z' | 'R' | 'F' | 'L';
export type PathId = 'a' | 'b';
export type RegionId = 1 | 2 | 3;

export type CharId = 'donkey' | 'firefly' | 'porter' | 'goblin' | 'gator' | 'moonblade' | 'ogre' | 'turtle';
export type EnemyId = 'rats' | 'thief' | 'twins' | 'shadows' | 'flood' | 'boss';
export type TrapId = 'mud' | 'stench' | 'sorrow' | 'lights' | 'fire';
export type ItemId = 'lantern' | 'boots' | 'oar' | 'sword' | 'rope' | 'powder' | 'staff' | 'amulet';

// O que cada casa é. `what` diz qual inimigo ou armadilha mora nela.
//   flood = casa do caminho alagado que só vira inimigo (o jacaré da enchente)
//   quando chove na cidade da pessoa; sem chuva é trilha comum
export type TileKind = 'trail' | 'chest' | 'meet' | 'enemy' | 'trap' | 'fork' | 'camp' | 'boss' | 'flood';
export interface TrailTile {
  n: number; // 1 a 30
  path: PathId | null; // null = casa comum aos dois caminhos
  kind: TileKind;
  what: EnemyId | TrapId | null;
}

export interface Leader {
  // lagarta = ainda sem Persona: força 2, sem classe e sem dom
  kind: 'moth' | 'larva';
  code: string | null;
  klass: Klass | null;
  gift: Gift | null;
  power: number; // 2, 3 ou 4
}

export interface RosterChar {
  id: CharId;
  stars: number; // 0 a 2 (cada estrela vale +1 de força)
}
export interface BagItem {
  id: ItemId;
  n: number;
}

// o grupo: até 2 companheiros e os itens de cada um ('leader' = a mariposa)
export type Member = 'leader' | CharId;
export type Gear = Partial<Record<Member, ItemId[]>>;

export interface TrailWeather {
  rain: boolean;
  fog: boolean;
  night: boolean;
  // a cidade da pessoa (null = ainda sem cidade: o tempo é o simulado)
  city: string | null;
}

export interface TrailState {
  ok: true;
  now: string;
  // a expedição em curso (1, 2, 3...) e quantas já foram vencidas
  exp: number;
  marks: number;
  // a casa onde o grupo está (0 = no cais, antes da casa 1)
  pos: number;
  // o caminho escolhido em cada região (null = ainda não escolheu)
  paths: Record<'1' | '2' | '3', PathId | null>;
  // a região cuja bifurcação espera a escolha (0 = nenhuma): sem escolher, não há dado
  at_fork: 0 | RegionId;
  dice: number;
  dice_cap: number;
  dice_period_s: number;
  // quando o próximo dado chega (null = a canoa está cheia)
  dice_next_at: string | null;
  leader: Leader;
  party: CharId[];
  gear: Gear;
  roster: RosterChar[];
  bag: BagItem[];
  // a força do grupo numa batalha comum (sem os bônus de lugar e de hora)
  power: number;
  // o que espera o próximo dado: cap3 = vale no máximo 3; lift = vale +2
  effects: { cap3: boolean; lift: boolean };
  // o que já foi usado hoje (zera à meia-noite de São Paulo)
  day: { scout: boolean; sage: boolean; worm: boolean; trap: boolean; first: boolean };
  weather: TrailWeather;
  // a neblina esconde as casas além da próxima (false com Lanterna, Vaga-lume ou o dom P)
  fog_hidden: boolean;
  rope_used: boolean;
  // quantas vezes o chefe já venceu o grupo nesta expedição (cada uma o deixa 1 ponto mais fraco)
  boss_tired: number;
  tiles: TrailTile[];
  // a força de cada inimigo nesta expedição
  enemies: Record<EnemyId, number>;
  chips: Record<ChipKind, number>;
  bait: number;
  // quantos itens repetidos há na mochila (a Cobra paga 1 ficha comum por 3)
  spare: number;
  // só a Conta Diretor: o painel de teste aparece
  tester?: boolean;
}

export interface Bonus {
  // de onde veio o ponto a mais (ou a menos): a classe, o dom, um item, um companheiro, a chuva...
  why: 'klass' | 'gift' | 'item' | 'char' | 'rain' | 'lift' | 'cap3' | 'night' | 'tired' | 'stars';
  id?: string;
  n: number;
}
export type Loot = { k: 'worm' } | { k: 'item'; id: ItemId; dup: boolean } | { k: 'chip'; kind: ChipKind };

export type TrailEvent =
  | { k: 'trail' }
  | { k: 'fork'; region: RegionId }
  | { k: 'camp'; die: boolean }
  | { k: 'chest'; loot: Loot }
  | { k: 'meet'; id: CharId; rarity: Rarity; first: boolean; stars: number; prize: ChipKind | null }
  | {
      k: 'battle';
      enemy: EnemyId;
      boss: boolean;
      enemy_power: number;
      party_power: number;
      die: number;
      bonus: Bonus[];
      won: boolean;
      // vencendo um inimigo comum: o baú; vencendo o chefe: a ficha especial e, na 2ª expedição, o amuleto
      loot: Loot | null;
      prize: ChipKind | null;
      amulet: boolean;
      // perdendo: quantas casas o grupo recuou
      back: number;
      // vencendo o chefe: a expedição que começa
      new_exp: number | null;
    }
  | {
      k: 'trap';
      id: TrapId;
      // quem livrou o grupo (null = caiu): um item, um companheiro, o dom L ou nada
      dodged: null | { why: 'item' | 'char' | 'gift'; id: string };
      effect: 'back' | 'lose_die' | 'cap3';
      back: number;
      // lose_die sem dado guardado não tira nada
      lost: boolean;
    };

export interface RollResult {
  ok: true;
  // o número do dado (ou o escolhido: 1 ou 2 do Batedor, 1 a 6 da Tartaruga)
  die: number;
  bonus: Bonus[];
  // as casas andadas, uma a uma (a última é onde o grupo parou antes do efeito da casa)
  walked: number[];
  from: number;
  // onde o grupo parou; `to` do estado pode ser menor (recuo de batalha ou armadilha)
  landed: number;
  event: TrailEvent;
  state: TrailState;
}

type Raw = Record<string, unknown>;
function unwrap<T>(reply: { data: unknown; error: unknown }): T {
  if (reply.error) throw reply.error;
  const raw = (reply.data ?? {}) as Raw;
  if (!raw.ok) throw new PopcornError(String(raw.error || 'unknown'), raw);
  return raw as T;
}

// Erros que o banco devolve ({ ok: false, error }): 'not_authenticated', 'closed'
// (o jogo não está aberto para a pessoa), 'no_canoe' (ainda não comprou a canoa),
// 'no_dice', 'fork' (falta escolher o caminho), 'used' (o poder do dia já foi
// usado), 'not_yours' (classe, personagem ou item que a pessoa não tem), 'bad'.
export async function fetchTrail(): Promise<TrailState> {
  return unwrap<TrailState>(await supabase.rpc('trilha_state'));
}

// mode: 'roll' = joga o dado; 'scout' = o Batedor anda 1 ou 2 casas (pick), uma
// vez por dia; 'sage' = a Tartaruga Sábia escolhe o número (pick 1 a 6), uma vez por dia
export async function rollTrail(mode: 'roll' | 'scout' | 'sage' = 'roll', pick?: number): Promise<RollResult> {
  return unwrap<RollResult>(await supabase.rpc('trilha_roll', { p_mode: mode, p_pick: pick ?? null }));
}

export async function chooseFork(path: PathId): Promise<{ state: TrailState }> {
  return unwrap(await supabase.rpc('trilha_fork', { p_path: path }));
}

// o grupo inteiro de uma vez: os companheiros (até 2) e os itens de cada membro
export async function setParty(members: CharId[], gear: Gear): Promise<{ state: TrailState }> {
  return unwrap(await supabase.rpc('trilha_party', { p_members: members, p_gear: gear }));
}

// a Cobra paga 1 ficha comum a cada 3 itens repetidos
export async function sellSpare(): Promise<{ chips: number; state: TrailState }> {
  return unwrap(await supabase.rpc('trilha_sell'));
}

// O painel de teste, que o banco só atende para a Conta Diretor:
// 'dice' (n dados), 'pos' (vai para a casa n), 'char' (ganha o personagem id),
// 'item' (ganha o item id), 'weather' (id: 'rain' | 'fog' | 'night' | 'clear' | 'real'),
// 'reset' (volta ao começo da expedição 1, sem álbum nem mochila)
export async function testTrail(what: 'dice' | 'pos' | 'char' | 'item' | 'weather' | 'reset', n?: number, id?: string): Promise<TrailState> {
  return unwrap<TrailState>(await supabase.rpc('trilha_test', { p_what: what, p_n: n ?? null, p_id: id ?? null }));
}
