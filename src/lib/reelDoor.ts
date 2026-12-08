import { supabase } from './supabase';
import { parseUserPersona, mapPersonaEntry, type PersonaEntry, type UserPersona } from './persona';
import { getPendingInvite } from './invite';

// As portas dos reels (05/12/2026; claude/ponte-reels.md).
//
// Cada palavra falada no fim de um reel ("Comenta ESQUECER que eu te mando o
// link") é também um endereço: cineoracle.com/esquecer. A porta abre um
// baralho de títulos conhecidos, sem cadastro; com 10 notas em 3 prateleiras
// ou mais, os oráculos revelam a Persona (preview_persona, a mesma conta do
// banco); só então a pessoa dá o e-mail, com um código de 6 dígitos, para
// guardar as notas e o personagem.
//
// Uma porta nova é uma linha em public.reel_doors (slug, selo, obra do reel):
// o site não muda. Banco: supabase/migrations/20261205140000_portas_dos_reels.sql.

export type DoorMedia = 'movie' | 'tv';

export interface DoorCard {
  mediaType: DoorMedia;
  tmdbId: number;
  titlePt: string;
  titleEn: string;
  year: number | null;
  posterPath: string | null;
  posterPathPt: string | null;
  moodKey: string | null;
}

export interface ReelDoor {
  slug: string;
  label: string | null;
  // a obra do reel (a primeira carta), ou null numa porta genérica
  title: DoorCard | null;
  // o baralho inteiro, já com a obra do reel na frente
  deck: DoorCard[];
  // 08/12/2026: o convite de campanha que a porta guarda no aparelho de quem
  // chega (cineoracle.com/quero → 'quero': a conta nasce com 3 fichas
  // especiais), ou null
  invite: string | null;
  // a cena do modo demonstração: 'deck' (o baralho e a Persona) ou 'site' (o
  // passeio pelo site, DoorSiteDemo)
  demo: DoorDemoScene;
}

export type DoorDemoScene = 'deck' | 'site';

export interface DoorRating {
  mediaType: DoorMedia;
  tmdbId: number;
  rating: number;
}

type Row = Record<string, unknown>;

const num = (value: unknown): number => (typeof value === 'number' ? value : Number(value) || 0);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const mapCard = (row: Row): DoorCard | null => {
  const tmdbId = num(row.tmdb_id);
  const mediaType = row.media_type === 'tv' ? 'tv' : row.media_type === 'movie' ? 'movie' : null;
  if (!tmdbId || !mediaType) return null;
  return {
    mediaType,
    tmdbId,
    titlePt: str(row.title_pt),
    titleEn: str(row.title_en),
    year: row.year == null ? null : num(row.year) || null,
    posterPath: typeof row.poster_path === 'string' && row.poster_path ? row.poster_path : null,
    posterPathPt: typeof row.poster_path_pt === 'string' && row.poster_path_pt ? row.poster_path_pt : null,
    moodKey: typeof row.mood_key === 'string' && row.mood_key ? row.mood_key : null,
  };
};

export const cardKey = (card: { mediaType: DoorMedia; tmdbId: number }) => `${card.mediaType}:${card.tmdbId}`;

export const cardTitle = (card: DoorCard, language: string) =>
  language.startsWith('pt') ? card.titlePt || card.titleEn : card.titleEn || card.titlePt;

export const cardPoster = (card: DoorCard, language: string) =>
  language.startsWith('pt') ? card.posterPathPt || card.posterPath : card.posterPath || card.posterPathPt;

// O endereço como a porta guarda: minúsculas, sem acento ("ORÁCULO" → "oraculo").
export const normalizeSlug = (raw: string | null | undefined): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 30);

// null = a porta não existe (ou está desligada).
export async function fetchReelDoor(slug: string): Promise<ReelDoor | null> {
  const { data, error } = await supabase.rpc('get_reel_door', { p_slug: slug });
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;
  const raw = data as Row;
  const title = raw.title && typeof raw.title === 'object' ? mapCard(raw.title as Row) : null;
  const rest = Array.isArray(raw.deck) ? (raw.deck as Row[]).map(mapCard).filter((c): c is DoorCard => Boolean(c)) : [];
  return {
    slug: str(raw.slug) || slug,
    label: typeof raw.label === 'string' && raw.label ? raw.label : null,
    title,
    deck: title ? [title, ...rest.filter((c) => cardKey(c) !== cardKey(title))] : rest,
    invite: typeof raw.invite === 'string' && raw.invite ? raw.invite : null,
    demo: raw.demo === 'site' ? 'site' : 'deck',
  };
}

// A Persona sobre as notas guardadas no aparelho (o banco não grava nada).
export async function previewPersona(ratings: DoorRating[]): Promise<UserPersona | null> {
  const { data, error } = await supabase.rpc('preview_persona', {
    p_ratings: ratings.map((r) => ({ media_type: r.mediaType, tmdb_id: r.tmdbId, rating: r.rating })),
  });
  if (error) throw error;
  return parseUserPersona(data);
}

// Algumas Personas pelo código (o modo demonstração e as cartas da porta).
export async function fetchPersonasByCode(codes: string[]): Promise<PersonaEntry[]> {
  if (codes.length === 0) return [];
  const { data, error } = await supabase.from('cine_personas').select('*').in('code', codes);
  if (error) throw error;
  const byCode = new Map(((data ?? []) as Row[]).map((row) => [str(row.code), mapPersonaEntry(row)]));
  return codes.map((code) => byCode.get(code)).filter((p): p is PersonaEntry => Boolean(p));
}

// ---- medir a ponte: um passo por visita ----

export type DoorStep = 'arrived' | 'first_rating' | 'persona' | 'saved';

const VISIT_KEY = 'cineoracle:porta:visita';

export function doorVisitId(): string {
  try {
    const saved = window.sessionStorage.getItem(VISIT_KEY);
    if (saved) return saved;
    const fresh = crypto.randomUUID();
    window.sessionStorage.setItem(VISIT_KEY, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

// Nunca atrapalha a porta: erro de rede ou função ausente ficam em silêncio.
export function markDoorStep(slug: string, step: DoorStep, ref: string | null) {
  void supabase
    .rpc('reel_door_mark', { p_slug: slug, p_visit: doorVisitId(), p_step: step, p_ref: ref })
    .then(
      () => undefined,
      () => undefined,
    );
}

// ---- o que a pessoa já fez, guardado no aparelho ----
// Volta inteiro se ela sair para entrar com a conta (/auth) e voltar, ou
// recarregar a página no meio do baralho.

export interface DoorProgress {
  ratings: DoorRating[];
  skipped: string[];
}

const progressKey = (slug: string) => `cineoracle:porta:${slug}`;

export function readDoorProgress(slug: string): DoorProgress {
  try {
    const raw = window.localStorage.getItem(progressKey(slug));
    if (!raw) return { ratings: [], skipped: [] };
    const parsed = JSON.parse(raw) as Partial<DoorProgress>;
    const ratings = Array.isArray(parsed.ratings)
      ? parsed.ratings.filter(
          (r): r is DoorRating =>
            Boolean(r) && (r.mediaType === 'movie' || r.mediaType === 'tv') && Number.isFinite(r.tmdbId) && Number.isFinite(r.rating) && r.rating >= 0 && r.rating <= 10,
        )
      : [];
    const skipped = Array.isArray(parsed.skipped) ? parsed.skipped.filter((s): s is string => typeof s === 'string') : [];
    return { ratings, skipped };
  } catch {
    return { ratings: [], skipped: [] };
  }
}

export function writeDoorProgress(slug: string, progress: DoorProgress) {
  try {
    window.localStorage.setItem(progressKey(slug), JSON.stringify(progress));
  } catch {
    // sem armazenamento: o baralho só não volta depois de recarregar
  }
}

export function clearDoorProgress(slug: string) {
  try {
    window.localStorage.removeItem(progressKey(slug));
  } catch {
    // nada a limpar
  }
}

// As notas também viajam no endereço do botão do e-mail: quem confirma pelo
// botão (no Safari) não tem o armazenamento do navegador do Instagram, onde
// avaliou. Uma letra por carta do baralho: a = 0 … k = 10, "-" = sem nota.
export function encodeRatings(deck: DoorCard[], ratings: DoorRating[]): string {
  const byKey = new Map(ratings.map((r) => [cardKey(r), r.rating]));
  let out = '';
  for (const card of deck) {
    const value = byKey.get(cardKey(card));
    out += value === undefined ? '-' : String.fromCharCode(97 + Math.round(Math.min(10, Math.max(0, value))));
  }
  return out.replace(/-+$/, '');
}

export function decodeRatings(deck: DoorCard[], code: string | null | undefined): DoorRating[] {
  if (!code) return [];
  const out: DoorRating[] = [];
  for (let i = 0; i < code.length && i < deck.length; i += 1) {
    const value = code.charCodeAt(i) - 97;
    if (value >= 0 && value <= 10) out.push({ mediaType: deck[i].mediaType, tmdbId: deck[i].tmdbId, rating: value });
  }
  return out;
}

// ---- guardar ----

// O nome de usuário que a conta nova ganha (dá para trocar no Perfil): a parte
// do e-mail antes do @, só com letras, números e _, mais 4 números. O banco
// recusa nome repetido (e aí a conta ficaria sem perfil), então confere antes.
async function freshUsername(email: string): Promise<string> {
  const base =
    email
      .split('@')[0]
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9_]/g, '')
      .slice(0, 14) || 'cinefilo';
  const stem = base.length >= 3 ? base : `cinefilo_${base}`.slice(0, 14);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidate = `${stem}_${Math.floor(1000 + Math.random() * 9000)}`;
    const { data, error } = await supabase.from('profiles').select('id').eq('username', candidate).maybeSingle();
    if (!error && !data) return candidate;
  }
  return `cinefilo_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

// Pede o código de 6 dígitos. Conta nova: o e-mail "Confirme seu e-mail" (com
// o código). Conta que já existe: o e-mail de "link mágico" (o modelo dele
// precisa do código; ver supabase/templates/link-magico.html).
// O e-mail não tem conta? (O Supabase responde assim ao pedir o código sem
// deixar criar conta.)
const isNoAccount = (error: unknown): boolean => {
  const e = error as { status?: number; code?: string; message?: string } | null;
  const m = (e?.message || '').toLowerCase();
  return e?.code === 'otp_disabled' || m.includes('signups not allowed') || m.includes('user not found');
};

// 08/12/2026 (o Bruno testou com o e-mail da conta dele): primeiro tenta o
// código de uma conta que já existe, sem criar nada; só se o e-mail não tiver
// conta é que pede o código que cria a conta nova. Devolve qual dos dois foi.
// Conta antiga recebe o e-mail "Magic Link" do Supabase (precisa do modelo com
// o {{ .Token }}, supabase/templates/link-magico.html); conta nova, o "Confirm
// signup", que já tem o código.
export type DoorAccount = 'existing' | 'new';
export async function sendDoorCode(email: string, slug: string, ref: string | null, returnPath: string, language: string): Promise<DoorAccount> {
  const emailRedirectTo = `${window.location.origin}${returnPath}`;
  const existing = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo } });
  if (!existing.error) return 'existing';
  if (!isNoAccount(existing.error)) throw existing.error;

  const username = await freshUsername(email);
  const invite = getPendingInvite();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo,
      data: {
        username,
        lang: language.startsWith('pt') ? 'pt' : 'en',
        origem: `porta:${slug}`,
        ...(ref ? { origem_ref: ref } : {}),
        ...(invite ? { invite_code: invite } : {}),
      },
    },
  });
  if (error) throw error;
  return 'new';
}

export async function verifyDoorCode(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  if (!data.session) throw new Error('no_session');
  return data.session;
}

// As notas da porta entram na biblioteca de uma vez. O que já estava lá (quem
// já tinha conta) fica como estava: a porta nunca troca uma nota antiga.
export async function saveDoorRatings(userId: string, ratings: DoorRating[]): Promise<number> {
  if (ratings.length === 0) return 0;
  const rows = ratings.map((r) => ({ user_id: userId, movie_id: r.tmdbId, media_type: r.mediaType, rating: r.rating }));
  const { data, error } = await supabase
    .from('user_movies')
    .upsert(rows, { onConflict: 'user_id,movie_id,media_type', ignoreDuplicates: true })
    .select('movie_id');
  if (error) throw error;
  return Array.isArray(data) ? data.length : 0;
}
