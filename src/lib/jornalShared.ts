// O jornal dos oráculos (03/12/2026): o que o e-mail, o editor do Diretor e a
// página do jornal no site dividem. Sem nada do Supabase aqui (o e-mail é
// montado com isto também fora do site, na bancada).
//
// Pedido do Bruno (13h25): "quero botar a resenha filosófica de uma obra, uma
// noticia da semana relevante, e talvez uma homenagem a um falecido de
// relevancia, ou alguma outra coisa que posso resolver fazer, algo inspirado no
// estilo do jornal The News". Cada edição é uma Transmissão: a resenha é a
// matéria principal; as seções vêm depois dela (até 6, na ordem que o Diretor
// escolher). Migração 20261203160000_jornal_dos_oraculos.sql.

export type JornalSectionKind = 'news' | 'tribute' | 'note';

export interface JornalSection {
  id: string;
  kind: JornalSectionKind;
  title: string;
  body: string;
  // a imagem (notícia e extra: um link, GIF vale; homenagem: a foto do TMDB)
  image_url?: string | null;
  image_w?: number | null;
  image_h?: number | null;
  caption?: string | null;
  // a fonte da notícia
  link_url?: string | null;
  link_label?: string | null;
  // quem a homenagem lembra
  person_name?: string | null;
  person_years?: string | null;
  person_tmdb?: number | null;
}

export const MAX_SECTIONS = 6;
export const JORNAL_NAME = 'Transmissões dos Oráculos';
export const SITE = 'https://cineoracle.com';
export const jornalUrl = (n: number) => `${SITE}/jornal/${n}`;

// o rótulo de cada seção: o emoji (o jeito do The News), o nome, a cor e o
// fundo escuro do selo (no e-mail, o texto do selo é creme sobre esse fundo: o
// modo escuro do Gmail troca texto colorido pela cor oposta, fundo não)
export const SECTION_META: Record<JornalSectionKind, { emoji: string; pt: string; en: string; color: string; ink: string }> = {
  news: { emoji: '📰', pt: 'Notícia da semana', en: 'News of the week', color: '#7DD3FC', ink: '#12324A' },
  tribute: { emoji: '🕯️', pt: 'Homenagem', en: 'Tribute', color: '#F5C451', ink: '#3A2A12' },
  note: { emoji: '✨', pt: 'Extra', en: 'Extra', color: '#C4B5FD', ink: '#2E2150' },
};

// O título que aparece no índice: o da seção; na homenagem, o nome da pessoa.
export const sectionHeading = (s: JornalSection): string => (s.kind === 'tribute' ? (s.person_name || s.title || '').trim() : (s.title || '').trim());

// Seção vazia (sem título, nome, texto nem imagem) não entra no jornal.
export const sectionFilled = (s: JornalSection | null | undefined): s is JornalSection =>
  !!s && !!((s.title || '').trim() || (s.body || '').trim() || (s.person_name || '').trim() || (s.image_url || '').trim());

// "variety.com", para o link da fonte quando não há nome
export function linkHost(url: string | null | undefined): string {
  try {
    return new URL(String(url)).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Tempo de leitura: 200 palavras por minuto, no mínimo 1.
export function readingMinutes(texts: (string | null | undefined)[]): number {
  const words = texts.join(' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

// ----------------------------------------------------- o ingresso de cada um
//
// 03/12/2026, pedido do Bruno: "No jornal do site, vamos adaptar para ja
// entregar a nota prevista para o usuário, ou caso o usuário ja tenha visto
// adaptar a pergunta e o botão para ele escrever uma resenha, e caso ele ja
// tenha feito os dois adaptar também, e caso não tenha previsão de nota
// adaptar também". O e-mail é igual para todos (a pergunta e o botão fixos); a
// folha do site lê a conta de quem abre (get_jornal_me, migração
// 20261203190000) e o ingresso vira um destes:
//   predict  não viu e há previsão: a nota que o Oráculo prevê;
//   review   já viu (deu nota) e não escreveu resenha: a nota dela + escrever;
//   done     deu nota e escreveu: as duas coisas feitas + ver a resenha;
//   none     não viu e não há previsão (sem Persona, poucos votos, série de
//            fora das prateleiras, falha): o porquê + abrir a obra;
//   loading  ainda lendo (a pergunta do e-mail, com o "?,?").

// a relação de quem lê com uma obra (get_jornal_me)
export interface JornalRelation {
  media_type?: 'movie' | 'tv';
  tmdb_id?: number;
  rating?: number | null;
  listed?: boolean;
  reviewed?: boolean;
  prediction?: { status?: string; predictedRating?: unknown } | null;
}

export interface JornalMe extends JornalRelation {
  v?: number;
  status: 'ok' | 'anon' | 'no_title';
  // na transmissão cruzada (04/12/2026), a relação com a segunda obra
  cross?: JornalRelation | null;
}

export type TicketNoneReason = 'no_persona' | 'few_votes' | 'outside_series' | 'other';

export type TicketView =
  | { kind: 'loading' }
  | { kind: 'predict'; predicted: number; listed: boolean }
  | { kind: 'review'; rating: number }
  | { kind: 'done'; rating: number }
  | { kind: 'none'; reason: TicketNoneReason };

// undefined = ainda lendo; null = a leitura falhou
export function ticketView(me: JornalMe | null | undefined): TicketView {
  if (me === undefined) return { kind: 'loading' };
  if (!me || me.status !== 'ok') return { kind: 'none', reason: 'other' };
  if (typeof me.rating === 'number') return me.reviewed ? { kind: 'done', rating: me.rating } : { kind: 'review', rating: me.rating };
  const p = me.prediction;
  if (p && p.status === 'ok' && typeof p.predictedRating === 'number' && Number.isFinite(p.predictedRating)) {
    return { kind: 'predict', predicted: p.predictedRating, listed: !!me.listed };
  }
  const reason = p?.status;
  return { kind: 'none', reason: reason === 'no_persona' || reason === 'few_votes' || reason === 'outside_series' ? reason : 'other' };
}

// O ingresso da segunda obra de uma transmissão cruzada (04/12/2026): a mesma
// regra, com a relação que vem em "cross".
export function crossTicketView(me: JornalMe | null | undefined): TicketView {
  if (me === undefined) return { kind: 'loading' };
  if (!me || me.status !== 'ok' || !me.cross) return { kind: 'none', reason: 'other' };
  return ticketView({ ...me.cross, status: 'ok' });
}

// ------------------------------------------------- a transmissão cruzada
//
// 04/12/2026, pedido do Bruno: "uma transmissão cruzada, que permite conectar
// duas obras em uma mesma transmissão". A primeira obra continua nas colunas
// de sempre; a segunda fica em cross_work (migração 20261204150000). O e-mail
// e a folha do jornal mostram as duas lado a lado, e o ingresso do site lê a
// relação de quem lê com cada uma.

export interface CrossWork {
  media_type: 'movie' | 'tv';
  tmdb_id: number;
  title_name: string | null;
  title_year: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
}

// "Westworld × Ex Machina"
export const crossTitle = (a: string | null | undefined, b: string | null | undefined) => [a, b].filter(Boolean).join(' × ');

// ------------------------------------------------------------ as citações
//
// 04/12/2026, pedido do Bruno: "Adicionar referencia de transmissão anterior,
// que quando citada de uma maneira específica a torna clicavel para acessar a
// transmissão referida". A maneira: escrever "Transmissão #01" no texto (com
// ou sem acento, maiúscula ou minúscula, com ou sem o zero). Vira link só para
// uma edição anterior que já saiu (no e-mail, enviada ou agendada); senão fica
// texto. A mesma regra está no banco (director.jornal_refs), que diz ao site
// quais citações de uma edição viram link.

const REF_RE = /\bTransmiss[ãa]o\s+#0*(\d{1,4})(?!\d)/gi;
// uma nova a cada uso (a regex global guarda onde parou)
export const refRegex = () => new RegExp(REF_RE.source, 'gi');

// as edições que viram link: número → manchete
export type RefMap = Record<number, string>;

export const refToken = (n: number) => `Transmissão #${String(n).padStart(2, '0')}`;

// os números citados (sem repetir, em ordem)
export function refNumbers(texts: (string | null | undefined)[]): number[] {
  const found = new Set<number>();
  for (const text of texts) {
    if (!text) continue;
    for (const m of text.matchAll(refRegex())) found.add(Number(m[1]));
  }
  return [...found].filter((n) => n > 0).sort((a, b) => a - b);
}

// o texto em pedaços: o que é texto e o que é citação (com o número)
export function splitRefs(text: string): (string | { ref: number; text: string })[] {
  const out: (string | { ref: number; text: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(refRegex())) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push({ ref: Number(m[1]), text: m[0] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
