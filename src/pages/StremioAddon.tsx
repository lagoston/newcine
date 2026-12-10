import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Library,
  ListVideo,
  Loader2,
  MessageCircle,
  Plug,
  RefreshCw,
  Sparkles,
  Unplug,
  ArrowUpToLine,
} from 'lucide-react';
import PosterImage from '../components/PosterImage';
import { ORACLES, ORACLE_BY_ID, type OracleId } from '../lib/oracleTheme';
import {
  STREMIO_MODULES,
  STREMIO_TYPES,
  catalogIdFor,
  closeStremioSession,
  createStremioLinkCode,
  deleteStremioLink,
  fetchStremioPreview,
  getStremioLink,
  manifestUrl,
  maskedManifestUrl,
  metaNote,
  putCineOracleOnTop,
  readStremioLinkCode,
  rotateStremioLink,
  saveStremioLink,
  stremioAppLink,
  stremioWebLink,
  type StremioLang,
  type StremioLink,
  type StremioLinkCode,
  type StremioTopResult,
  type StremioMeta,
  type StremioModule,
  type StremioType,
} from '../lib/stremio';
import { registerStremioCopy } from './stremioCopy';
import '../styles/pixelUi.css';
import '../styles/stremio.css';

registerStremioCopy();

// /stremio — o add-on do CineOracle para o Stremio (10/12/2026;
// claude/stremio.md). A pessoa escolhe as fileiras (Watchlist, biblioteca,
// listas, sussurros e as escolhas dos três oráculos), a ordem, filmes/séries
// e o idioma; o site cria a chave dela e dá o botão de instalar. A prévia
// mostra a resposta de verdade que o Stremio recebe.

const ORACLE_MODULES: StremioModule[] = ['bogart', 'fincher', 'cypher'];
const isOracle = (m: StremioModule): m is OracleId & StremioModule => ORACLE_MODULES.includes(m);

// A cor e o ícone das fileiras que não são de um oráculo.
const MODULE_ICON: Partial<Record<StremioModule, { icon: typeof Bookmark; color: string }>> = {
  watchlist: { icon: Bookmark, color: '#7DD3FC' },
  ten: { icon: Sparkles, color: '#F0ABFC' },
  whispers: { icon: MessageCircle, color: '#FCD34D' },
  library: { icon: Library, color: '#C4B5FD' },
  lists: { icon: ListVideo, color: '#86E3CC' },
};

// A fileira de pôsteres da TV do topo (só enfeite).
const MINI_ROW = ['#7BC25A', '#3b2f6e', '#EE7A3E', '#3b2f6e', '#E2C84A'];

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v) => b.includes(v));

// A ordem completa: as ligadas na ordem escolhida, depois as desligadas na
// ordem padrão.
const fullOrder = (enabled: StremioModule[]) => [...enabled, ...STREMIO_MODULES.filter((m) => !enabled.includes(m))];

function relativeTime(iso: string, lang: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

function ModuleTile({ module }: { module: StremioModule }) {
  if (isOracle(module)) {
    const oracle = ORACLE_BY_ID[module];
    return (
      <span className="stx-tile" aria-hidden>
        <img className="stx-medal" src={oracle.avatar} alt="" width={54} height={54} />
      </span>
    );
  }
  const spec = MODULE_ICON[module];
  if (!spec) return null;
  const Icon = spec.icon;
  return (
    <span className="stx-tile stx-tile--icon" style={{ ['--stx-c' as string]: spec.color }} aria-hidden>
      <Icon />
    </span>
  );
}

// ---------------------------------------------------------------------------
// A prévia: a mesma resposta que o Stremio recebe agora
// ---------------------------------------------------------------------------

type PreviewTab = { key: string; module: StremioModule; catalogId: string; label: string };

function StremioPreview({ link }: { link: StremioLink }) {
  const { t } = useTranslation();
  const tabs = useMemo<PreviewTab[]>(() => {
    const out: PreviewTab[] = [];
    link.modules.forEach((module) => {
      if (module === 'lists') {
        link.lists.slice(0, 4).forEach((list) => {
          const catalogId = catalogIdFor('lists', list.id);
          if (catalogId) out.push({ key: catalogId, module, catalogId, label: list.name });
        });
        return;
      }
      const catalogId = catalogIdFor(module);
      if (catalogId) out.push({ key: catalogId, module, catalogId, label: t(`stremio.modules.${module}.name`) });
    });
    return out;
  }, [link.modules, link.lists, t]);

  const [tabKey, setTabKey] = useState<string | null>(null);
  const [type, setType] = useState<StremioType>(link.types[0] || 'movie');
  const [metas, setMetas] = useState<StremioMeta[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState(0);
  const tab = tabs.find((x) => x.key === tabKey) || tabs[0];

  useEffect(() => {
    if (!link.types.includes(type)) setType(link.types[0] || 'movie');
  }, [link.types, type]);

  useEffect(() => {
    if (!tab) return;
    const controller = new AbortController();
    setMetas(null);
    setFailed(false);
    setPicked(0);
    fetchStremioPreview(link.token, type, tab.catalogId, controller.signal)
      .then((list) => setMetas(list.slice(0, 15)))
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('stremio preview', error);
        setFailed(true);
      });
    return () => controller.abort();
  }, [link.token, link.updatedAt, tab, type]);

  if (!tab) return null;
  const current = metas?.[picked];
  // capa do TMDB: o PosterImage escolhe o tamanho; o pôster equipado com efeito
  // (imagem assada pela função) vai como veio
  const tmdbPath = (url?: string) => (url && /^https:\/\/image\.tmdb\.org\/t\/p\//.test(url) ? url.replace(/^https:\/\/image\.tmdb\.org\/t\/p\/[^/]+/, '') : null);

  return (
    <section className="stx-section" aria-labelledby="stx-preview-title">
      <h2 id="stx-preview-title" className="stx-h2 stx-pixel">
        {t('stremio.previewTitle')}
      </h2>
      <p className="stx-lead">{t('stremio.previewLead')}</p>

      <div className="stx-chips" role="tablist" aria-label={t('stremio.previewTitle')}>
        {tabs.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={x.key === tab.key}
            className="px-btn px-btn--sm"
            onClick={() => setTabKey(x.key)}
          >
            {x.label}
          </button>
        ))}
      </div>
      {link.types.length > 1 && (
        <div className="px-tabs mt-2 max-w-xs" role="tablist" aria-label={t('stremio.typesTitle')}>
          {STREMIO_TYPES.map((tp) => (
            <button key={tp} type="button" role="tab" aria-selected={tp === type} className="px-btn px-btn--sm" onClick={() => setType(tp)}>
              <span>{t(`stremio.types.${tp}`)}</span>
            </button>
          ))}
        </div>
      )}

      {failed ? (
        <p className="stx-empty">{t('stremio.previewError')}</p>
      ) : metas === null ? (
        <div className="stx-strip" aria-busy="true" aria-label={t('common.loading')}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="stx-poster-skel" />
          ))}
        </div>
      ) : metas.length === 0 ? (
        <p className="stx-empty">{t('stremio.previewEmpty')}</p>
      ) : (
        <>
          <div className="stx-strip">
            {metas.map((meta, i) => (
              <button
                key={meta.id}
                type="button"
                className="stx-poster"
                aria-pressed={i === picked}
                aria-label={meta.name}
                onClick={() => setPicked(i)}
              >
                {meta.poster && !tmdbPath(meta.poster) ? (
                  <img src={meta.poster} alt="" className="w-full h-full object-cover" loading={i < 6 ? 'eager' : 'lazy'} decoding="async" />
                ) : (
                  <PosterImage path={tmdbPath(meta.poster)} width={92} alt="" className="w-full h-full object-cover" priority={i < 6} />
                )}
              </button>
            ))}
          </div>
          {current && (
            <div className="stx-frame stx-paper" aria-live="polite">
              <h3 className="stx-pixel">
                {current.name} {current.releaseInfo && <span className="stx-year">· {current.releaseInfo}</span>}
              </h3>
              {metaNote(current) && <p>{metaNote(current)}</p>}
            </div>
          )}
          <p className="stx-hint">{t('stremio.previewNote')}</p>
          <p className="stx-hint">{t('stremio.previewPosters')}</p>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pôr no topo do Stremio (o código oficial da conta; ver lib/stremio.ts)
// ---------------------------------------------------------------------------

type TopState =
  | { step: 'idle' }
  | { step: 'starting' }
  | { step: 'code'; code: StremioLinkCode }
  | { step: 'working' }
  | { step: 'done'; result: StremioTopResult }
  | { step: 'error'; reason: 'expired' | 'failed' };

const TOP_POLL_MS = 2500;
const TOP_TIMEOUT_MS = 5 * 60 * 1000;

function StremioTopFlow({ token }: { token: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<TopState>({ step: 'idle' });
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const start = async () => {
    setState({ step: 'starting' });
    try {
      const code = await createStremioLinkCode();
      if (mounted.current) setState({ step: 'code', code });
    } catch (error) {
      console.error('stremio link code', error);
      if (mounted.current) setState({ step: 'error', reason: 'failed' });
    }
  };

  // Depois da confirmação: muda a ordem e sai da conta (mesmo se der erro).
  const finish = useCallback(
    async (authKey: string) => {
      try {
        const result = await putCineOracleOnTop(authKey, token);
        if (mounted.current) setState({ step: 'done', result });
      } catch (error) {
        console.error('stremio top', error);
        if (mounted.current) setState({ step: 'error', reason: 'failed' });
      } finally {
        closeStremioSession(authKey);
      }
    },
    [token],
  );

  // Enquanto o código está na tela, pergunta ao Stremio se já foi confirmado.
  const pollCode = state.step === 'code' ? state.code.code : null;
  useEffect(() => {
    if (!pollCode) return;
    let stop = false;
    let timer = 0;
    const started = Date.now();
    const tick = async () => {
      if (stop) return;
      if (Date.now() - started > TOP_TIMEOUT_MS) {
        setState({ step: 'error', reason: 'expired' });
        return;
      }
      try {
        const key = await readStremioLinkCode(pollCode);
        if (stop) return;
        if (key) {
          setState({ step: 'working' });
          finish(key);
          return;
        }
      } catch {
        // sem rede agora: tenta na próxima volta
      }
      if (!stop) timer = window.setTimeout(tick, TOP_POLL_MS);
    };
    timer = window.setTimeout(tick, TOP_POLL_MS);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [pollCode, finish]);

  return (
    <div className="stx-top" aria-live="polite">
      <div className="px-perf" aria-hidden />
      <p className="stx-top-title stx-pixel">
        <ArrowUpToLine aria-hidden />
        {t('stremio.topTitle')}
      </p>

      {(state.step === 'idle' || state.step === 'starting') && (
        <>
          <p className="stx-hint">{t('stremio.topLead')}</p>
          <p className="stx-hint">{t('stremio.topPrivacy')}</p>
          <button type="button" className="px-btn px-btn--sm mt-3" onClick={start} disabled={state.step === 'starting'}>
            {state.step === 'starting' ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowUpToLine aria-hidden />}
            {t('stremio.topButton')}
          </button>
        </>
      )}

      {state.step === 'code' && (
        <div className="stx-top-code">
          <div>
            <p className="stx-code stx-pixel" aria-label={state.code.code.split('').join(' ')}>
              {state.code.code}
            </p>
            <p className="stx-hint">{t('stremio.topCodeHint', { code: state.code.code })}</p>
            <div className="stx-care-confirm mt-3">
              <a className="px-btn px-btn--primary px-btn--sm" href={state.code.link} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden />
                {t('stremio.topConfirm')}
              </a>
              <button type="button" className="px-btn px-btn--quiet px-btn--sm" onClick={() => setState({ step: 'idle' })}>
                {t('stremio.cancel')}
              </button>
            </div>
            <p className="stx-status mt-3">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
              {t('stremio.topWaiting')}
            </p>
          </div>
          {state.code.qrcode && (
            <figure className="stx-qr">
              <img src={state.code.qrcode} alt="" width={132} height={132} />
              <figcaption>{t('stremio.topQr')}</figcaption>
            </figure>
          )}
        </div>
      )}

      {state.step === 'working' && (
        <p className="stx-status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
          {t('stremio.topWorking')}
        </p>
      )}

      {state.step === 'done' && (
        <>
          <p className="stx-status">
            <span className="stx-dot is-live" aria-hidden />
            {t('stremio.topDone')}
          </p>
          {state.result === 'installed' && <p className="stx-hint">{t('stremio.topInstalled')}</p>}
          {state.result === 'already' && <p className="stx-hint">{t('stremio.topAlready')}</p>}
          <p className="stx-note-box">{t('stremio.topReopen')}</p>
          <p className="stx-hint">{t('stremio.topUndo')}</p>
        </>
      )}

      {state.step === 'error' && (
        <>
          <p className="stx-error">{t(state.reason === 'expired' ? 'stremio.topExpired' : 'stremio.topFailed')}</p>
          <button type="button" className="px-btn px-btn--sm mt-3" onClick={start}>
            <RefreshCw aria-hidden />
            {t('stremio.topAgain')}
          </button>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// A página
// ---------------------------------------------------------------------------

export default function StremioAddon() {
  const { t, i18n } = useTranslation();
  const siteLang: StremioLang = i18n.language?.startsWith('pt') ? 'pt' : 'en';

  const [link, setLink] = useState<StremioLink | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [order, setOrder] = useState<StremioModule[]>(STREMIO_MODULES);
  const [enabled, setEnabled] = useState<StremioModule[]>(STREMIO_MODULES);
  const [types, setTypes] = useState<StremioType[]>(STREMIO_TYPES);
  const [lang, setLang] = useState<StremioLang>(siteLang);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [showReinstall, setShowReinstall] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<null | 'rotate' | 'disconnect'>(null);
  const [busy, setBusy] = useState(false);
  const installRef = useRef<HTMLElement>(null);

  const adopt = useCallback(
    (next: StremioLink | null) => {
      setLink(next);
      if (next) {
        setOrder(fullOrder(next.modules));
        setEnabled(next.modules);
        setTypes(next.types);
        setLang(next.lang);
      } else {
        setOrder(STREMIO_MODULES);
        setEnabled(STREMIO_MODULES);
        setTypes(STREMIO_TYPES);
        setLang(siteLang);
      }
    },
    [siteLang],
  );

  const load = useCallback(() => {
    setStatus('loading');
    getStremioLink()
      .then((data) => {
        adopt(data);
        setStatus('ready');
      })
      .catch((error) => {
        console.error('stremio link', error);
        setStatus('error');
      });
  }, [adopt]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draftModules = useMemo(() => order.filter((m) => enabled.includes(m)), [order, enabled]);
  const dirty = !!link && (!sameList(draftModules, link.modules) || !sameSet(types, link.types) || lang !== link.lang);
  const invalid = draftModules.length === 0 ? 'module' : types.length === 0 ? 'type' : null;

  const move = (module: StremioModule, step: -1 | 1) => {
    setOrder((prev) => {
      const i = prev.indexOf(module);
      const j = i + step;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };
  const toggleModule = (module: StremioModule) =>
    setEnabled((prev) => (prev.includes(module) ? prev.filter((m) => m !== module) : [...prev, module]));
  const toggleType = (type: StremioType) =>
    setTypes((prev) => (prev.includes(type) ? prev.filter((x) => x !== type) : STREMIO_TYPES.filter((x) => x === type || prev.includes(x))));

  const save = async () => {
    if (saving || invalid) return;
    const creating = !link;
    setSaving(true);
    setSaveError(false);
    try {
      const next = await saveStremioLink(draftModules, types, lang);
      adopt(next);
      if (creating) {
        toast.success(t('stremio.created'));
        window.setTimeout(() => installRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      } else {
        toast.success(t('stremio.saved'));
        setShowReinstall(true);
      }
    } catch (error) {
      console.error('stremio save', error);
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const copyAddress = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(manifestUrl(link.token));
      setCopied(true);
      toast.success(t('stremio.copied'));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowAddress(true);
      toast.error(t('stremio.copyFail'));
    }
  };

  const runCare = async (kind: 'rotate' | 'disconnect') => {
    if (busy) return;
    setBusy(true);
    try {
      if (kind === 'rotate') {
        adopt(await rotateStremioLink());
        setShowReinstall(false);
        toast.success(t('stremio.rotated'));
        installRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        await deleteStremioLink();
        adopt(null);
        setShowReinstall(false);
        toast.success(t('stremio.disconnected'));
      }
      setConfirm(null);
    } catch (error) {
      console.error('stremio care', error);
      toast.error(t('stremio.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const listsLine = (() => {
    if (!link) return null;
    if (link.lists.length === 0) return t('stremio.noLists');
    const names = link.lists.slice(0, 3).map((l) => l.name).join(', ') + (link.lists.length > 3 ? '…' : '');
    return t('stremio.listsCount', { count: link.lists.length, names });
  })();

  return (
    <div className="stx-page">
      {/* o topo */}
      <header className="stx-hero">
        <div className="stx-tv" aria-hidden>
          <div className="stx-screen">
            <div className="stx-oracles">
              {ORACLES.map((oracle) => (
                <img key={oracle.id} className="stx-medal" src={oracle.avatar} alt="" width={54} height={54} />
              ))}
            </div>
            <div className="stx-minirow">
              {MINI_ROW.map((c, i) => (
                <span key={i} style={{ ['--stx-c' as string]: c }} />
              ))}
            </div>
            <p className="stx-tv-label stx-pixel">▶ CineOracle</p>
          </div>
        </div>
        <div>
          <p className="stx-kicker stx-pixel">{t('stremio.kicker')}</p>
          <h1 className="stx-title stx-pixel">{t('stremio.title')}</h1>
          <p className="stx-lead">{t('stremio.lead')}</p>
          <p className="stx-readonly">
            <Info aria-hidden />
            <span>{t('stremio.readOnly')}</span>
          </p>
        </div>
      </header>

      {status === 'loading' && (
        <p className="stx-section stx-status" aria-live="polite">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
          {t('common.loading')}
        </p>
      )}

      {status === 'error' && (
        <div className="stx-section stx-frame">
          <p className="m-0">{t('stremio.loadError')}</p>
          <button type="button" className="px-btn px-btn--sm mt-3" onClick={load}>
            <RefreshCw aria-hidden />
            {t('stremio.retry')}
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {/* instalar */}
          {link && (
            <section ref={installRef} className="stx-section stx-frame" aria-labelledby="stx-install-title" style={{ scrollMarginTop: '5rem' }}>
              <h2 id="stx-install-title" className="sr-only">
                {t('stremio.install')}
              </h2>
              <p className="stx-status">
                <span className={`stx-dot ${link.lastSeenAt ? 'is-live' : ''}`} aria-hidden />
                {link.lastSeenAt ? t('stremio.statusLive', { when: relativeTime(link.lastSeenAt, i18n.language || 'pt') }) : t('stremio.statusWaiting')}
              </p>
              <div className="stx-actions">
                <a className="px-btn px-btn--primary" href={stremioAppLink(link.token)}>
                  <Plug aria-hidden />
                  {t('stremio.install')}
                </a>
                <a className="px-btn" href={stremioWebLink(link.token)} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  {t('stremio.installWeb')}
                </a>
                <button type="button" className="px-btn" onClick={copyAddress}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  {copied ? t('stremio.copied') : t('stremio.copy')}
                </button>
              </div>
              {showReinstall && <p className="stx-note-box">{t('stremio.reinstallHint')}</p>}

              <label className="px-label stx-pixel mt-5" htmlFor="stx-address">
                {t('stremio.addressLabel')}
              </label>
              <div className="stx-address">
                <input
                  id="stx-address"
                  className="px-field"
                  readOnly
                  value={showAddress ? manifestUrl(link.token) : maskedManifestUrl(link.token)}
                  onFocus={(e) => showAddress && e.currentTarget.select()}
                />
                <button type="button" className="px-btn px-btn--sm" onClick={() => setShowAddress((v) => !v)} aria-pressed={showAddress}>
                  {showAddress ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  {showAddress ? t('stremio.hide') : t('stremio.show')}
                </button>
              </div>
              <p className="stx-hint">{t('stremio.addressHint')}</p>

              <StremioTopFlow key={link.token} token={link.token} />
            </section>
          )}

          {/* as fileiras */}
          <section className="stx-section" aria-labelledby="stx-rows-title">
            <h2 id="stx-rows-title" className="stx-h2 stx-pixel">
              {t('stremio.rowsTitle')}
            </h2>
            <p className="stx-lead">{t('stremio.rowsLead')}</p>

            <ol className="stx-rows">
              {order.map((module, i) => {
                const on = enabled.includes(module);
                const name = t(`stremio.modules.${module}.name`);
                return (
                  <li key={module} className={`stx-row stx-frame ${on ? 'is-on' : ''}`} data-module={module}>
                    <ModuleTile module={module} />
                    <div className="stx-row-text">
                      <p className="stx-row-name stx-pixel">{name}</p>
                      <p className="stx-row-desc">{t(`stremio.modules.${module}.desc`)}</p>
                      {module === 'lists' && listsLine && <p className="stx-row-extra">{listsLine}</p>}
                    </div>
                    <div className="stx-move">
                      <button
                        type="button"
                        className="px-btn px-btn--sm"
                        aria-label={t('stremio.moveUp', { name })}
                        disabled={i === 0}
                        onClick={() => move(module, -1)}
                      >
                        <ChevronUp aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="px-btn px-btn--sm"
                        aria-label={t('stremio.moveDown', { name })}
                        disabled={i === order.length - 1}
                        onClick={() => move(module, 1)}
                      >
                        <ChevronDown aria-hidden />
                      </button>
                    </div>
                    <button type="button" role="switch" aria-checked={on} aria-label={name} className="stx-switch" onClick={() => toggleModule(module)}>
                      <span className="stx-switch-box">
                        <span className="stx-switch-track" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="stx-pickers">
              <div>
                <p className="stx-pick-label stx-pixel" id="stx-types-label">
                  {t('stremio.typesTitle')}
                </p>
                <div className="px-tabs" role="group" aria-labelledby="stx-types-label">
                  {STREMIO_TYPES.map((tp) => (
                    <button key={tp} type="button" role="checkbox" aria-checked={types.includes(tp)} className="px-btn px-btn--sm" onClick={() => toggleType(tp)}>
                      <span>{t(`stremio.types.${tp}`)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="stx-pick-label stx-pixel" id="stx-lang-label">
                  {t('stremio.langTitle')}
                </p>
                <div className="px-tabs" role="radiogroup" aria-labelledby="stx-lang-label">
                  {(['pt', 'en'] as StremioLang[]).map((code) => (
                    <button key={code} type="button" role="radio" aria-checked={lang === code} lang={code} className="px-btn px-btn--sm" onClick={() => setLang(code)}>
                      <span>{t(`stremio.langs.${code}`)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {invalid && <p className="stx-error">{invalid === 'module' ? t('stremio.needOneModule') : t('stremio.needOneType')}</p>}
            {saveError && <p className="stx-error">{t('stremio.saveError')}</p>}

            {!link ? (
              <button type="button" className="px-btn px-btn--gold mt-5 w-full" onClick={save} disabled={saving || !!invalid}>
                {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Plug aria-hidden />}
                {saving ? t('stremio.creating') : t('stremio.create')}
              </button>
            ) : (
              dirty && (
                <div className="stx-savebar stx-frame" role="status">
                  <p className="stx-pixel">{t('stremio.unsaved')}</p>
                  <div className="stx-savebar-actions">
                    <button type="button" className="px-btn px-btn--quiet px-btn--sm" onClick={() => adopt(link)} disabled={saving}>
                      {t('stremio.cancel')}
                    </button>
                    <button type="button" className="px-btn px-btn--gold px-btn--sm" onClick={save} disabled={saving || !!invalid}>
                      {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
                      {saving ? t('stremio.saving') : t('stremio.save')}
                    </button>
                  </div>
                </div>
              )
            )}
          </section>

          {/* a prévia (o que está salvo) */}
          {link && <StremioPreview link={link} />}

          {/* como instalar */}
          <section className="stx-section" aria-labelledby="stx-steps-title">
            <h2 id="stx-steps-title" className="stx-h2 stx-pixel">
              {t('stremio.stepsTitle')}
            </h2>
            <ol className="stx-steps">
              <li className="stx-step stx-frame">
                <h3 className="stx-pixel">{t('stremio.step1Title')}</h3>
                <p>
                  {t('stremio.step1')}{' '}
                  <a href="https://www.stremio.com/downloads" target="_blank" rel="noopener noreferrer">
                    {t('stremio.step1Link')}
                  </a>
                </p>
              </li>
              <li className="stx-step stx-frame">
                <h3 className="stx-pixel">{t('stremio.step2Title')}</h3>
                <p>{t('stremio.step2')}</p>
              </li>
              <li className="stx-step stx-frame">
                <h3 className="stx-pixel">{t('stremio.step3Title')}</h3>
                <p>{t('stremio.step3')}</p>
              </li>
            </ol>
          </section>

          {/* cuidados */}
          {link && (
            <section className="stx-section" aria-labelledby="stx-care-title">
              <h2 id="stx-care-title" className="stx-h2 stx-pixel">
                {t('stremio.careTitle')}
              </h2>
              <div className="stx-care stx-frame">
                {(['rotate', 'disconnect'] as const).map((kind) => (
                  <div key={kind} className="stx-care-item">
                    <p>{t(kind === 'rotate' ? 'stremio.rotateHint' : 'stremio.disconnectHint')}</p>
                    {confirm === kind ? (
                      <div className="stx-care-confirm">
                        <button type="button" className="px-btn px-btn--danger px-btn--sm" onClick={() => runCare(kind)} disabled={busy}>
                          {busy ? <Loader2 className="animate-spin" aria-hidden /> : kind === 'rotate' ? <RefreshCw aria-hidden /> : <Unplug aria-hidden />}
                          {t(kind === 'rotate' ? 'stremio.rotateConfirm' : 'stremio.disconnectConfirm')}
                        </button>
                        <button type="button" className="px-btn px-btn--quiet px-btn--sm" onClick={() => setConfirm(null)} disabled={busy}>
                          {t('stremio.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="px-btn px-btn--quiet px-btn--sm" onClick={() => setConfirm(kind)}>
                        {kind === 'rotate' ? <RefreshCw aria-hidden /> : <Unplug aria-hidden />}
                        {t(kind === 'rotate' ? 'stremio.rotate' : 'stremio.disconnect')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
