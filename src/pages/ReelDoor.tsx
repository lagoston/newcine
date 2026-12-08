import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Loader2, RotateCcw } from 'lucide-react';
import { LogoLockup } from '../components/Logo';
import DoorDeck from '../components/reelDoor/DoorDeck';
import DoorReveal from '../components/reelDoor/DoorReveal';
import DoorSave from '../components/reelDoor/DoorSave';
import DoorDemo, { DEMO_PERSONAS } from '../components/reelDoor/DoorDemo';
import { INVITE_REWARD, rememberInvite } from '../lib/invite';
import { doorCopy } from '../components/reelDoor/copy';
import { useAuth } from '../lib/auth';
import { useScrollLock } from '../overlays';
import { MOOD_BY_KEY, canonicalCode, codeFromShown } from '../lib/moods';
import { personaText, type PersonaEntry, type UserPersona } from '../lib/persona';
import { FOCUS_RING, MIST, NIGHT_BACKGROUND, PAPER, PIXEL } from '../lib/oracleTheme';
import {
  cardKey,
  clearDoorProgress,
  decodeRatings,
  encodeRatings,
  fetchPersonasByCode,
  fetchReelDoor,
  markDoorStep,
  normalizeSlug,
  previewPersona,
  readDoorProgress,
  writeDoorProgress,
  type DoorRating,
  type ReelDoor as Door,
} from '../lib/reelDoor';
import '../styles/reelDoor.css';

// o passeio pelo site (o fundo do reel QUERO) só baixa no modo demonstração
const DoorSiteDemo = lazy(() => import('../components/reelDoor/DoorSiteDemo'));

// A porta de um reel (05/12/2026; claude/ponte-reels.md): cineoracle.com/<palavra>.
//
// O fim do reel diz "Comenta ESQUECER que eu te mando o link"; a DM leva a
// cineoracle.com/esquecer (no TikTok, a pessoa digita o mesmo endereço). Aqui:
// 1. o baralho, direto, sem cadastro: a obra do reel primeiro, depois títulos
//    muito conhecidos das 9 prateleiras, intercalados; "Não vi" pula;
// 2. com 10 notas em 3 prateleiras ou mais, os oráculos revelam a Persona
//    (preview_persona: a mesma conta do banco, sobre as notas do aparelho);
// 3. só então o e-mail, com código de 6 dígitos, para guardar (DoorSave).
// Qualquer palavra nova é só uma linha em public.reel_doors; endereço que não
// é porta volta para o Início. Com ?demo=1, o modo demonstração (DoorDemo), o
// fundo dos reels (parâmetros em DoorDemo.tsx); a porta com demo_scene 'site'
// (ou &cena=site) roda o passeio pelo site (DoorSiteDemo). ?r=<origem> marca
// de onde a pessoa veio (ig-01, tt-01…). Porta com convite de campanha
// (reel_doors.invite_code, 08/12/2026): o código fica guardado no aparelho e a
// conta nova ganha as fichas especiais.

type Phase = 'deck' | 'reveal' | 'out';

const cleanRef = (raw: string | null): string | null => (raw && /^[A-Za-z0-9_-]{1,40}$/.test(raw) ? raw : null);

export default function ReelDoor() {
  const { slug: rawSlug } = useParams();
  const slug = normalizeSlug(rawSlug);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const language = i18n.language || 'pt';
  const copy = doorCopy(language);
  const demo = params.get('demo') === '1';
  const ref = cleanRef(params.get('r'));

  // a página por cima de tudo, com a rolagem dela
  useScrollLock(true);

  const [door, setDoor] = useState<Door | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [ratings, setRatings] = useState<DoorRating[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [pressed, setPressed] = useState<number | null>(null);
  const [persona, setPersona] = useState<UserPersona | null>(null);
  const [phase, setPhase] = useState<Phase>('deck');
  const [reading, setReading] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [fromEmail, setFromEmail] = useState(false);
  const [demoPersonas, setDemoPersonas] = useState<PersonaEntry[]>([]);
  const askedFor = useRef(0);

  // ---- abrir a porta ----
  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const found = await fetchReelDoor(slug);
      if (!found) {
        navigate('/', { replace: true });
        return;
      }
      setDoor(found);
      const scene = params.get('cena') === 'site' ? 'site' : params.get('cena') === 'baralho' ? 'deck' : found.demo;
      if (demo && scene === 'site') {
        // o passeio pelo site não usa os personagens
      } else if (demo) {
        const codes = (params.get('personas') || DEMO_PERSONAS.join(','))
          .split(',')
          .map((c) => canonicalCode(codeFromShown(c.trim())))
          .filter((c) => c.length === 3)
          .slice(0, 8);
        setDemoPersonas(await fetchPersonasByCode(codes.length ? codes : DEMO_PERSONAS));
      } else {
        // o que a pessoa já tinha feito neste aparelho, mais as notas que voltam
        // pelo botão do e-mail (?n=)
        const saved = readDoorProgress(slug);
        const fromUrl = decodeRatings(found.deck, params.get('n'));
        const merged = new Map(saved.ratings.map((r) => [cardKey(r), r]));
        fromUrl.forEach((r) => merged.set(cardKey(r), r));
        setRatings([...merged.values()]);
        setSkipped(saved.skipped.filter((k) => !merged.has(k)));
        if (fromUrl.length > 0) {
          setFromEmail(true);
          const next = new URLSearchParams(params);
          next.delete('n');
          setParams(next, { replace: true });
        }
        markDoorStep(found.slug, 'arrived', ref);
        // a porta com convite de campanha guarda o código: a conta criada aqui
        // (ou depois, pelo cadastro normal) leva as fichas especiais
        if (found.invite) rememberInvite(found.invite);
      }
      setLoadState('ready');
    } catch {
      setLoadState('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, demo]);

  useEffect(() => {
    void load();
  }, [load]);

  // guarda o andamento no aparelho a cada passo
  useEffect(() => {
    if (!door || demo || phase === 'reveal') return;
    writeDoorProgress(door.slug, { ratings, skipped });
  }, [door, demo, ratings, skipped, phase]);

  const moodOf = useMemo(() => {
    const map = new Map<string, string | null>();
    door?.deck.forEach((c) => map.set(cardKey(c), c.moodKey));
    return map;
  }, [door]);

  // as notas que contam para a Persona (títulos de prateleira), na ordem dadas
  const counted = ratings.filter((r) => moodOf.get(cardKey(r)));
  const filled = counted.slice(0, 10).map((r) => {
    const key = moodOf.get(cardKey(r));
    return (key && MOOD_BY_KEY[key]?.color) || '#A78BFA';
  });
  const moodsUsed = new Set(counted.map((r) => moodOf.get(cardKey(r)))).size;

  const done = new Set([...ratings.map(cardKey), ...skipped]);
  const current = door?.deck.find((c) => !done.has(cardKey(c))) ?? null;

  // ---- a revelação: 10 notas em 3 prateleiras ou mais ----
  useEffect(() => {
    if (!door || demo || phase !== 'deck') return;
    if (counted.length < 10 || moodsUsed < 3) return;
    if (askedFor.current === ratings.length) return;
    askedFor.current = ratings.length;
    setReading(true);
    setPreviewFailed(false);
    previewPersona(ratings)
      .then((result) => {
        if (result?.code && result.persona) {
          setPersona(result);
          setPhase('reveal');
          markDoorStep(door.slug, 'persona', ref);
          window.setTimeout(() => document.getElementById('rd-top')?.scrollIntoView({ block: 'start' }), 30);
        }
      })
      .catch(() => {
        askedFor.current = 0;
        setPreviewFailed(true);
      })
      .finally(() => setReading(false));
  }, [door, demo, phase, ratings, counted.length, moodsUsed, ref]);

  // acabou o baralho sem revelação
  useEffect(() => {
    if (door && !demo && phase === 'deck' && !current && !reading) setPhase('out');
  }, [door, demo, phase, current, reading]);

  const rate = (value: number) => {
    if (!current || pressed !== null) return;
    setPressed(value);
    const card = current;
    window.setTimeout(() => {
      setRatings((prev) => {
        if (prev.length === 0 && door) markDoorStep(door.slug, 'first_rating', ref);
        return [...prev.filter((r) => cardKey(r) !== cardKey(card)), { mediaType: card.mediaType, tmdbId: card.tmdbId, rating: value }];
      });
      setHistory((h) => [...h, `r|${cardKey(card)}`]);
      setPressed(null);
    }, 200);
  };

  const skip = () => {
    if (!current) return;
    const key = cardKey(current);
    setSkipped((prev) => [...prev, key]);
    setHistory((h) => [...h, `s|${key}`]);
  };

  const back = () => {
    const last = history[history.length - 1];
    if (!last) return;
    const [kind, key] = [last.slice(0, 1), last.slice(2)];
    if (kind === 'r') setRatings((prev) => prev.filter((r) => cardKey(r) !== key));
    else setSkipped((prev) => prev.filter((k) => k !== key));
    setHistory((h) => h.slice(0, -1));
    askedFor.current = 0;
  };

  const restart = () => {
    if (door) clearDoorProgress(door.slug);
    setRatings([]);
    setSkipped([]);
    setHistory([]);
    setPersona(null);
    setPhase('deck');
    askedFor.current = 0;
    document.getElementById('rd-top')?.scrollIntoView({ block: 'start' });
  };

  const share = async () => {
    const character = persona?.persona ? personaText(persona.persona, language).character : '';
    const url = `https://cineoracle.com/${door?.slug ?? slug}`;
    const text = copy.shareText(character);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'CineOracle', text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast.success(copy.shareCopied);
    } catch {
      // cancelou o compartilhamento: nada a fazer
    }
  };

  // ---- o modo demonstração ----
  if (demo) {
    if (loadState !== 'ready' || !door) return <div className="fixed inset-0 z-[60] bg-black" aria-hidden />;
    // a palavra do fim é a da porta; &palavra= só pode pôr acento ou caixa nela
    // (07/12/2026: /amanha?demo=1&palavra=AMANHÃ fecha com "comenta AMANHÃ"),
    // nunca trocar por outra: uma palavra que não leva a esta porta é ignorada
    const asked = (params.get('palavra') || '').trim();
    const word = asked && normalizeSlug(asked) === door.slug ? asked.toUpperCase() : door.slug.toUpperCase();
    const speed = Math.min(2, Math.max(0.5, Number(params.get('ritmo')) || 1));
    const scene = params.get('cena') === 'site' ? 'site' : params.get('cena') === 'baralho' ? 'deck' : door.demo;
    if (scene === 'site') {
      // &t=12.4 para no segundo 12,4 (para conferir um quadro)
      const at = params.get('t');
      const freezeAt = at !== null && Number.isFinite(Number(at)) ? Number(at) * 1000 : null;
      return (
        <Suspense fallback={<div className="fixed inset-0 z-[60] bg-black" aria-hidden />}>
          <DoorSiteDemo door={door} word={word} speed={speed} top={params.get('topo') === '1'} language={language} copy={copy} reward={INVITE_REWARD} freezeAt={freezeAt} />
        </Suspense>
      );
    }
    return <DoorDemo door={door} personas={demoPersonas} word={word} speed={speed} top={params.get('topo') === '1'} language={language} copy={copy} />;
  }

  const returnPath = door ? `/${door.slug}?n=${encodeRatings(door.deck, ratings)}${ref ? `&r=${encodeURIComponent(ref)}` : ''}` : `/${slug}`;

  return (
    <div className="fixed inset-0 z-[55] overflow-y-auto overscroll-contain" style={{ background: NIGHT_BACKGROUND }}>
      <div id="rd-top" className="mx-auto flex min-h-full w-full max-w-[460px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+18px)] pb-[calc(env(safe-area-inset-bottom)+32px)]">
        <header className="flex items-center justify-between gap-3">
          <LogoLockup markClassName="h-7 w-auto" wordClassName="h-[15px] w-auto" title="CineOracle" />
          {door?.label && (
            <span className="truncate rounded-md px-2 py-1 text-[10px] uppercase tracking-[0.14em]" style={{ ...PIXEL, color: MIST, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.16)' }}>
              {door.label}
            </span>
          )}
        </header>

        <div className="mt-6 flex-1">
          {loadState === 'loading' && (
            <p className="mt-16 flex items-center justify-center gap-2 text-center" style={{ ...PIXEL, color: MIST }}>
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
              {copy.loading}
            </p>
          )}

          {loadState === 'error' && (
            <div className="mt-16 text-center">
              <p style={{ color: PAPER }}>{copy.loadError}</p>
              <button type="button" onClick={() => void load()} className={`mt-4 h-11 rounded-xl px-5 text-sm font-semibold ${FOCUS_RING}`} style={{ color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)' }}>
                {copy.retry}
              </button>
            </div>
          )}

          {loadState === 'ready' && door && phase === 'deck' && (
            <>
              <DoorDeck
                card={reading ? null : current}
                language={language}
                copy={copy}
                filled={filled}
                onRate={rate}
                onSkip={skip}
                onBack={history.length > 0 ? back : undefined}
                pressed={pressed}
                busy={reading}
              />
              {reading && (
                <p className="mt-5 flex items-center justify-center gap-2 text-center text-[15px]" style={{ ...PIXEL, color: PAPER }} aria-live="polite">
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
                  {copy.reading}
                </p>
              )}
              {previewFailed && (
                <div className="mt-5 text-center">
                  <p className="text-sm" style={{ color: MIST }}>{copy.genericError}</p>
                  <button
                    type="button"
                    onClick={() => setRatings((prev) => [...prev])}
                    className={`mt-3 h-11 rounded-xl px-5 text-sm font-semibold ${FOCUS_RING}`}
                    style={{ color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)' }}
                  >
                    {copy.retry}
                  </button>
                </div>
              )}
            </>
          )}

          {loadState === 'ready' && door && phase === 'out' && (
            <div className="mt-10 text-center">
              <p className="text-[22px] leading-snug" style={{ ...PIXEL, color: PAPER }}>
                {copy.outOfCards}
              </p>
              <p className="mt-3 text-[15px] leading-relaxed" style={{ color: MIST }}>
                {copy.outOfCardsLead}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSkipped([]);
                  setPhase('deck');
                }}
                className={`mt-6 h-12 w-full rounded-xl text-[16px] font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 ${FOCUS_RING}`}
              >
                {copy.seeSkipped}
              </button>
            </div>
          )}

          {loadState === 'ready' && door && phase === 'reveal' && persona && (
            <>
              <DoorReveal persona={persona} language={language} copy={copy} onShare={() => void share()}>
                <DoorSave
                  slug={door.slug}
                  ref_={ref}
                  returnPath={returnPath}
                  title={door.title}
                  ratings={ratings}
                  persona={persona}
                  userId={user?.id ?? null}
                  language={language}
                  copy={copy}
                  autoSave={fromEmail}
                  onShare={() => void share()}
                  invitePerk={door.invite ? INVITE_REWARD : null}
                />
              </DoorReveal>
              <div className="mt-6 text-center">
                <button type="button" onClick={restart} className={`inline-flex items-center gap-1.5 text-sm underline underline-offset-4 ${FOCUS_RING}`} style={{ color: MIST }}>
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden />
                  {copy.restart}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
