import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.39.0';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { ART_EFFECTS, bakeEffect, type ArtEffect } from './art.ts';

// stremio — o add-on do CineOracle para o Stremio (10/12/2026;
// claude/stremio.md).
//
// Endereço público: https://cineoracle.com/stremio/addon/<chave>/manifest.json
// (o Netlify repassa tudo de /stremio/addon/* para cá; ver public/_redirects).
// verify_jwt desligado: o Stremio não manda login. Quem diz de quem são as
// fileiras é a chave no endereço (stremio_links, criada na página /stremio).
//
// O protocolo de add-on do Stremio (só leitura):
//   /<chave>/manifest.json                     → o manifesto: as fileiras ligadas
//   /<chave>/catalog/<tipo>/<id>.json           → uma fileira (até 100 títulos)
//   /<chave>/catalog/<tipo>/<id>/<extras>.json  → com filtro (genre=…) e página (skip=…)
//   /<chave>/configure e /configure             → a página /stremio do site
//   /art/<item>/<efeito>.jpg                    → o pôster equipado com o efeito
//                                                 assado (art.ts; uma vez só: depois
//                                                 a fileira aponta para o Storage)
//
// Os títulos vão com o IMDb (tt…): a ficha, os episódios e onde assistir o
// próprio Stremio busca (no Cinemeta e nos outros add-ons da pessoa). Daqui
// saem a fileira, o pôster e o recado do oráculo, que aparece no Descobrir.

const SITE = 'https://cineoracle.com';
const CONFIGURE_URL = `${SITE}/stremio`;
const TMDB_API_KEY = Deno.env.get('TMDB_API_KEY') || '';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

type Lang = 'pt' | 'en';
type StremioType = 'movie' | 'series';
type ModuleKey = 'watchlist' | 'bogart' | 'fincher' | 'cypher' | 'ten' | 'whispers' | 'library' | 'lists';
type ListInfo = { id: string; name: string; movie: number; tv: number };
type ManifestData = {
  username: string | null;
  modules: ModuleKey[];
  types: StremioType[];
  lang: Lang;
  moods: { key: string; name: string }[];
  lists: ListInfo[];
};
type Extra = { name: string; isRequired?: boolean; options?: string[]; optionsLimit?: number };
type Catalog = { type: StremioType; id: string; name: string; extra: Extra[]; extraSupported: string[] };

const TEXT = {
  pt: {
    watchlist: '📌 Sua Watchlist',
    bogart: '🐸 Bogart para você',
    fincher: '🦊 Fincher para você',
    cypher: '🐍 Cypher para você',
    ten: '🔮 Seus possíveis 10',
    whispers: '💬 Sussurros dos amigos',
    library: '📚 Sua biblioteca',
    list: (name: string) => `📜 ${name}`,
    recent: 'Mais recentes',
    best: 'Maior previsão',
    rated: (n: number) => `Nota ${n}`,
    description: (user: string | null) =>
      `${user ? `Os oráculos de @${user}` : 'Os seus oráculos'} no Stremio: a Watchlist, a biblioteca, as listas, os sussurros dos amigos e o que Bogart, Fincher e Cypher preveem 7 ou mais para você. As fileiras mudam a cada nota que você dá no CineOracle.`,
  },
  en: {
    watchlist: '📌 Your Watchlist',
    bogart: '🐸 Bogart for you',
    fincher: '🦊 Fincher for you',
    cypher: '🐍 Cypher for you',
    ten: '🔮 Your potential 10s',
    whispers: '💬 Whispers from friends',
    library: '📚 Your library',
    list: (name: string) => `📜 ${name}`,
    recent: 'Most recent',
    best: 'Highest prediction',
    rated: (n: number) => `Rated ${n}`,
    description: (user: string | null) =>
      `${user ? `@${user}'s oracles` : 'Your oracles'} on Stremio: your Watchlist, library, lists, whispers from friends and what Bogart, Fincher and Cypher predict you'll rate 7 or more. The rows change with every rating you give on CineOracle.`,
  },
};

const json = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge > 0 ? `max-age=${maxAge}, stale-while-revalidate=600, stale-if-error=86400` : 'no-store',
    },
  });

const redirect = (to: string) => new Response(null, { status: 302, headers: { ...corsHeaders, Location: to } });

const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;
const SKIP = (): Extra => ({ name: 'skip', isRequired: false });

function buildCatalogs(data: ManifestData): Catalog[] {
  const lang: Lang = data.lang === 'en' ? 'en' : 'pt';
  const t = TEXT[lang];
  const moods = (data.moods || []).map((m) => m.name).filter(Boolean);
  const ratings = Array.from({ length: 11 }, (_, i) => t.rated(10 - i));
  const out: Catalog[] = [];
  const push = (type: StremioType, id: string, name: string, extra: Extra[]) =>
    out.push({ type, id, name, extra, extraSupported: extra.map((e) => e.name) });

  for (const mod of data.modules || []) {
    for (const type of ['movie', 'series'] as StremioType[]) {
      if (!(data.types || []).includes(type)) continue;
      switch (mod) {
        case 'watchlist':
          push(type, 'co.watchlist', t.watchlist, [{ name: 'genre', isRequired: false, options: [t.recent, t.best] }, SKIP()]);
          break;
        case 'bogart':
        case 'fincher':
        case 'cypher':
          push(type, `co.${mod}`, t[mod], [{ name: 'genre', isRequired: false, options: moods }, SKIP()]);
          break;
        case 'ten':
          push(type, 'co.ten', t.ten, []);
          break;
        case 'whispers':
          push(type, 'co.whispers', t.whispers, [SKIP()]);
          break;
        case 'library':
          push(type, 'co.library', t.library, [{ name: 'genre', isRequired: false, options: ratings }, SKIP()]);
          break;
        case 'lists':
          for (const list of data.lists || []) {
            const count = type === 'series' ? list.tv : list.movie;
            if (count > 0) push(type, `co.list.${list.id}`, t.list(list.name), [SKIP()]);
          }
          break;
      }
    }
  }
  return out;
}

function buildManifest(data: ManifestData) {
  const lang: Lang = data.lang === 'en' ? 'en' : 'pt';
  return {
    id: 'com.cineoracle.addon',
    version: '1.0.0',
    name: 'CineOracle',
    description: TEXT[lang].description(data.username),
    logo: `${SITE}/assets/icon-512.png`,
    background: `${SITE}/assets/og-cineoracle.jpg`,
    types: (data.types || []).filter((tp) => tp === 'movie' || tp === 'series'),
    resources: ['catalog'],
    catalogs: buildCatalogs(data),
    behaviorHints: { configurable: true, configurationRequired: false },
    contactEmail: 'support@cineoracle.com',
  };
}

// "genre=Sombrio%20e%20Assustador&skip=100" → { genre, skip }
function parseExtras(raw: string | undefined): { genre: string | null; skip: number } {
  if (!raw) return { genre: null, skip: 0 };
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { genre: null, skip: 0 };
  }
  const genre = params.get('genre');
  const skip = Number(params.get('skip') || 0);
  return {
    genre: genre && genre.trim() ? genre.trim().slice(0, 80) : null,
    skip: Number.isFinite(skip) && skip > 0 ? Math.min(Math.floor(skip), 5000) : 0,
  };
}

// Títulos da pessoa ainda sem IMDb: procura no TMDB por trás e grava (a
// próxima abertura do Stremio já os mostra). No máximo 10 por pedido.
async function fillImdb(supabase: SupabaseClient, titles: { id: number; type: 'movie' | 'tv' }[]): Promise<void> {
  const rows: Record<string, unknown>[] = [];
  for (const title of titles.slice(0, 10)) {
    if (!Number.isInteger(title.id) || title.id <= 0) continue;
    const type = title.type === 'tv' ? 'tv' : 'movie';
    try {
      const res = await fetch(`https://api.themoviedb.org/3/${type}/${title.id}/external_ids?api_key=${TMDB_API_KEY}`);
      const checked_at = new Date().toISOString();
      if (res.status === 404) {
        await res.body?.cancel();
        rows.push({ tmdb_id: title.id, media_type: type, imdb_id: null, status: 'gone', checked_at });
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel();
        continue;
      }
      const data = await res.json();
      const raw = typeof data?.imdb_id === 'string' ? data.imdb_id.trim() : '';
      const imdb = /^tt[0-9]{5,10}$/.test(raw) ? raw : null;
      rows.push({ tmdb_id: title.id, media_type: type, imdb_id: imdb, status: imdb ? 'ok' : 'missing', checked_at });
    } catch {
      // sem rede agora: fica para a rodada da madrugada
    }
  }
  if (rows.length === 0) return;
  const { error } = await supabase.from('title_external_ids').upsert(rows, { onConflict: 'tmdb_id,media_type', ignoreDuplicates: true });
  if (error) console.error('stremio fill', error.message);
}

// O pôster do Poster Jackpot com o efeito assado (10/12/2026). Só assa um
// pôster que alguém tem equipado com aquele efeito (stremio_art_source); guarda
// no balde stremio-art e anota em stremio_art, para a fileira apontar direto
// para o Storage nas próximas vezes.
const ART_BUCKET = 'stremio-art';
// o mesmo endereço que stremio_catalog monta (o SUPABASE_URL de dentro da função pode ser outro)
const ART_PUBLIC = 'https://hewixvcatnuqftalzmtg.supabase.co/storage/v1/object/public/stremio-art/';
async function serveArt(supabase: SupabaseClient, itemRaw: string, fileRaw: string): Promise<Response> {
  const item = Number(itemRaw);
  const effect = fileRaw.replace(/\.jpg$/, '') as ArtEffect;
  if (!Number.isInteger(item) || item <= 0 || !fileRaw.endsWith('.jpg') || !ART_EFFECTS.includes(effect)) {
    return json({ error: 'not_found' }, 404);
  }
  const { data: source, error } = await supabase.rpc('stremio_art_source', { p_item: item, p_effect: effect });
  if (error) throw error;
  if (!source?.file_path) return json({ error: 'not_found' }, 404);
  if (source.path) {
    return new Response(null, { status: 302, headers: { ...corsHeaders, Location: ART_PUBLIC + source.path, 'Cache-Control': 'max-age=86400' } });
  }

  const original = await fetch(`https://image.tmdb.org/t/p/w342${source.file_path}`);
  if (!original.ok) return json({ error: 'art_unavailable' }, 502);
  const image = await Image.decode(new Uint8Array(await original.arrayBuffer()));
  bakeEffect(image.bitmap, image.width, image.height, effect);
  const jpeg = await image.encodeJPEG(88);

  // v1 no nome: uma receita nova vira outro arquivo (o antigo pode ficar guardado nos aparelhos)
  const path = `${item}-${effect}-v1.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(ART_BUCKET)
    .upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  if (uploadError) console.error('stremio art upload', uploadError.message);
  else {
    const { error: rowError } = await supabase.from('stremio_art').upsert({ item_id: item, effect, path }, { onConflict: 'item_id,effect' });
    if (rowError) console.error('stremio art row', rowError.message);
  }
  return new Response(jpeg, {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=604800' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405);

  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const at = parts.indexOf('stremio');
  const rest = at >= 0 ? parts.slice(at + 1) : parts;

  // a raiz e o botão "Configurar" do Stremio levam à página do site
  if (rest.length === 0 || rest[rest.length - 1] === 'configure') return redirect(CONFIGURE_URL);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ---- o pôster equipado com o efeito assado
  if (rest[0] === 'art') {
    if (rest.length !== 3) return json({ error: 'not_found' }, 404);
    try {
      return await serveArt(supabase, rest[1], rest[2]);
    } catch (error) {
      console.error('stremio art error', error);
      return json({ error: 'art_unavailable' }, 502);
    }
  }

  const token = rest[0];
  if (!TOKEN_RE.test(token)) return json({ error: 'not_found' }, 404);

  try {
    // ---- manifesto
    if (rest.length === 2 && rest[1] === 'manifest.json') {
      const { data, error } = await supabase.rpc('stremio_manifest_data', { p_token: token });
      if (error) throw error;
      if (!data) return json({ error: 'not_found' }, 404);
      return json(buildManifest(data as ManifestData), 200, 60);
    }

    // ---- uma fileira
    if (rest[1] === 'catalog' && (rest.length === 4 || rest.length === 5)) {
      const type = rest[2];
      if (type !== 'movie' && type !== 'series') return json({ metas: [] }, 200, 60);
      const last = rest[rest.length - 1];
      if (!last.endsWith('.json')) return json({ error: 'not_found' }, 404);
      const id = rest.length === 4 ? last.slice(0, -5) : rest[3];
      const extras = parseExtras(rest.length === 5 ? last.slice(0, -5) : undefined);

      const { data, error } = await supabase.rpc('stremio_catalog', {
        p_token: token,
        p_type: type,
        p_catalog: id,
        p_genre: extras.genre,
        p_skip: extras.skip,
      });
      if (error) throw error;

      const fill = Array.isArray(data?.fill) ? data.fill : [];
      if (fill.length > 0 && TMDB_API_KEY) {
        // @ts-ignore EdgeRuntime existe no runtime do Supabase
        EdgeRuntime.waitUntil(fillImdb(supabase, fill));
      }
      return json({ metas: Array.isArray(data?.metas) ? data.metas : [] }, 200, data?.revoked ? 300 : 120);
    }

    return json({ error: 'not_found' }, 404);
  } catch (error) {
    console.error('stremio error', error);
    // o Stremio mostra a fileira vazia em vez de um erro; tenta de novo logo
    return json({ metas: [] }, 200, 10);
  }
});
