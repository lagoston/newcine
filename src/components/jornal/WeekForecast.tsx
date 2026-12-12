import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, CloudFog, CloudLightning, CloudRain, Loader2, MapPin, Snowflake, Sun, Thermometer, ThermometerSnowflake, Wind, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { overlays } from '../../overlays';
import { PIXEL, ORACLE_BY_ID } from '../../lib/oracleTheme';
import { fetchWeek, searchCity, setCity, type WxClimate, type WxMoment, type WxPick, type WxPlace, type WxWeek } from '../../lib/jornalForecast';

// A Previsão da Semana, dentro da folha do jornal (12/12/2026).
//
// Pedido do Bruno (12/12/2026, 11h44): "No jornal foi criado um modal de
// previsão com um design precário, e recomendando um filme para cada dia da
// semana, e está como um modal isolado do jornal, completamente bagunçado.
// Esse modal deve ser acoplado na estrutura do jornal; na próxima edição (e em
// todas as futuras edições que um usuário abrir e ainda não tiver selecionado
// cidade) o modal vai abrir indicando que para receber as recomendações
// semanais do jornal é preciso selecionar a cidade, depois de selecionada, no
// próximo jornal virão 3 recomendações para a semana com base no clima, nao uma
// todo dia, voce vai interpretar a semana, e acoplar de maneira smooth e bonita
// no jornal".
//
// Daí:
//   • a previsão é mais uma seção da folha, no mesmo papel, depois da matéria
//     e das seções da edição (a notícia do Sapo Cururu entre elas), só na
//     edição mais recente (é a previsão desta semana);
//   • a semana é lida numa manchete ("Semana de chuva", "O fim de semana é de
//     sol") e vira 3 recomendações, uma para cada momento dela. Quem divide a
//     semana e sorteia os títulos é o banco (get_jornal_week);
//   • sem cidade, a seção é um cupom que convida a escolher, e a partir da
//     edição #03 um aviso no mesmo papel abre sozinho, uma vez por edição,
//     enquanto a pessoa não escolher.
// Nada aqui tem som. Créditos: cidades do OpenStreetMap (Nominatim), tempo da
// MET Norway (CC BY 4.0), adaptado (cada dia vira um dos nove climas).

type Lang = 'pt' | 'en';
type Ok = Extract<WxWeek, { status: 'ok' }>;

const INK = '#1B1433';
const MUTED = '#5E5577';
const TMDB = 'https://image.tmdb.org/t/p/w185';
// as cores dos oráculos escurecidas para ler no papel (as mesmas da matéria)
const ORACLE_INK: Record<string, string> = { bogart: '#3F7A2A', fincher: '#B04E1C', cypher: '#86700F' };

// os climas no papel: tinta escura, um tom por clima
const CLIMATE: Record<WxClimate, { icon: LucideIcon; ink: string }> = {
  sol: { icon: Sun, ink: '#B26A00' },
  calor: { icon: Thermometer, ink: '#B0431C' },
  nublado: { icon: Cloud, ink: '#5E5577' },
  chuva: { icon: CloudRain, ink: '#1F5E96' },
  tempestade: { icon: CloudLightning, ink: '#5B2E9E' },
  neblina: { icon: CloudFog, ink: '#5A6672' },
  neve: { icon: Snowflake, ink: '#2D6F8E' },
  frio: { icon: ThermometerSnowflake, ink: '#226A8C' },
  vento: { icon: Wind, ink: '#2C7A62' },
};

// A partir desta edição o aviso de escolher a cidade abre sozinho ("na próxima
// edição", disse o Bruno; em 12/12/2026 a mais recente era a #02).
const ASK_FROM_EDITION = 3;
const askedKey = (n: number) => `cineoracle:jornal-cidade:${n}`;

const COPY = {
  pt: {
    label: 'Previsão da semana',
    // o cupom de quem ainda não tem cidade
    pitch: 'Três recomendações por semana, escolhidas pelo tempo da sua cidade.',
    pitchSub: 'Diga onde você mora e elas chegam a cada edição.',
    choose: 'Escolher minha cidade',
    // o aviso
    askTitle: 'Falta a sua cidade',
    askBody: 'Para receber as recomendações semanais do jornal, escolha a sua cidade. A cada edição vêm três títulos, pelo tempo que vai fazer aí.',
    later: 'Agora não',
    close: 'Fechar',
    changeTitle: 'Trocar de cidade',
    changeBody: 'As recomendações desta semana mudam para o tempo da cidade nova.',
    cityLabel: 'Sua cidade',
    cityPlaceholder: 'Ex.: Recife',
    search: 'Buscar',
    searching: 'Procurando…',
    pick: 'Qual destas?',
    none: 'Não achei essa cidade. Tente com outro nome.',
    error: 'A busca de cidades não respondeu agora. Tente de novo em instantes.',
    limit: 'Você já buscou muitas cidades hoje. Amanhã dá para buscar de novo.',
    short: 'Escreva pelo menos duas letras.',
    // a seção
    loading: 'Olhando o céu…',
    waiting: 'O tempo da semana está chegando…',
    failed: 'Não consegui ler a previsão agora.',
    retry: 'Tentar de novo',
    noWeather: 'O tempo não chegou agora. Estas vieram da época do ano.',
    change: 'Trocar cidade',
    credit: 'Tempo: MET Norway (CC BY 4.0), adaptado. Cidades:',
    noTitle: 'Sem título para este momento.',
    free: 'Escolha dos oráculos',
    freeHead: 'Três títulos para a semana',
    mood: (name: string) => `Clima de ${name}`,
    air: (name: string) => `E já é clima de ${name}.`,
    and: ' e ',
    someDays: 'Alguns dias',
    week: {
      sol: 'Semana de sol', calor: 'Semana de calor', nublado: 'Semana nublada', chuva: 'Semana de chuva', tempestade: 'Semana de tempestade',
      neblina: 'Semana de neblina', neve: 'Semana de neve', frio: 'Semana de frio', vento: 'Semana de vento',
    } as Record<WxClimate, string>,
    weekend: {
      sol: 'O fim de semana é de sol.', calor: 'O fim de semana é de calor.', nublado: 'O fim de semana fica nublado.', chuva: 'O fim de semana é de chuva.',
      tempestade: 'O fim de semana é de tempestade.', neblina: 'O fim de semana é de neblina.', neve: 'O fim de semana é de neve.',
      frio: 'O fim de semana é de frio.', vento: 'O fim de semana é de vento.',
    } as Record<WxClimate, string>,
    // "Domingo tem sol." / "Quarta e quinta têm tempestade."
    has: (days: string, many: boolean, thing: string) => `${days} ${many ? 'têm' : 'tem'} ${thing}.`,
    thing: {
      sol: 'sol', calor: 'calor', nublado: 'céu nublado', chuva: 'chuva', tempestade: 'tempestade', neblina: 'neblina', neve: 'neve', frio: 'frio', vento: 'vento',
    } as Record<WxClimate, string>,
    forWeek: {
      sol: 'Para a semana de sol', calor: 'Para a semana de calor', nublado: 'Para a semana nublada', chuva: 'Para a semana de chuva',
      tempestade: 'Para a semana de tempestade', neblina: 'Para a semana de neblina', neve: 'Para a semana de neve',
      frio: 'Para a semana de frio', vento: 'Para a semana de vento',
    } as Record<WxClimate, string>,
    forWeekend: {
      sol: 'Para o fim de semana de sol', calor: 'Para o fim de semana de calor', nublado: 'Para o fim de semana nublado', chuva: 'Para o fim de semana de chuva',
      tempestade: 'Para o fim de semana de tempestade', neblina: 'Para o fim de semana de neblina', neve: 'Para o fim de semana de neve',
      frio: 'Para o fim de semana de frio', vento: 'Para o fim de semana de vento',
    } as Record<WxClimate, string>,
    // "Para a chuva de quarta"
    forThing: {
      sol: 'Para o sol', calor: 'Para o calor', nublado: 'Para o céu nublado', chuva: 'Para a chuva', tempestade: 'Para a tempestade',
      neblina: 'Para a neblina', neve: 'Para a neve', frio: 'Para o frio', vento: 'Para o vento',
    } as Record<WxClimate, string>,
    of: (what: string, days: string) => `${what} de ${days}`,
  },
  en: {
    label: "The week's forecast",
    pitch: 'Three picks a week, chosen by the weather in your city.',
    pitchSub: 'Tell us where you live and they arrive with every issue.',
    choose: 'Choose my city',
    askTitle: 'Your city is missing',
    askBody: "To get the paper's weekly picks, choose your city. Every issue brings three titles, matched to the weather you'll have.",
    later: 'Not now',
    close: 'Close',
    changeTitle: 'Change city',
    changeBody: "This week's picks switch to the new city's weather.",
    cityLabel: 'Your city',
    cityPlaceholder: 'e.g. Lisbon',
    search: 'Search',
    searching: 'Searching…',
    pick: 'Which one?',
    none: "I couldn't find that city. Try another name.",
    error: "The city search didn't answer just now. Try again in a moment.",
    limit: "You've searched a lot of cities today. You can search again tomorrow.",
    short: 'Type at least two letters.',
    loading: 'Looking at the sky…',
    waiting: "The week's weather is on its way…",
    failed: "Couldn't read the forecast just now.",
    retry: 'Try again',
    noWeather: "The weather didn't come through just now. These came from the time of year.",
    change: 'Change city',
    credit: 'Weather: MET Norway (CC BY 4.0), adapted. Cities:',
    noTitle: 'No title for this one.',
    free: "The oracles' pick",
    freeHead: 'Three titles for the week',
    mood: (name: string) => `${name} mood`,
    air: (name: string) => `And ${name} is in the air.`,
    and: ' and ',
    someDays: 'Some days',
    week: {
      sol: 'A sunny week', calor: 'A hot week', nublado: 'A cloudy week', chuva: 'A rainy week', tempestade: 'A stormy week',
      neblina: 'A foggy week', neve: 'A snowy week', frio: 'A cold week', vento: 'A windy week',
    } as Record<WxClimate, string>,
    weekend: {
      sol: 'The weekend is sunny.', calor: 'The weekend is hot.', nublado: 'The weekend turns cloudy.', chuva: 'The weekend is rainy.',
      tempestade: 'The weekend is stormy.', neblina: 'The weekend is foggy.', neve: 'The weekend is snowy.',
      frio: 'The weekend is cold.', vento: 'The weekend is windy.',
    } as Record<WxClimate, string>,
    has: (days: string, many: boolean, thing: string) => `${days} ${many ? 'bring' : 'brings'} ${thing}.`,
    thing: {
      sol: 'sun', calor: 'heat', nublado: 'cloudy skies', chuva: 'rain', tempestade: 'storms', neblina: 'fog', neve: 'snow', frio: 'cold', vento: 'wind',
    } as Record<WxClimate, string>,
    forWeek: {
      sol: 'For a sunny week', calor: 'For a hot week', nublado: 'For a cloudy week', chuva: 'For a rainy week', tempestade: 'For a stormy week',
      neblina: 'For a foggy week', neve: 'For a snowy week', frio: 'For a cold week', vento: 'For a windy week',
    } as Record<WxClimate, string>,
    forWeekend: {
      sol: 'For a sunny weekend', calor: 'For a hot weekend', nublado: 'For a cloudy weekend', chuva: 'For a rainy weekend',
      tempestade: 'For a stormy weekend', neblina: 'For a foggy weekend', neve: 'For a snowy weekend', frio: 'For a cold weekend', vento: 'For a windy weekend',
    } as Record<WxClimate, string>,
    forThing: {
      sol: 'For the sun', calor: 'For the heat', nublado: 'For the cloudy skies', chuva: 'For the rain', tempestade: 'For the storm',
      neblina: 'For the fog', neve: 'For the snow', frio: 'For the cold', vento: 'For the wind',
    } as Record<WxClimate, string>,
    of: (what: string, days: string) => `${what} on ${days}`,
  },
};

// datas 'AAAA-MM-DD' já são da cidade: lidas ao meio-dia UTC, sem fuso
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const loc = (lang: Lang) => (lang === 'pt' ? 'pt-BR' : 'en-US');

// "quarta" (sem o "-feira"), "Wednesday"
function weekday(iso: string, lang: Lang, form: 'long' | 'narrow' = 'long'): string {
  const name = new Intl.DateTimeFormat(loc(lang), { timeZone: 'UTC', weekday: form }).format(at(iso));
  return form === 'long' ? name.replace('-feira', '') : name;
}

// "quarta", "quarta e quinta" ou, com três ou mais, "alguns dias"
function dayList(days: string[] | undefined, lang: Lang, capital: boolean): { text: string; many: boolean } {
  const c = COPY[lang];
  const list = days ?? [];
  if (list.length === 0 || list.length > 2) return { text: capital ? c.someDays : c.someDays.toLowerCase(), many: true };
  const text = list.map((d) => weekday(d, lang)).join(c.and);
  return { text: capital ? text.charAt(0).toUpperCase() + text.slice(1) : text, many: list.length > 1 };
}

// "9 a 15 de dezembro" / "Dec 9 – 15"
function weekRange(start: string, lang: Lang): string {
  const a = at(start);
  const b = new Date(a.getTime() + 6 * 86400000);
  const day = (d: Date) => d.getUTCDate();
  const month = (d: Date) => new Intl.DateTimeFormat(loc(lang), { timeZone: 'UTC', month: lang === 'pt' ? 'long' : 'short' }).format(d);
  if (lang === 'pt') return a.getUTCMonth() === b.getUTCMonth() ? `${day(a)} a ${day(b)} de ${month(b)}` : `${day(a)} de ${month(a)} a ${day(b)} de ${month(b)}`;
  return a.getUTCMonth() === b.getUTCMonth() ? `${month(a)} ${day(a)} – ${day(b)}` : `${month(a)} ${day(a)} – ${month(b)} ${day(b)}`;
}

// A semana em palavras: a manchete é o primeiro momento, e a linha de baixo
// conta os outros.
function readWeek(items: WxMoment[], lang: Lang): { head: string; deck: string } {
  const c = COPY[lang];
  const tagName = (m: WxMoment) => (m.tag ? (lang === 'pt' ? m.tag.pt : m.tag.en) : '');
  const sentence = (m: WxMoment): string => {
    if (m.kind === 'weekend' && m.climate) return c.weekend[m.climate];
    if (m.kind === 'days' && m.climate) {
      const d = dayList(m.days, lang, true);
      return c.has(d.text, d.many, c.thing[m.climate]);
    }
    if (m.kind === 'tag' && m.tag) return c.air(tagName(m));
    return '';
  };
  const first = items[0];
  const head = first?.kind === 'week' && first.climate ? c.week[first.climate] : c.freeHead;
  const rest = first?.kind === 'week' ? items.slice(1) : items;
  return { head, deck: rest.map(sentence).filter(Boolean).join(' ') };
}

// por que este título: "Para a semana de chuva", "Para o sol de domingo", "Clima de Natal"
function reason(m: WxMoment, lang: Lang): string {
  const c = COPY[lang];
  if (m.kind === 'week' && m.climate) return c.forWeek[m.climate];
  if (m.kind === 'weekend' && m.climate) return c.forWeekend[m.climate];
  if (m.kind === 'days' && m.climate) {
    const d = dayList(m.days, lang, false);
    return (m.days ?? []).length > 2 || (m.days ?? []).length === 0 ? c.forThing[m.climate] : c.of(c.forThing[m.climate], d.text);
  }
  if (m.kind === 'tag' && m.tag) return c.mood(lang === 'pt' ? m.tag.pt : m.tag.en);
  return c.free;
}

const titleOf = (p: WxPick, lang: Lang) => (lang === 'pt' ? p.tp || p.te : p.te || p.tp) || '—';
const posterOf = (p: WxPick, lang: Lang) => {
  const path = lang === 'pt' ? p.ppt || p.pp : p.pp || p.ppt;
  return path ? `${TMDB}${path}` : null;
};

function ClimateIcon({ climate, size = 18 }: { climate: WxClimate | null | undefined; size?: number }) {
  if (!climate) return <span className="jn-wx-dot" style={{ width: size, height: size }} aria-hidden />;
  const { icon: Icon, ink } = CLIMATE[climate];
  return <Icon width={size} height={size} style={{ color: ink }} strokeWidth={2.25} aria-hidden />;
}

// ── a busca da cidade (no aviso e no "Trocar cidade") ────────────────────
function CityForm({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const c = COPY[lang];
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [found, setFound] = useState<{ q: string; results: WxPlace[] } | null>(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    setFound(null);
    try {
      const res = await searchCity(q, lang);
      if (res.status === 'ok') {
        if (res.results.length === 0) setMsg(c.none);
        else setFound({ q: res.q, results: res.results });
      } else {
        setMsg(res.status === 'limit' ? c.limit : res.status === 'short' ? c.short : c.error);
      }
    } catch {
      setMsg(c.error);
    } finally {
      setBusy(false);
    }
  };

  const choose = async (i: number) => {
    if (!found || busy) return;
    setBusy(true);
    try {
      if (await setCity(found.q, lang, i)) onDone();
      else setMsg(c.error);
    } catch {
      setMsg(c.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-jornal-wx-city>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label className="flex-1 min-w-[160px]">
          <span className="block text-xs mb-1" style={{ color: MUTED }}>
            {c.cityLabel}
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={80}
            placeholder={c.cityPlaceholder}
            className="jn-wx-input"
            autoComplete="off"
            enterKeyHint="search"
            data-jornal-wx-input
          />
        </label>
        <button type="submit" className="jn-wx-btn" disabled={busy || q.trim().length < 2}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <MapPin className="w-4 h-4" aria-hidden />}
          {busy ? c.searching : c.search}
        </button>
      </form>
      {msg && (
        <p className="mt-2 text-sm" style={{ color: MUTED }} role="status">
          {msg}
        </p>
      )}
      {found && (
        <div className="mt-3">
          <p className="text-sm" style={{ color: MUTED }}>
            {c.pick}
          </p>
          <ul className="mt-2 grid gap-2" data-jornal-wx-results>
            {found.results.map((r, i) => (
              <li key={`${r.lat},${r.lon},${i}`}>
                <button type="button" className="jn-wx-place" onClick={() => void choose(i)} disabled={busy}>
                  <MapPin className="w-4 h-4 shrink-0" aria-hidden />
                  <span>
                    {r.name}
                    <span style={{ color: MUTED }}>{[r.region && r.region !== r.name ? r.region : null, r.country].filter(Boolean).map((s) => ` · ${s}`).join('')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// O aviso, no mesmo papel do jornal: abre sozinho em quem não tem cidade e
// pelo botão do cupom; "change" é o mesmo papel para trocar de cidade.
function CityDialog({ lang, mode, onClose, onDone }: { lang: Lang; mode: 'ask' | 'change'; onClose: () => void; onDone: () => void }) {
  const c = COPY[lang];
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLInputElement>('input')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [onClose]);

  // fora da folha (no body): o papel tem os cantos recortados (clip-path), e um
  // aviso preso dentro dele seria cortado junto
  return createPortal(
    <div
      className="jn-wx-veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-jornal-wx-dialog={mode}
    >
      <div ref={box} className="jn-wx-note" role="dialog" aria-modal="true" aria-labelledby="jn-wx-note-title">
        <button type="button" className="jn-wx-x" onClick={onClose} aria-label={c.close}>
          <X className="w-5 h-5" aria-hidden />
        </button>
        <p className="jn-wx-chip">
          <Sun width={14} height={14} strokeWidth={2.5} aria-hidden />
          {c.label}
        </p>
        <h2 id="jn-wx-note-title" className="mt-3 text-[26px] leading-tight" style={{ ...PIXEL, color: INK }}>
          {mode === 'ask' ? c.askTitle : c.changeTitle}
        </h2>
        <p className="mt-2 mb-4 jn-wx-body">{mode === 'ask' ? c.askBody : c.changeBody}</p>
        <CityForm lang={lang} onDone={onDone} />
        {mode === 'ask' && (
          <button type="button" className="jn-wx-link mt-4" onClick={onClose}>
            {c.later}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Pick({ m, lang }: { m: WxMoment; lang: Lang }) {
  const c = COPY[lang];
  const why = reason(m, lang);
  const p = m.pick;
  if (!p) {
    return (
      <li className="jn-wx-rec">
        <span className="jn-wx-why">
          <ClimateIcon climate={m.climate} size={15} />
          {why}
        </span>
        <span className="text-sm" style={{ color: MUTED }}>
          {c.noTitle}
        </span>
      </li>
    );
  }
  const src = posterOf(p, lang);
  const t = titleOf(p, lang);
  const oracle = p.oracle ? ORACLE_BY_ID[p.oracle] : null;
  return (
    <li className="jn-wx-rec">
      <button type="button" className="jn-wx-open" onClick={() => overlays.open('title', { id: p.id, mediaType: p.mt })} aria-label={`${why}: ${t}`} data-jornal-wx-title={`${p.mt}:${p.id}`}>
        <span className="jn-wx-poster">{src ? <img src={src} alt="" loading="lazy" /> : null}</span>
        <span className="min-w-0">
          <span className="jn-wx-why">
            <ClimateIcon climate={m.climate} size={15} />
            {why}
          </span>
          <span className="jn-wx-title" style={PIXEL}>
            {t}
          </span>
          <span className="jn-wx-meta">
            {p.y ? <span className="tabular-nums">{p.y}</span> : null}
            {oracle ? <span style={{ color: ORACLE_INK[p.oracle as string] ?? INK }}>{oracle.name}</span> : null}
          </span>
        </span>
      </button>
    </li>
  );
}

export default function WeekForecast({ lang, edition }: { lang: Lang; edition: number }) {
  const c = COPY[lang];
  const [data, setData] = useState<WxWeek | null | 'failed'>(null);
  const [dialog, setDialog] = useState<'ask' | 'change' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const polls = useRef(0);

  const load = useCallback(async () => {
    try {
      setData(await fetchWeek());
    } catch {
      setData((d) => (d && d !== 'failed' ? d : 'failed'));
    }
  }, []);

  useEffect(() => {
    polls.current = 0;
    void load();
  }, [load, attempt]);

  // o tempo chega um instante depois do primeiro pedido
  useEffect(() => {
    if (!data || data === 'failed' || data.status !== 'ok' || data.weather !== 'pending' || polls.current >= 6) return;
    const t = setTimeout(() => {
      polls.current += 1;
      void load();
    }, 2500);
    return () => clearTimeout(t);
  }, [data, load]);

  // o aviso abre sozinho uma vez por edição, enquanto não houver cidade
  const needsCity = data !== null && data !== 'failed' && data.status === 'needs_city';
  useEffect(() => {
    if (!needsCity || edition < ASK_FROM_EDITION) return;
    try {
      if (window.localStorage.getItem(askedKey(edition))) return;
      window.localStorage.setItem(askedKey(edition), '1');
    } catch {
      // sem onde lembrar, o aviso abre a cada visita
    }
    setDialog('ask');
  }, [needsCity, edition]);

  if (data && data !== 'failed' && data.status === 'off') return null;

  const done = () => {
    setDialog(null);
    setData(null);
    setAttempt((n) => n + 1);
  };

  const chip = (
    <p className="jn-wx-chip">
      <Sun width={14} height={14} strokeWidth={2.5} aria-hidden />
      {c.label}
    </p>
  );
  const shell = (children: ReactNode) => (
    <section className="jn-wx" aria-label={c.label} data-jornal-forecast>
      <div className="jn-rule-double mt-10" aria-hidden />
      <div className="pt-7">{children}</div>
      {dialog && <CityDialog lang={lang} mode={dialog} onClose={() => setDialog(null)} onDone={done} />}
    </section>
  );

  if (data === null) {
    return shell(
      <>
        {chip}
        <p className="mt-4 flex items-center gap-2 text-sm" style={{ color: MUTED }}>
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
          {c.loading}
        </p>
      </>,
    );
  }
  if (data === 'failed') {
    return shell(
      <>
        {chip}
        <p className="mt-4 text-sm" style={{ color: MUTED }}>
          {c.failed}
        </p>
        <button type="button" className="jn-wx-btn mt-3" onClick={() => { setData(null); setAttempt((n) => n + 1); }}>
          {c.retry}
        </button>
      </>,
    );
  }
  if (data.status !== 'ok') {
    // o cupom: ainda sem cidade
    return shell(
      <div className="jn-wx-coupon" data-jornal-wx-coupon>
        {chip}
        <p className="mt-3 text-[24px] leading-tight" style={{ ...PIXEL, color: INK }}>
          {c.pitch}
        </p>
        <p className="mt-2 jn-wx-body">{c.pitchSub}</p>
        <button type="button" className="jn-wx-btn mt-4" onClick={() => setDialog('ask')}>
          <MapPin className="w-4 h-4" aria-hidden />
          {c.choose}
        </button>
      </div>,
    );
  }

  const ok: Ok = data;
  const items = ok.items ?? [];
  const read = readWeek(items, lang);
  const where = [ok.city.name, weekRange(ok.week_start, lang)].filter(Boolean).join(' · ');
  const waiting = ok.weather === 'pending';

  return shell(
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {chip}
        <button type="button" className="jn-wx-link" onClick={() => setDialog('change')} data-jornal-wx-change>
          {c.change}
        </button>
      </div>

      {waiting ? (
        <p className="mt-4 flex items-center gap-2 text-sm" style={{ color: MUTED }}>
          {polls.current < 6 ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : null}
          {c.waiting}
        </p>
      ) : (
        <>
          <h3 className="mt-4 text-[26px] leading-tight" style={{ ...PIXEL, color: INK }} data-jornal-wx-head>
            {read.head}
          </h3>
          {read.deck && (
            <p className="mt-1.5 jn-wx-body" data-jornal-wx-deck>
              {read.deck}
            </p>
          )}
        </>
      )}
      <p className="mt-2 text-sm" style={{ color: MUTED }} data-jornal-wx-where>
        <MapPin className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden />
        {where}
      </p>

      {/* os sete dias, de terça a segunda: a régua que sustenta a leitura */}
      {ok.days.some((d) => d.climate) && (
        <ol className="jn-wx-days" data-jornal-wx-days>
          {ok.days.map((d) => (
            <li key={d.date} className={d.date === ok.today ? 'is-today' : undefined} title={d.climate ? `${weekday(d.date, lang)}: ${c.thing[d.climate]}` : undefined}>
              <span className="jn-wx-day">{weekday(d.date, lang, 'narrow')}</span>
              <ClimateIcon climate={d.climate} />
              <span className="jn-wx-temp tabular-nums">{d.tmax != null ? `${d.tmax}°` : ''}</span>
            </li>
          ))}
        </ol>
      )}

      {!waiting && (
        <>
          {ok.weather === 'error' && (
            <p className="mt-4 text-sm" style={{ color: MUTED }}>
              {c.noWeather}
            </p>
          )}
          <ul className="jn-wx-recs" data-jornal-wx-recs>
            {items.map((m, i) => (
              <Pick key={i} m={m} lang={lang} />
            ))}
          </ul>
        </>
      )}

      <p className="mt-5 text-[11px] leading-relaxed" style={{ color: MUTED }}>
        {c.credit}{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline inline min-h-0 min-w-0">
          © OpenStreetMap
        </a>
      </p>
    </>,
  );
}
