import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import DirectorPage from '../components/director/DirectorPage';
import DirectorMfaCard from '../components/director/DirectorMfaCard';
import { BRASS, PANEL, useDirectorLang } from '../lib/directorUi';
import { useDirector } from '../contexts/DirectorContext';
import { MOODS, MOOD_BY_KEY, type MoodKey } from '../lib/moods';
import { ORACLES, ORACLE_BY_ID, NIGHT, PAPER, MIST, VELVET, FOCUS_RING, type OracleId } from '../lib/oracleTheme';
import { tmdbImage } from '../lib/tmdbImage';
import {
  PESCA_STATUSES,
  directorErrorText,
  ensureTitleInDb,
  fetchPesca,
  fetchTitleInfo,
  pescaAdd,
  pescaSet,
  titleKey,
  type PescaList,
  type PescaRow,
  type PescaStatus,
  type TitleInfo,
} from '../lib/directorTools';

// Lista de pesca (/diretor/pesca, 08/12/2026).
//
// Pedido do Bruno: "Quanto ao modal 'Diretor', preciso que adicione uma nova
// função referente a um modal que estavamos preparando semanas atrás, um que
// 'captava' filmes do 'popular agora' e deixava eles marinando até pegarem uma
// nota confiável, e ficavam em uma pool para serem adicionados ou não as
// prateleiras dos oráculos."
//
// A lista existe desde 14/10/2026 (claude/lista-de-pesca.md): toda madrugada o
// banco pesca os lançamentos mais populares no TMDB, mede a nota e os votos uma
// vez por semana e só chama de "pronto" o título cuja nota assentou acima de
// 6,5. Até hoje só se via pelo painel do Supabase. Aqui o diretor vê cada
// status, a nota assentando (o risquinho das últimas medições), o oráculo e os
// humores que o modelo sugere, e decide: pôr numa prateleira (o mesmo caminho
// das Prateleiras dos oráculos: código do autenticador, diário e desfazer) ou
// descartar (sem apagar: dá para devolver). Nada entra sozinho.

const STEP = 60;
const MAX = 200;

const COPY = {
  pt: {
    title: 'Lista de pesca',
    lead: 'Os lançamentos mais populares ficam marinando aqui até a nota assentar. Você decide o que entra nas prateleiras dos oráculos: nada entra sozinho.',
    statuses: { pronto: 'Prontos', esquentando: 'Marinando', abaixo: 'Abaixo de 6,5', expirado: 'Expirados', adicionado: 'Adicionados', descartado: 'Descartados' } as Record<PescaStatus, string>,
    about: {
      pronto: 'A nota assentou acima de 6,5: pode entrar numa prateleira.',
      esquentando: 'A nota ainda não assentou. Cada linha diz o que falta.',
      abaixo: 'Assentou com 6,5 ou menos. Continua sendo medido e volta a Prontos se subir.',
      expirado: 'Dois anos de lançamento e a nota não esquentou.',
      adicionado: 'Já está numa prateleira. Para mudar ou tirar, use as Prateleiras dos oráculos.',
      descartado: 'Tirado da lista à mão. Dá para devolver.',
    } as Record<PescaStatus, string>,
    filter: 'Filtrar pelo nome',
    checked: (when: string) => `Última medição: ${when}`,
    showing: (n: number, total: number) => (n < total ? `${n} de ${total}` : `${total}`),
    more: 'Mostrar mais',
    empty: 'Nenhum título aqui.',
    movie: 'Filme',
    series: 'Série',
    votes: (n: number) => `${n.toLocaleString('pt-BR')} votos`,
    measures: (n: number) => `${n} medições`,
    suggestion: 'Sugestão',
    noMood: 'sem humor sugerido',
    put: 'Pôr numa prateleira',
    putIn: 'Pôr em',
    pickOracle: 'Oráculo',
    pickMood: 'Humor',
    raters: (n: number) => (n === 0 ? 'Ninguém deu nota ainda.' : n === 1 ? '1 pessoa já deu nota (a Persona dela é recalculada).' : `${n} pessoas já deram nota (a Persona delas é recalculada).`),
    reason: 'Motivo (opcional, vai para o diário)',
    confirm: 'Confirmar',
    cancel: 'Cancelar',
    discard: 'Descartar',
    discardConfirm: 'Tocar de novo descarta',
    restore: 'Devolver à lista',
    added: 'Título posto na prateleira.',
    already: 'Este título já estava numa prateleira.',
    discarded: 'Título descartado.',
    restored: 'Título de volta à lista.',
    needMfa: 'Pôr e descartar pedem o código do app autenticador.',
    notInDb: 'Não deu para trazer este título para o banco agora.',
    loadError: 'Não deu para carregar a lista.',
    retry: 'Tentar de novo',
  },
  en: {
    title: 'Fishing list',
    lead: 'The most popular releases sit here until their rating settles. You decide what goes onto the oracle shelves: nothing goes in on its own.',
    statuses: { pronto: 'Ready', esquentando: 'Settling', abaixo: 'Below 6.5', expirado: 'Expired', adicionado: 'Added', descartado: 'Discarded' } as Record<PescaStatus, string>,
    about: {
      pronto: 'The rating settled above 6.5: it can go on a shelf.',
      esquentando: 'The rating has not settled yet. Each line says what is missing.',
      abaixo: 'Settled at 6.5 or less. Still measured, and it returns to Ready if it climbs.',
      expirado: 'Two years after release and the rating never warmed up.',
      adicionado: 'Already on a shelf. To move or remove it, use Oracle shelves.',
      descartado: 'Taken off the list by hand. It can be put back.',
    } as Record<PescaStatus, string>,
    filter: 'Filter by name',
    checked: (when: string) => `Last measured: ${when}`,
    showing: (n: number, total: number) => (n < total ? `${n} of ${total}` : `${total}`),
    more: 'Show more',
    empty: 'No titles here.',
    movie: 'Movie',
    series: 'Series',
    votes: (n: number) => `${n.toLocaleString('en-US')} votes`,
    measures: (n: number) => `${n} measurements`,
    suggestion: 'Suggestion',
    noMood: 'no suggested mood',
    put: 'Put on a shelf',
    putIn: 'Put in',
    pickOracle: 'Oracle',
    pickMood: 'Mood',
    raters: (n: number) =>
      n === 0 ? 'Nobody has rated it yet.' : n === 1 ? '1 person already rated it (their Persona is recalculated).' : `${n} people already rated it (their Persona is recalculated).`,
    reason: 'Reason (optional, goes to the diary)',
    confirm: 'Confirm',
    cancel: 'Cancel',
    discard: 'Discard',
    discardConfirm: 'Tap again to discard',
    restore: 'Put back on the list',
    added: 'Title put on the shelf.',
    already: 'This title was already on a shelf.',
    discarded: 'Title discarded.',
    restored: 'Title back on the list.',
    needMfa: 'Adding and discarding ask for the authenticator code.',
    notInDb: 'Could not bring this title into the database right now.',
    loadError: 'Could not load the list.',
    retry: 'Try again',
  },
};

interface Pending {
  key: string;
  oracle: OracleId;
  mood: MoodKey | null;
  reason: string;
  info: TitleInfo | null;
  busy: boolean;
}

const fmtRating = (value: number | null, lang: 'pt' | 'en') => (value === null ? '–' : value.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

// A nota assentando: um risquinho com as últimas medições (uma por semana). A
// escala é fixa (meio ponto para cima e para baixo da nota de hoje), para uma
// nota parada sair reta e uma que mexeu sair torta.
function Settling({ row, label }: { row: PescaRow; label: string }) {
  const points = row.history.filter((h) => h.rating !== null) as { at: string; rating: number }[];
  if (points.length < 2) return null;
  const last = points[points.length - 1].rating;
  const w = 64;
  const h = 20;
  const y = (rating: number) => Math.max(1, Math.min(h - 1, h / 2 - (rating - last) * (h / 2 / 0.5)));
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${((i / (points.length - 1)) * (w - 4) + 2).toFixed(1)} ${y(p.rating).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0">
      <line x1="2" x2={w - 2} y1={h / 2} y2={h / 2} stroke="rgba(243,234,211,0.14)" strokeDasharray="2 3" />
      <path d={path} fill="none" stroke={BRASS} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={w - 2} cy={h / 2} r="2" fill={BRASS} />
    </svg>
  );
}

export default function DirectorPesca() {
  const { t } = useTranslation();
  const lang = useDirectorLang();
  const c = COPY[lang];
  const director = useDirector();
  const [status, setStatus] = useState<PescaStatus>('pronto');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [list, setList] = useState<PescaList | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const ask = useRef(0);

  const moodLabel = (key: MoodKey) => t(MOOD_BY_KEY[key]?.labelKey ?? key);

  const load = useCallback(async (which: PescaStatus, text: string, max: number) => {
    const turn = ++ask.current;
    setLoading(true);
    try {
      const next = await fetchPesca(which, text, max);
      if (turn !== ask.current) return;
      setFailed(false);
      setList(next);
    } catch (error) {
      if (turn !== ask.current) return;
      console.error('Director pesca:', error);
      setFailed(true);
    } finally {
      if (turn === ask.current) setLoading(false);
    }
  }, []);

  // muda o status ou a quantidade: pede na hora; a busca espera a pessoa parar de digitar
  const typed = useRef(query);
  useEffect(() => {
    if (!director.isDirector) return;
    const wait = typed.current !== query ? 300 : 0;
    typed.current = query;
    const timer = window.setTimeout(() => load(status, query, limit), wait);
    return () => window.clearTimeout(timer);
  }, [director.isDirector, load, status, query, limit]);

  const reload = () => load(status, query, limit);

  const fail = (error: unknown) => {
    console.error('Director pesca action:', error);
    toast.error(directorErrorText(error, lang));
    director.refresh();
  };

  const pick = (next: PescaStatus) => {
    setStatus(next);
    setLimit(STEP);
    setPending(null);
    setDiscarding(null);
  };

  // abre o painel de pôr na prateleira: traz o título para o banco (as
  // prateleiras só leem dele) e diz quantas pessoas já deram nota
  const open = async (row: PescaRow) => {
    const key = titleKey(row.media, row.id);
    setDiscarding(null);
    setPending({ key, oracle: row.oracle ?? 'cypher', mood: row.mood ?? row.moods[0]?.key ?? null, reason: '', info: null, busy: true });
    try {
      const inDb = row.inDb || (await ensureTitleInDb(row.media, row.id));
      if (!inDb) {
        toast.error(c.notInDb);
        setPending(null);
        return;
      }
      const info = await fetchTitleInfo(row.media, row.id);
      setPending((current) => (current && current.key === key ? { ...current, info, busy: false } : current));
    } catch (error) {
      fail(error);
      setPending(null);
    }
  };

  const confirm = async (row: PescaRow) => {
    if (!pending || !pending.mood) return;
    setPending({ ...pending, busy: true });
    try {
      const result = (await pescaAdd(row.media, row.id, pending.oracle, pending.mood, pending.reason)) as { changed?: boolean; already?: boolean };
      toast.success(result.already ? c.already : c.added);
      setPending(null);
      await reload();
    } catch (error) {
      fail(error);
      setPending((current) => (current ? { ...current, busy: false } : null));
    }
  };

  const discard = async (row: PescaRow) => {
    const key = titleKey(row.media, row.id);
    if (discarding !== key) {
      setDiscarding(key);
      setPending(null);
      return;
    }
    setBusyKey(key);
    try {
      await pescaSet(row.media, row.id, 'discard');
      toast.success(c.discarded);
      setDiscarding(null);
      await reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusyKey(null);
    }
  };

  const restore = async (row: PescaRow) => {
    setBusyKey(titleKey(row.media, row.id));
    try {
      await pescaSet(row.media, row.id, 'restore');
      toast.success(c.restored);
      await reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusyKey(null);
    }
  };

  const canChange = director.mfa;
  const chip = (selected: boolean): React.CSSProperties =>
    selected ? { background: PAPER, color: NIGHT, border: '1px solid transparent' } : { background: VELVET, color: MIST, border: '1px solid rgba(243,234,211,0.12)' };
  const when = list?.checkedAt ? new Date(list.checkedAt).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
  const rows = list && list.status === status ? list.rows : null;

  return (
    <DirectorPage title={c.title} lead={c.lead}>
      {!director.mfa && <DirectorMfaCard lang={lang} need={2} className="mt-6" style={PANEL} />}

      {/* ---------- Os status ---------- */}
      <section className="mt-6 rounded-2xl p-4 sm:p-5" style={PANEL} aria-label={c.title}>
        <div role="radiogroup" aria-label="Status" className="flex flex-wrap gap-2">
          {PESCA_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              onClick={() => pick(s)}
              data-pesca-status={s}
              className={`inline-flex items-center gap-2 h-11 px-4 rounded-full text-sm font-semibold ${FOCUS_RING}`}
              style={chip(status === s)}
            >
              {c.statuses[s]}
              <span className="tabular-nums font-normal opacity-70">{list?.counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed" style={{ color: MIST }}>
          {c.about[status]}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="relative flex-1 min-w-[200px]">
            <span className="sr-only">{c.filter}</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: MIST }} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(STEP);
              }}
              placeholder={c.filter}
              className={`w-full h-11 pl-9 pr-3 rounded-xl text-sm ${FOCUS_RING}`}
              style={{ background: NIGHT, color: PAPER, border: '1px solid rgba(243,234,211,0.14)' }}
            />
          </label>
          <p className="text-xs tabular-nums" style={{ color: MIST }} aria-live="polite">
            {rows ? c.showing(rows.length, list?.total ?? rows.length) : ''}
            {when ? ` · ${c.checked(when)}` : ''}
            {loading && <Loader2 className="inline-block ml-2 w-3.5 h-3.5 animate-spin align-[-2px]" aria-hidden />}
          </p>
        </div>
        {!canChange && (
          <p className="mt-3 text-xs" style={{ color: MIST }}>
            {c.needMfa}
          </p>
        )}
      </section>

      {failed && (
        <p className="mt-6 text-sm" style={{ color: '#FCA5A5' }}>
          {c.loadError}{' '}
          <button type="button" onClick={reload} className={`underline min-h-0 ${FOCUS_RING}`} style={{ color: PAPER }}>
            {c.retry}
          </button>
        </p>
      )}

      {/* ---------- A lista ---------- */}
      {rows && rows.length === 0 && !failed && (
        <p className="mt-6 text-sm" style={{ color: MIST }}>
          {c.empty}
        </p>
      )}
      <ul className="mt-4 space-y-3" data-pesca-list>
        {(rows ?? []).map((row) => {
          const key = titleKey(row.media, row.id);
          const open_ = pending?.key === key;
          const busy = busyKey === key;
          const year = row.released ? row.released.slice(0, 4) : null;
          const poster = row.poster ? tmdbImage(row.poster, 'w92') : null;
          const first = row.history.find((h) => h.rating !== null)?.rating ?? null;
          const trend = first !== null && row.rating !== null && row.history.length > 1 ? `${fmtRating(first, lang)} → ${fmtRating(row.rating, lang)} · ${c.measures(row.history.length)}` : '';
          return (
            <li key={key} className="rounded-2xl p-3 sm:p-4" style={open_ ? { ...PANEL, borderColor: 'rgba(245,196,81,0.35)' } : PANEL} data-pesca-row={key}>
              <div className="flex gap-3">
                <div className="shrink-0 w-14 h-[84px] rounded-lg overflow-hidden grid place-items-center text-[10px] text-center leading-tight px-1" style={{ background: VELVET, color: MIST }}>
                  {poster ? <img src={poster} alt="" loading="lazy" className="w-full h-full object-cover" /> : year || '?'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 text-[15px] font-semibold leading-snug" style={{ color: PAPER }}>
                      {row.title}
                      <span className="font-normal" style={{ color: MIST }}>
                        {' '}
                        {year ? `${year} · ` : ''}
                        {row.media === 'tv' ? c.series : c.movie}
                      </span>
                    </h2>
                    <div className="shrink-0 text-right">
                      <p className="text-xl font-semibold tabular-nums leading-none" style={{ color: row.rating !== null && row.rating > 6.5 ? BRASS : PAPER }}>
                        {fmtRating(row.rating, lang)}
                      </p>
                      <p className="mt-1 text-[11px] tabular-nums" style={{ color: MIST }}>
                        {row.votes !== null ? c.votes(row.votes) : ''}
                      </p>
                    </div>
                  </div>
                  {row.why && (
                    <p className="mt-1 text-[13px] leading-snug" style={{ color: MIST }}>
                      {row.why}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <Settling row={row} label={trend} />
                    {trend && (
                      <span className="text-[11px] tabular-nums" style={{ color: MIST }}>
                        {trend}
                      </span>
                    )}
                  </div>
                  {status !== 'adicionado' && (
                    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]" style={{ color: MIST }}>
                      <span>{c.suggestion}:</span>
                      {row.oracle && (
                        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: PAPER }}>
                          <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: ORACLE_BY_ID[row.oracle].color }} />
                          {ORACLE_BY_ID[row.oracle].name}
                        </span>
                      )}
                      {row.moods.length > 0 ? (
                        row.moods.map((m) => (
                          <span key={m.key} className="inline-flex items-center gap-1.5">
                            <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: MOOD_BY_KEY[m.key]?.color ?? MIST }} />
                            {moodLabel(m.key)} <span className="tabular-nums opacity-70">{m.pct}%</span>
                          </span>
                        ))
                      ) : row.mood ? (
                        <span>{moodLabel(row.mood)}</span>
                      ) : (
                        <span>{c.noMood}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {/* ---------- As ações ---------- */}
              {status !== 'adicionado' && !open_ && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {status === 'descartado' ? (
                    <button
                      type="button"
                      onClick={() => restore(row)}
                      disabled={!canChange || busy}
                      className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-50 ${FOCUS_RING}`}
                      style={{ background: VELVET, color: PAPER, border: '1px solid rgba(243,234,211,0.16)' }}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RotateCcw className="w-4 h-4" aria-hidden />}
                      {c.restore}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => open(row)}
                        disabled={!canChange || busy}
                        data-pesca-put
                        className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-50 ${FOCUS_RING}`}
                        style={{ background: BRASS, color: NIGHT }}
                      >
                        <Plus className="w-4 h-4" aria-hidden />
                        {c.put}
                      </button>
                      <button
                        type="button"
                        onClick={() => discard(row)}
                        disabled={!canChange || busy}
                        data-pesca-discard
                        className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-50 ${FOCUS_RING}`}
                        style={discarding === key ? { background: '#7F1D1D', color: '#FECACA' } : { background: VELVET, color: MIST, border: '1px solid rgba(243,234,211,0.12)' }}
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Trash2 className="w-4 h-4" aria-hidden />}
                        {discarding === key ? c.discardConfirm : c.discard}
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* ---------- Pôr numa prateleira: oráculo, humor e confirmar ---------- */}
              {open_ && pending && (
                <div className="mt-3 rounded-xl p-3" style={{ background: 'rgba(18,13,34,0.6)', border: '1px solid rgba(245,196,81,0.25)' }} data-pesca-panel>
                  <div role="radiogroup" aria-label={c.pickOracle} className="flex flex-wrap gap-2">
                    {ORACLES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={pending.oracle === o.id}
                        onClick={() => setPending({ ...pending, oracle: o.id })}
                        className={`inline-flex items-center gap-2 h-10 min-h-0 px-3 rounded-full text-sm font-semibold ${FOCUS_RING}`}
                        style={chip(pending.oracle === o.id)}
                      >
                        <span aria-hidden className="w-2.5 h-2.5 rounded-full" style={{ background: o.color }} />
                        {o.name}
                      </button>
                    ))}
                  </div>
                  <div role="radiogroup" aria-label={c.pickMood} className="mt-2 flex flex-wrap gap-2">
                    {MOODS.map((m) => {
                      const pct = row.moods.find((x) => x.key === m.key)?.pct;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          role="radio"
                          aria-checked={pending.mood === m.key}
                          onClick={() => setPending({ ...pending, mood: m.key })}
                          className={`inline-flex items-center gap-2 h-10 min-h-0 px-3 rounded-full text-sm ${FOCUS_RING}`}
                          style={chip(pending.mood === m.key)}
                        >
                          <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: m.color }} />
                          {moodLabel(m.key)}
                          {pct !== undefined && <span className="tabular-nums opacity-70">{pct}%</span>}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-xs min-h-[1rem]" style={{ color: MIST }}>
                    {pending.info ? c.raters(pending.info.raters) : ''}
                  </p>
                  <input
                    type="text"
                    value={pending.reason}
                    onChange={(event) => setPending({ ...pending, reason: event.target.value })}
                    placeholder={c.reason}
                    maxLength={200}
                    className={`mt-2 w-full h-11 px-3 rounded-xl text-sm ${FOCUS_RING}`}
                    style={{ background: NIGHT, color: PAPER, border: '1px solid rgba(243,234,211,0.14)' }}
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => confirm(row)}
                      disabled={pending.busy || !pending.mood || !canChange}
                      data-pesca-confirm
                      className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-50 ${FOCUS_RING}`}
                      style={{ background: BRASS, color: NIGHT }}
                    >
                      {pending.busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Check className="w-4 h-4" aria-hidden />}
                      {pending.mood ? `${c.putIn} ${ORACLE_BY_ID[pending.oracle].name} · ${moodLabel(pending.mood)}` : c.confirm}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPending(null)}
                      disabled={pending.busy}
                      className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold ${FOCUS_RING}`}
                      style={{ background: VELVET, color: MIST, border: '1px solid rgba(243,234,211,0.12)' }}
                    >
                      <X className="w-4 h-4" aria-hidden />
                      {c.cancel}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {rows && list && rows.length < list.total && limit < MAX && (
        <button
          type="button"
          onClick={() => setLimit((n) => Math.min(MAX, n + STEP))}
          className={`mt-4 inline-flex items-center h-11 px-4 rounded-xl text-sm font-semibold ${FOCUS_RING}`}
          style={{ background: VELVET, color: PAPER, border: '1px solid rgba(243,234,211,0.16)' }}
        >
          {c.more}
        </button>
      )}
    </DirectorPage>
  );
}
