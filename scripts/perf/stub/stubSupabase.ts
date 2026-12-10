// Supabase de mentira para o build de teste (scripts/perf/vite.smoke.config.ts):
// toda chamada responde na hora com dados vazios, sem rede. Mesmas exportações
// de src/lib/supabase.ts.
import { createClient } from '@supabase/supabase-js';

const result = { data: null, error: null, count: 0 };
function chain(): unknown {
  const target = function () {} as unknown as Record<string, unknown>;
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === 'then') return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve({ data: [], error: null, count: 0 }).then(res, rej);
      if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve(result);
      return () => chain();
    },
    apply() {
      return chain();
    },
  });
}
const session = () => (localStorage.getItem('measure_guest') === '1' ? null : { user: { id: 'u1', email: 'x@y.z' }, access_token: 't' });
// Respostas de mentira por função, para os testes que precisam de algo ligado.
// localStorage.measure_jackpot = '1' → o Poster Jackpot liberado, com 3 fichas
// (para testar a gaveta, que só existe para quem tem a roleta).
// localStorage.measure_stremio = '1' → o add-on do Stremio já criado (para
// testar a página /stremio com os botões de instalar e a prévia).
const rpcData = (name: string): unknown => {
  if (name === 'stremio_link_get' && localStorage.getItem('measure_stremio') === '1') {
    return {
      token: 'smokeTOKENsmokeTOKENsmokeTOKEN00',
      modules: ['watchlist', 'bogart', 'fincher', 'cypher', 'ten', 'whispers', 'library', 'lists'],
      types: ['movie', 'series'],
      lang: 'pt',
      createdAt: '2026-12-10T13:00:00Z',
      updatedAt: '2026-12-10T13:00:00Z',
      lastSeenAt: new Date(Date.now() - 3 * 60000).toISOString(),
      hits: 12,
      lists: [{ id: '0fd22176-3c23-4324-a8ec-80d01e1838cb', name: 'Chapa Hall' }],
    };
  }
  if (name === 'get_jackpot_state' && localStorage.getItem('measure_jackpot') === '1') {
    return { enabled: true, tickets: 3, premium: true, lucky_progress: 0, lucky_spins: 0, missions: [], catalog: { common: 10, rare: 5, epic: 3, legendary: 1, total: 19 }, owned: 0, remaining: 19, remaining_special: 4 };
  }
  return null;
};
export const supabase = {
  from: () => chain(),
  rpc: (name: string) => Promise.resolve({ ...result, data: rpcData(name) }),
  functions: { invoke: () => Promise.resolve(result) },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }), upload: () => Promise.resolve(result), list: () => Promise.resolve({ data: [], error: null }) }) },
  auth: {
    getSession: () => Promise.resolve({ data: { session: session() }, error: null }),
    getUser: () => Promise.resolve({ data: { user: session()?.user ?? null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    refreshSession: () => Promise.resolve({ data: { session: session() }, error: null }),
  },
  channel: () => {
    const c: Record<string, unknown> = {};
    c.on = () => c;
    c.subscribe = () => c;
    c.unsubscribe = () => Promise.resolve();
    c.send = () => Promise.resolve();
    c.track = () => Promise.resolve();
    c.presenceState = () => ({});
    return c;
  },
  removeChannel: () => Promise.resolve(),
  removeAllChannels: () => Promise.resolve(),
} as never;
export const supabaseUrl = 'http://localhost';
export const supabaseAnonKey = 'x';
export async function getProfile() {
  return null;
}
export async function createProfile() {
  return null;
}
// Mantém o supabase-js no pacote (o peso real da abertura), sem usar a rede.
export const __realClientForBundleWeight = createClient('http://127.0.0.1:9', 'x', { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
