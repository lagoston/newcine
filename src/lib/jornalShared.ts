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
