import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.39.0';

// title-imdb — o IMDb ID (tt…) de cada título do movie_cache (10/12/2026;
// claude/stremio.md). O Stremio só entende IMDb; o banco fala TMDB.
//
// Só o banco chama (chave interna, como os modos internos da cache-title):
//   • due: procura os títulos que a title_imdb_due devolve (os que nunca foram
//     procurados e os lançamentos que o TMDB ainda não ligou ao IMDb). É a
//     carga inicial e a rodada da madrugada (agenda title-imdb-sweep).
//   • fill: procura a lista recebida { titles: [{ id, type }] }.
//
// Cada título custa 1 pedido leve ao TMDB (/external_ids). Os títulos que
// entram ou são atualizados pela cache-title já saem de lá com o IMDb; esta
// função cobre o que veio antes e o que o TMDB demorou a ligar.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, X-Internal-Key',
};

const TMDB_API_KEY = Deno.env.get('TMDB_API_KEY') || '';
const TMDB = 'https://api.themoviedb.org/3';
const CONCURRENCY = 6;
const MAX_TITLES = 1000;

type MediaType = 'movie' | 'tv';
type Ref = { id: number; type: MediaType };
type Found = { tmdb_id: number; media_type: MediaType; imdb_id: string | null; status: 'ok' | 'missing' | 'gone'; checked_at: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const IMDB_RE = /^tt[0-9]{5,10}$/;
const cleanImdb =(raw: unknown): string | null => {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return IMDB_RE.test(value) ? value : null;
};

function normalizeRefs(input: unknown, max: number): Ref[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Ref[] = [];
  for (const item of input) {
    const id = Number((item as any)?.id ?? (item as any)?.tmdb_id);
    const rawType = (item as any)?.type ?? (item as any)?.media_type;
    const type: MediaType = rawType === 'tv' ? 'tv' : 'movie';
    if (!Number.isInteger(id) || id <= 0) continue;
    const key = `${type}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id, type });
    if (out.length >= max) break;
  }
  return out;
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

// null = o TMDB não respondeu direito (tenta de novo noutra rodada, sem gravar)
async function lookup(ref: Ref): Promise<Found | null> {
  const url = `${TMDB}/${ref.type}/${ref.id}/external_ids?api_key=${TMDB_API_KEY}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(10, Number(res.headers.get('retry-after')) || 2);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const checked_at = new Date().toISOString();
    if (res.status === 404) {
      await res.body?.cancel();
      return { tmdb_id: ref.id, media_type: ref.type, imdb_id: null, status: 'gone', checked_at };
    }
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const data = await res.json().catch(() => null);
    if (!data) return null;
    const imdb = cleanImdb(data.imdb_id);
    return { tmdb_id: ref.id, media_type: ref.type, imdb_id: imdb, status: imdb ? 'ok' : 'missing', checked_at };
  }
  return null;
}

async function save(supabase: SupabaseClient, rows: Found[]): Promise<string | null> {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('title_external_ids').upsert(rows.slice(i, i + 200), { onConflict: 'tmdb_id,media_type' });
    if (error) return error.message;
  }
  return null;
}

async function isInternal(req: Request, supabase: SupabaseClient): Promise<boolean> {
  const key = req.headers.get('x-internal-key');
  if (!key) return false;
  const { data } = await supabase.rpc('check_internal_key', { p_key: key });
  return data === true;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (!(await isInternal(req, supabase))) return json({ error: 'forbidden' }, 403);

  const body = await req.json().catch(() => ({}));
  const mode = typeof body?.mode === 'string' ? body.mode : 'due';

  try {
    let refs: Ref[] = [];
    if (mode === 'due') {
      const limit = Math.max(1, Math.min(MAX_TITLES, Number(body.limit) || 300));
      const { data, error } = await supabase.rpc('title_imdb_due', { p_limit: limit });
      if (error) throw error;
      refs = normalizeRefs((data || []).map((d: any) => ({ id: d.tmdb_id, type: d.media_type })), limit);
    } else if (mode === 'fill') {
      refs = normalizeRefs(body.titles, 100);
    } else {
      return json({ error: 'unknown_mode' }, 400);
    }

    const started = Date.now();
    const found = (await mapLimited(refs, CONCURRENCY, lookup)).filter((f): f is Found => !!f);
    const saveError = await save(supabase, found);
    return json({
      mode,
      asked: refs.length,
      ok: found.filter((f) => f.status === 'ok').length,
      missing: found.filter((f) => f.status === 'missing').length,
      gone: found.filter((f) => f.status === 'gone').length,
      failed: refs.length - found.length,
      ms: Date.now() - started,
      error: saveError,
    });
  } catch (error) {
    console.error('title-imdb error', error);
    return json({ error: 'internal_error' }, 500);
  }
});
