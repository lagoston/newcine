import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, Loader2, MapPin, Snowflake, SlidersHorizontal, Sun, Thermometer, ThermometerSnowflake, Wind } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { overlays } from '../../overlays';
import { MIST, PAPER, PIXEL, VELVET, ORACLE_BY_ID } from '../../lib/oracleTheme';
import {
  fetchForecast,
  searchCity,
  setCity,
  setPrefs,
  type WxClimate,
  type WxForecast,
  type WxMedia,
  type WxNamed,
  type WxOracle,
  type WxPick,
  type WxPlace,
  type WxPrefs,
} from '../../lib/jornalForecast';

// Previsão da Semana (11/12/2026), no jornal, acima das edições anteriores.
//
// Pedido do Bruno (11/12/2026): "um módulo próprio para o jornal, desconectado
// da pesca, onde o usuário digita a cidade dele, e temos a previsão dos filmes
// para a semana, que aleatoriamente escolhidos entre qualquer título da
// prateleira de acordo com sua prévia seleção, adicionamos um 'bônus de clima'
// para assistir", com estação, época do ano e festividades da região da
// cidade. O bônus é um título extra (resposta do Bruno ao desenho).
//
// Sete dias, de terça a segunda, cada um com o tempo e um título; embaixo, o
// título extra do clima da semana. Nada aqui tem som. Créditos: a busca de
// cidades é do OpenStreetMap (Nominatim) e o tempo é da MET Norway (CC BY 4.0),
// adaptado (cada dia vira um dos nove climas).

type Lang = 'pt' | 'en';

const COPY = {
  pt: {
    title: 'Previsão da Semana',
    intro: 'Diga a sua cidade e os oráculos tiram um título por dia da semana, de terça a segunda, mais um título extra pelo clima.',
    cityLabel: 'Sua cidade',
    cityPlaceholder: 'Ex.: Recife',
    search: 'Buscar',
    searching: 'Procurando…',
    pick: 'Qual destas?',
    none: 'Não achei essa cidade. Tente com outro nome.',
    error: 'A busca de cidades não respondeu agora. Tente de novo em instantes.',
    limit: 'Você já buscou muitas cidades hoje. Amanhã dá para buscar de novo.',
    short: 'Escreva pelo menos duas letras.',
    changeCity: 'Trocar cidade',
    adjust: 'Ajustar seleção',
    cancel: 'Cancelar',
    save: 'Salvar e sortear',
    saving: 'Sorteando…',
    loading: 'Olhando o céu…',
    failed: 'Não consegui abrir a previsão.',
    retry: 'Tentar de novo',
    weatherWait: 'O tempo da semana está chegando…',
    weatherOff: 'O tempo não chegou agora. O título extra veio da estação e das festas.',
    extra: 'Título extra',
    extraBadge: 'bônus de clima',
    extraWait: 'O título extra chega junto com o tempo.',
    noTitle: 'Sem título neste dia',
    valid: 'Valendo nesta semana',
    shelves: 'Prateleiras (humores)',
    oracles: 'Oráculos',
    media: 'Tipo',
    movie: 'Filmes',
    tv: 'Séries',
    season: 'Puxar pela estação do ano',
    epoch: 'Puxar pela época (fim de ano, férias)',
    fests: 'Festas destas semanas',
    noFests: 'Nenhuma festa da sua região nas próximas semanas.',
    redraw: 'Mudar a seleção refaz o sorteio desta semana. Trocar de cidade refaz só o título extra.',
    needOne: 'Deixe pelo menos uma opção marcada em cada grupo.',
    saveFailed: 'Não consegui salvar. Tente de novo.',
    from: (d: string) => `a partir de ${d}`,
    week: (climate: string, city: string) => `${climate} em ${city}`,
    credit: 'Tempo: MET Norway (CC BY 4.0), adaptado. Cidades:',
    climates: {
      sol: 'Sol', calor: 'Calor', nublado: 'Nublado', chuva: 'Chuva', tempestade: 'Tempestade',
      neblina: 'Neblina', neve: 'Neve', frio: 'Frio', vento: 'Vento',
    } as Record<WxClimate, string>,
    weekPhrase: {
      sol: 'Semana de sol', calor: 'Semana de calor', nublado: 'Semana nublada', chuva: 'Semana de chuva',
      tempestade: 'Semana de tempestade', neblina: 'Semana de neblina', neve: 'Semana de neve',
      frio: 'Semana de frio', vento: 'Semana de vento',
    } as Record<WxClimate, string>,
  },
  en: {
    title: "The Week's Forecast",
    intro: 'Tell us your city and the oracles draw one title for each day of the week, Tuesday to Monday, plus an extra title for the weather.',
    cityLabel: 'Your city',
    cityPlaceholder: 'e.g. Lisbon',
    search: 'Search',
    searching: 'Searching…',
    pick: 'Which one?',
    none: "I couldn't find that city. Try another name.",
    error: "The city search didn't answer just now. Try again in a moment.",
    limit: "You've searched a lot of cities today. You can search again tomorrow.",
    short: 'Type at least two letters.',
    changeCity: 'Change city',
    adjust: 'Adjust selection',
    cancel: 'Cancel',
    save: 'Save and draw',
    saving: 'Drawing…',
    loading: 'Looking at the sky…',
    failed: "Couldn't open the forecast.",
    retry: 'Try again',
    weatherWait: "The week's weather is on its way…",
    weatherOff: "The weather didn't come through just now. The extra title came from the season and the holidays.",
    extra: 'Extra title',
    extraBadge: 'weather bonus',
    extraWait: 'The extra title arrives with the weather.',
    noTitle: 'No title this day',
    valid: 'This week',
    shelves: 'Shelves (moods)',
    oracles: 'Oracles',
    media: 'Type',
    movie: 'Movies',
    tv: 'Series',
    season: 'Lean on the season',
    epoch: "Lean on the time of year (year's end, holidays)",
    fests: 'Holidays in these weeks',
    noFests: 'No holidays in your region in the coming weeks.',
    redraw: "Changing the selection redraws this week. Changing the city only redraws the extra title.",
    needOne: 'Keep at least one option checked in each group.',
    saveFailed: "Couldn't save. Try again.",
    from: (d: string) => `from ${d}`,
    week: (climate: string, city: string) => `${climate} in ${city}`,
    credit: 'Weather: MET Norway (CC BY 4.0), adapted. Cities:',
    climates: {
      sol: 'Sun', calor: 'Heat', nublado: 'Cloudy', chuva: 'Rain', tempestade: 'Storm',
      neblina: 'Fog', neve: 'Snow', frio: 'Cold', vento: 'Wind',
    } as Record<WxClimate, string>,
    weekPhrase: {
      sol: 'A sunny week', calor: 'A hot week', nublado: 'A cloudy week', chuva: 'A rainy week',
      tempestade: 'A stormy week', neblina: 'A foggy week', neve: 'A snowy week',
      frio: 'A cold week', vento: 'A windy week',
    } as Record<WxClimate, string>,
  },
};

const ICONS: Record<WxClimate, { icon: LucideIcon; color: string }> = {
  sol: { icon: Sun, color: '#F5C94A' },
  calor: { icon: Thermometer, color: '#F08A4B' },
  nublado: { icon: Cloud, color: '#BDB4D6' },
  chuva: { icon: CloudRain, color: '#7FB2F0' },
  tempestade: { icon: CloudLightning, color: '#C9A2FF' },
  neblina: { icon: CloudFog, color: '#A9B3C1' },
  neve: { icon: Snowflake, color: '#DDEBFF' },
  frio: { icon: ThermometerSnowflake, color: '#9CD3F0' },
  vento: { icon: Wind, color: '#9ED9C4' },
};

const ALL_ORACLES: WxOracle[] = ['bogart', 'fincher', 'cypher'];
const ALL_MEDIA: WxMedia[] = ['movie', 'tv'];
const IMG = 'https://image.tmdb.org/t/p/w154';

// datas 'AAAA-MM-DD' já são da cidade: lidas ao meio-dia UTC, sem fuso
function dayParts(iso: string, lang: Lang): { weekday: string; date: string } {
  const d = new Date(`${iso}T12:00:00Z`);
  const loc = lang === 'pt' ? 'pt-BR' : 'en-US';
  return {
    weekday: new Intl.DateTimeFormat(loc, { timeZone: 'UTC', weekday: 'short' }).format(d).replace('.', ''),
    date: new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: '2-digit', month: '2-digit' }).format(d),
  };
}

function titleOf(p: WxPick, lang: Lang): string {
  return (lang === 'pt' ? p.tp || p.te : p.te || p.tp) || '—';
}

function posterOf(p: WxPick, lang: Lang): string | null {
  const path = lang === 'pt' ? p.ppt || p.pp : p.pp || p.ppt;
  return path ? `${IMG}${path}` : null;
}

const nameOf = (n: WxNamed | undefined, lang: Lang) => (n ? (lang === 'pt' ? n.pt : n.en) : '');

const btn =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold border border-white/15 hover:border-white/35 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300';

function ClimateIcon({ climate, size = 22 }: { climate: WxClimate | null; size?: number }) {
  if (!climate) return <span className="inline-block" style={{ width: size, height: size, color: MIST }} aria-hidden>·</span>;
  const { icon: Icon, color } = ICONS[climate];
  return <Icon width={size} height={size} style={{ color }} aria-hidden />;
}

function Poster({ pick, lang, wide = false }: { pick: WxPick; lang: Lang; wide?: boolean }) {
  const src = posterOf(pick, lang);
  const t = titleOf(pick, lang);
  return (
    <button
      type="button"
      onClick={() => overlays.open('title', { id: pick.id, mediaType: pick.mt })}
      className={`group text-left w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300 rounded-lg ${wide ? 'flex gap-3 items-start' : ''}`}
      aria-label={t}
      data-jornal-wx-title={`${pick.mt}:${pick.id}`}
    >
      <span className={`block overflow-hidden rounded-lg bg-black/30 ${wide ? 'w-20 shrink-0' : 'w-full'}`} style={{ aspectRatio: '2 / 3' }}>
        {src ? <img src={src} alt="" loading="lazy" className="w-full h-full object-cover group-hover:opacity-90" /> : null}
      </span>
      <span className={`block ${wide ? '' : 'mt-1.5'} text-xs leading-snug line-clamp-2`} style={{ color: PAPER }}>
        {t}
        {pick.y ? <span style={{ color: MIST }}> ({pick.y})</span> : null}
      </span>
    </button>
  );
}

function CityForm({ lang, onDone, onCancel }: { lang: Lang; onDone: () => void; onCancel?: () => void }) {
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
        <label className="flex-1 min-w-[180px]">
          <span className="block text-xs mb-1" style={{ color: MIST }}>
            {c.cityLabel}
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={80}
            placeholder={c.cityPlaceholder}
            className="w-full min-h-[44px] rounded-xl px-3 bg-black/30 border border-white/15 focus:border-fuchsia-300 outline-none"
            style={{ color: PAPER }}
            autoComplete="off"
            data-jornal-wx-input
          />
        </label>
        <button type="submit" className={btn} style={{ color: PAPER }} disabled={busy || q.trim().length < 2}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <MapPin className="w-4 h-4" aria-hidden />}
          {busy ? c.searching : c.search}
        </button>
        {onCancel && (
          <button type="button" className={btn} style={{ color: MIST }} onClick={onCancel}>
            {c.cancel}
          </button>
        )}
      </form>
      {msg && (
        <p className="mt-2 text-sm" style={{ color: MIST }} role="status">
          {msg}
        </p>
      )}
      {found && (
        <div className="mt-3">
          <p className="text-sm" style={{ color: MIST }}>
            {c.pick}
          </p>
          <ul className="mt-2 grid gap-2" data-jornal-wx-results>
            {found.results.map((r, i) => (
              <li key={`${r.lat},${r.lon},${i}`}>
                <button type="button" className={`${btn} w-full justify-start text-left`} style={{ color: PAPER }} onClick={() => void choose(i)} disabled={busy}>
                  <MapPin className="w-4 h-4 shrink-0" aria-hidden />
                  <span>
                    {r.name}
                    <span style={{ color: MIST }}>{[r.region && r.region !== r.name ? r.region : null, r.country].filter(Boolean).map((s) => ` · ${s}`).join('')}</span>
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

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl border border-white/15 cursor-pointer text-sm" style={{ color: checked ? PAPER : MIST }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-fuchsia-400 w-4 h-4" />
      {children}
    </label>
  );
}

function toggle<T>(list: T[], v: T, on: boolean): T[] {
  return on ? (list.includes(v) ? list : [...list, v]) : list.filter((x) => x !== v);
}

function PrefsForm({
  lang,
  data,
  onDone,
  onCancel,
}: {
  lang: Lang;
  data: Extract<WxForecast, { status: 'ok' }>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const c = COPY[lang];
  const [p, setP] = useState<WxPrefs>(data.prefs);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const empty = p.moods.length === 0 || p.oracles.length === 0 || p.media.length === 0;

  const save = async () => {
    if (empty || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      if (await setPrefs(p)) onDone();
      else setMsg(c.needOne);
    } catch {
      setMsg(c.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const groupTitle = 'text-xs uppercase tracking-wide mb-2';
  return (
    <div className="grid gap-4" data-jornal-wx-prefs>
      <div>
        <p className={groupTitle} style={{ color: MIST }}>{c.shelves}</p>
        <div className="flex flex-wrap gap-2">
          {data.moods.map((m) => (
            <Check key={m.key} checked={p.moods.includes(m.key)} onChange={(v) => setP({ ...p, moods: toggle(p.moods, m.key, v) })}>
              {nameOf(m, lang)}
            </Check>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-6">
        <div>
          <p className={groupTitle} style={{ color: MIST }}>{c.oracles}</p>
          <div className="flex flex-wrap gap-2">
            {ALL_ORACLES.map((o) => (
              <Check key={o} checked={p.oracles.includes(o)} onChange={(v) => setP({ ...p, oracles: toggle(p.oracles, o, v) })}>
                <span style={{ color: ORACLE_BY_ID[o].color }}>{ORACLE_BY_ID[o].name}</span>
              </Check>
            ))}
          </div>
        </div>
        <div>
          <p className={groupTitle} style={{ color: MIST }}>{c.media}</p>
          <div className="flex flex-wrap gap-2">
            {ALL_MEDIA.map((m) => (
              <Check key={m} checked={p.media.includes(m)} onChange={(v) => setP({ ...p, media: toggle(p.media, m, v) })}>
                {m === 'movie' ? c.movie : c.tv}
              </Check>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Check checked={p.use_season} onChange={(v) => setP({ ...p, use_season: v })}>{c.season}</Check>
        <Check checked={p.use_epoch} onChange={(v) => setP({ ...p, use_epoch: v })}>{c.epoch}</Check>
      </div>
      <div>
        <p className={groupTitle} style={{ color: MIST }}>{c.fests}</p>
        {data.fests.length === 0 ? (
          <p className="text-sm" style={{ color: MIST }}>{c.noFests}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {data.fests.map((f) => (
              <Check
                key={f.key}
                checked={!p.fest_off.includes(f.key)}
                onChange={(v) => setP({ ...p, fest_off: toggle(p.fest_off, f.key, !v) })}
              >
                {nameOf(f, lang)}
                <span className="text-xs" style={{ color: MIST }}>{c.from(dayParts(f.from, lang).date)}</span>
              </Check>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs" style={{ color: MIST }}>{empty ? c.needOne : c.redraw}</p>
      {msg && <p className="text-sm" style={{ color: MIST }} role="status">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} style={{ color: PAPER }} onClick={() => void save()} disabled={busy || empty}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : null}
          {busy ? c.saving : c.save}
        </button>
        <button type="button" className={btn} style={{ color: MIST }} onClick={onCancel} disabled={busy}>
          {c.cancel}
        </button>
      </div>
    </div>
  );
}

export default function WeatherForecast({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const [data, setData] = useState<WxForecast | null | 'failed'>(null);
  const [mode, setMode] = useState<'view' | 'city' | 'prefs'>('view');
  const [attempt, setAttempt] = useState(0);
  const polls = useRef(0);

  const load = useCallback(async () => {
    try {
      setData(await fetchForecast());
    } catch {
      setData((d) => (d && d !== 'failed' ? d : 'failed'));
    }
  }, []);

  useEffect(() => {
    polls.current = 0;
    void load();
  }, [load, attempt]);

  // o tempo e o título extra chegam um instante depois do primeiro pedido
  useEffect(() => {
    if (!data || data === 'failed' || data.status !== 'ok') return;
    if (!(data.weather === 'pending' || data.bonus_pending) || polls.current >= 6) return;
    const t = setTimeout(() => {
      polls.current += 1;
      void load();
    }, 2500);
    return () => clearTimeout(t);
  }, [data, load]);

  if (data && data !== 'failed' && data.status === 'off') return null;

  const reload = () => {
    setMode('view');
    setAttempt((n) => n + 1);
  };

  const shell = (children: ReactNode) => (
    <section className="mt-10 rounded-2xl p-4 sm:p-6" style={{ background: VELVET, color: PAPER }} aria-label={c.title} data-jornal-forecast>
      <h2 className="text-xl" style={PIXEL}>
        {c.title}
      </h2>
      {children}
      <p className="mt-5 text-[11px] leading-relaxed" style={{ color: MIST }}>
        {c.credit}{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
          © OpenStreetMap
        </a>
      </p>
    </section>
  );

  if (data === null) {
    return shell(
      <div className="mt-4 flex items-center gap-2 text-sm" style={{ color: MIST }}>
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
        {c.loading}
      </div>,
    );
  }
  if (data === 'failed') {
    return shell(
      <div className="mt-4">
        <p className="text-sm" style={{ color: MIST }}>{c.failed}</p>
        <button type="button" className={`${btn} mt-3`} style={{ color: PAPER }} onClick={() => { setData(null); setAttempt((n) => n + 1); }}>
          {c.retry}
        </button>
      </div>,
    );
  }
  if (data.status === 'needs_setup') {
    return shell(
      <div className="mt-3">
        <p className="text-sm mb-4" style={{ color: MIST }}>{c.intro}</p>
        <CityForm lang={lang} onDone={reload} />
      </div>,
    );
  }
  if (data.status !== 'ok') return null;

  const city = data.city.name ?? '';
  const climateMoods = (data.climate_moods ?? [])
    .map((k) => nameOf(data.moods.find((m) => m.key === k), lang))
    .filter(Boolean);
  const bonusClimate = data.bonus_climate ?? data.climate;

  return shell(
    <>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm" style={{ color: MIST }} data-jornal-wx-where>
          <MapPin className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden />
          {[city, data.city.country].filter(Boolean).join(' · ')}
        </p>
        {mode === 'view' && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} style={{ color: PAPER }} onClick={() => setMode('city')}>
              <MapPin className="w-4 h-4" aria-hidden />
              {c.changeCity}
            </button>
            <button type="button" className={btn} style={{ color: PAPER }} onClick={() => setMode('prefs')}>
              <SlidersHorizontal className="w-4 h-4" aria-hidden />
              {c.adjust}
            </button>
          </div>
        )}
      </div>

      {mode === 'city' && (
        <div className="mt-4">
          <CityForm lang={lang} onDone={reload} onCancel={() => setMode('view')} />
        </div>
      )}
      {mode === 'prefs' && (
        <div className="mt-4">
          <PrefsForm lang={lang} data={data} onDone={reload} onCancel={() => setMode('view')} />
        </div>
      )}

      {mode === 'view' && (
        <>
          {data.tags.length > 0 && (
            <p className="mt-3 text-xs" style={{ color: MIST }} data-jornal-wx-tags>
              {c.valid}: {data.tags.map((t) => nameOf(t, lang)).join(' · ')}
            </p>
          )}

          <ol className="mt-4 grid grid-flow-col auto-cols-[minmax(104px,1fr)] gap-3 overflow-x-auto pb-2 snap-x" data-jornal-wx-days>
            {data.days.map((d) => {
              const parts = dayParts(d.date, lang);
              const today = d.date === data.today;
              return (
                <li
                  key={d.date}
                  className={`snap-start rounded-xl p-2.5 border ${today ? 'border-fuchsia-300/70' : 'border-white/10'}`}
                  style={{ background: 'rgba(0,0,0,0.18)' }}
                  data-jornal-wx-day={d.date}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-sm font-semibold capitalize">{parts.weekday}</span>
                    <span className="text-[11px]" style={{ color: MIST }}>{parts.date}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 min-h-[24px]" title={d.climate ? c.climates[d.climate] : undefined}>
                    <ClimateIcon climate={d.climate} />
                    <span className="text-[11px] leading-tight" style={{ color: MIST }}>
                      {d.climate ? c.climates[d.climate] : '—'}
                      {d.tmax != null && d.tmin != null ? (
                        <span className="block">
                          {d.tmax}° / {d.tmin}°
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="mt-2">
                    {d.pick ? <Poster pick={d.pick} lang={lang} /> : <p className="text-xs" style={{ color: MIST }}>{c.noTitle}</p>}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-4 rounded-xl p-3 sm:p-4 border border-fuchsia-300/30" style={{ background: 'rgba(0,0,0,0.22)' }} data-jornal-wx-bonus>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold" style={PIXEL}>{c.extra}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-fuchsia-300/15 border border-fuchsia-300/40" style={{ color: PAPER }}>
                {c.extraBadge}
              </span>
            </div>
            {bonusClimate && (
              <p className="mt-2 text-sm flex items-center gap-2" data-jornal-wx-week>
                <ClimateIcon climate={bonusClimate} size={18} />
                <span>
                  {c.week(c.weekPhrase[bonusClimate], city)}
                  {climateMoods.length > 0 && data.climate === bonusClimate ? (
                    <span style={{ color: MIST }}>: {climateMoods.join(', ')}</span>
                  ) : null}
                </span>
              </p>
            )}
            {!data.bonus_climate && !data.bonus_pending && data.bonus && (
              <p className="mt-2 text-xs" style={{ color: MIST }}>{c.weatherOff}</p>
            )}
            <div className="mt-3 max-w-[420px]">
              {data.bonus ? (
                <Poster pick={data.bonus} lang={lang} wide />
              ) : (
                <p className="text-sm flex items-center gap-2" style={{ color: MIST }}>
                  {data.bonus_pending && polls.current < 6 ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : null}
                  {data.bonus_pending ? (data.weather === 'pending' ? c.weatherWait : c.extraWait) : c.noTitle}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </>,
  );
}
