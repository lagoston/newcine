import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import JornalEdition from '../components/jornal/JornalEdition';
import WeekForecast from '../components/jornal/WeekForecast';
import {
  claimJornalChip,
  fetchJornalChip,
  fetchJornalEdition,
  fetchJornalIndex,
  fetchJornalMe,
  markEditionRead,
  type JornalChip,
  type JornalEditionData,
  type JornalIndexItem,
} from '../lib/jornal';
import { overlays } from '../overlays';
import { JORNAL_NAME, crossTicketView, ticketView, type JornalMe } from '../lib/jornalShared';
import { pad2 } from '../lib/transmissionEmail';
import { MIST, NIGHT, PAPER, PIXEL, VELVET } from '../lib/oracleTheme';

// O jornal dos oráculos no site (03/12/2026): /jornal (a última edição) e
// /jornal/:numero. Pedido do Bruno: "Ao lado do botão das métricas mensais que
// disponibilizamos todo dia primeiro, vamos fazer um iconezinho com o jornal,
// onde vamos lançar uma nova edição toda quinta feira (que posso deixar
// inclusive pré engatilhadas através dos rascunhos". O ícone fica na Home
// (HomeUserPanels); a edição aparece aqui na hora do envio ou do agendamento
// (get_jornal_*, migração 20261203160000). Embaixo, as edições anteriores.
//
// 03/12/2026 (15h24): o ingresso da edição é de quem lê (get_jornal_me,
// migração 20261203190000): a nota prevista, ou escrever a resenha, ou as duas
// coisas já feitas, ou o porquê de não haver previsão. Lido depois da edição e
// de novo quando o menu da obra, aberto pelo ingresso, fecha.
//
// 04/12/2026: na transmissão cruzada, um ingresso por obra (crossTicketView);
// no arquivo, os dois pôsteres, um sobre o outro.

const COPY = {
  pt: {
    loading: 'Abrindo o jornal…',
    failed: 'Não consegui abrir o jornal.',
    retry: 'Tentar de novo',
    empty: 'A primeira edição chega numa terça-feira. Volte logo.',
    missing: (n: number) => `A edição #${pad2(n)} não existe (ou ainda não saiu).`,
    latest: 'Ver a última edição',
    prev: 'Edição anterior',
    next: 'Próxima edição',
    archive: 'Edições anteriores',
    current: 'você está aqui',
    spoiler: 'spoiler',
    // a ficha escondida (07/12/2026)
    chipNormal: 'Achou! A ficha escondida desta edição é sua: +1 ficha para o Poster Jackpot.',
    chipSpecial: 'Achou uma ficha especial! No Poster Jackpot ela sempre traz um pôster com efeito.',
    chipAlready: 'A ficha escondida desta edição já é sua.',
    chipError: 'A ficha escorregou. Tente de novo.',
    chipSpin: 'Girar agora',
  },
  en: {
    loading: 'Opening the paper…',
    failed: "Couldn't open the paper.",
    retry: 'Try again',
    empty: 'The first issue comes out on a Tuesday. Check back soon.',
    missing: (n: number) => `Issue #${pad2(n)} doesn't exist (or isn't out yet).`,
    latest: 'See the latest issue',
    prev: 'Previous issue',
    next: 'Next issue',
    archive: 'Past issues',
    current: 'you are here',
    spoiler: 'spoiler',
    chipNormal: "Found it! This issue's hidden chip is yours: +1 chip for the Poster Jackpot.",
    chipSpecial: 'You found a special chip! In the Poster Jackpot it always brings a poster with an effect.',
    chipAlready: "This issue's hidden chip is already yours.",
    chipError: 'The chip slipped away. Try again.',
    chipSpin: 'Spin now',
  },
};

function shortDate(iso: string, lang: 'pt' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso));
  } catch {
    return '';
  }
}

export default function Jornal() {
  const { i18n } = useTranslation();
  const lang: 'pt' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'pt';
  const c = COPY[lang];
  const params = useParams();
  const wanted = params.number && /^\d+$/.test(params.number) ? Number(params.number) : null;
  const [edition, setEdition] = useState<JornalEditionData | null | undefined>(undefined);
  const [archive, setArchive] = useState<JornalIndexItem[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // o ingresso: undefined = lendo; null = não deu para ler
  const [me, setMe] = useState<JornalMe | null | undefined>(undefined);
  const [meRound, setMeRound] = useState(0);
  const shownNumber = edition?.number ?? null;

  useEffect(() => {
    let alive = true;
    setEdition(undefined);
    setFailed(false);
    Promise.all([fetchJornalEdition(wanted), fetchJornalIndex()])
      .then(([e, list]) => {
        if (!alive) return;
        setEdition(e);
        setArchive(list);
        if (e) markEditionRead(e.number);
        window.scrollTo({ top: 0 });
      })
      .catch((error) => {
        console.error('Jornal:', error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [wanted, attempt]);

  useEffect(() => {
    if (shownNumber === null) return;
    let alive = true;
    // ao trocar de edição o ingresso volta a "lendo"; ao reler a mesma (o menu
    // da obra fechou), fica o que estava até a resposta chegar
    fetchJornalMe(shownNumber)
      .then((data) => {
        if (alive) setMe(data);
      })
      .catch((error) => {
        console.error('Jornal (ingresso):', error);
        if (alive) setMe(null);
      });
    return () => {
      alive = false;
    };
  }, [shownNumber, meRound]);
  useEffect(() => setMe(undefined), [shownNumber]);
  const refreshTicket = useCallback(() => setMeRound((n) => n + 1), []);

  // A ficha escondida (07/12/2026): lida junto com a edição; nula quando a
  // edição não tem (a #01) ou não deu para ler (a edição abre igual).
  const [chip, setChip] = useState<JornalChip | null>(null);
  const [chipBusy, setChipBusy] = useState(false);
  useEffect(() => {
    setChip(null);
    if (shownNumber === null) return;
    let alive = true;
    fetchJornalChip(shownNumber)
      .then((data) => {
        if (alive) setChip(data);
      })
      .catch((error) => console.error('Jornal (ficha):', error));
    return () => {
      alive = false;
    };
  }, [shownNumber]);
  const claimChip = async () => {
    if (!chip || chipBusy || shownNumber === null) return;
    if (chip.claimed) {
      toast(c.chipAlready, { icon: '🪙', id: 'jornal-chip' });
      return;
    }
    setChipBusy(true);
    const res = await claimJornalChip(shownNumber);
    setChipBusy(false);
    if (res.ok) {
      setChip({ ...chip, kind: res.kind, claimed: true });
      try {
        navigator.vibrate?.(30);
      } catch {
        // sem vibração, tudo bem
      }
      toast.success(
        (t) => (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{res.kind === 'special' ? c.chipSpecial : c.chipNormal}</span>
            <button
              type="button"
              className="font-semibold underline underline-offset-2"
              onClick={() => {
                toast.dismiss(t.id);
                overlays.open('jackpot', { tab: 'machine' });
              }}
            >
              {c.chipSpin}
            </button>
          </span>
        ),
        { id: 'jornal-chip', duration: 6000 },
      );
    } else if (res.reason === 'already') {
      setChip({ ...chip, kind: res.kind ?? chip.kind, claimed: true });
      toast(c.chipAlready, { icon: '🪙', id: 'jornal-chip' });
    } else {
      toast.error(c.chipError, { id: 'jornal-chip' });
    }
  };

  useEffect(() => {
    const before = document.title;
    document.title = edition ? `${JORNAL_NAME} #${pad2(edition.number)} · CineOracle` : `${JORNAL_NAME} · CineOracle`;
    return () => {
      document.title = before;
    };
  }, [edition]);

  const navButton =
    'inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold border border-white/15 hover:border-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300';

  return (
    <main className="mx-auto max-w-[880px] px-3 sm:px-6 pt-5 pb-16" data-jornal-page>
      {failed ? (
        <div className="rounded-2xl p-6 text-center" style={{ background: VELVET, color: PAPER }}>
          <p>{c.failed}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`${navButton} mt-4 mx-auto`} style={{ color: PAPER }}>
            {c.retry}
          </button>
        </div>
      ) : edition === undefined ? (
        <div className="grid place-items-center min-h-[60vh] gap-3" style={{ color: MIST }}>
          <Loader2 className="w-6 h-6 animate-spin" aria-hidden />
          <span className="text-sm">{c.loading}</span>
        </div>
      ) : edition === null ? (
        <>
          <div className="rounded-2xl p-6 sm:p-8 text-center" style={{ background: VELVET, color: PAPER }} data-jornal-empty>
            <p className="text-2xl" style={PIXEL}>
              {JORNAL_NAME}
            </p>
            <p className="mt-3" style={{ color: MIST }}>
              {wanted && archive.length ? c.missing(wanted) : c.empty}
            </p>
            {wanted && archive.length > 0 && (
              <Link to="/jornal" className={`${navButton} mt-5 mx-auto`} style={{ color: PAPER }}>
                {c.latest}
              </Link>
            )}
          </div>
        </>
      ) : (
        <>
          <JornalEdition
            edition={edition}
            lang={lang}
            ticket={ticketView(me)}
            crossTicket={crossTicketView(me)}
            onTicketChange={refreshTicket}
            chip={chip && chip.seed >= 0 ? { ...chip, busy: chipBusy } : null}
            onChipClaim={() => void claimChip()}
            // 12/12/2026: a Previsão da Semana é uma seção da folha, só na edição
            // mais recente (é a previsão desta semana)
            week={edition.next ? undefined : <WeekForecast lang={lang} edition={edition.number} />}
          />

          {(edition.prev || edition.next) && (
            <nav className="mt-6 flex items-center justify-between gap-3" aria-label={c.archive}>
              {edition.prev ? (
                <Link to={`/jornal/${edition.prev}`} className={navButton} style={{ color: PAPER }} data-jornal-prev>
                  <ChevronLeft className="w-4 h-4" aria-hidden />
                  {c.prev}
                </Link>
              ) : (
                <span />
              )}
              {edition.next && (
                <Link to={`/jornal/${edition.next}`} className={navButton} style={{ color: PAPER }} data-jornal-next>
                  {c.next}
                  <ChevronRight className="w-4 h-4" aria-hidden />
                </Link>
              )}
            </nav>
          )}

          {archive.length > 1 && (
            <section className="mt-10" aria-label={c.archive}>
              <h2 className="text-xl" style={{ ...PIXEL, color: PAPER }}>
                {c.archive}
              </h2>
              <ul className="mt-3 grid gap-2" data-jornal-archive>
                {archive.map((item) => {
                  const here = item.number === edition.number;
                  return (
                    <li key={item.number}>
                      <Link
                        to={`/jornal/${item.number}`}
                        aria-current={here ? 'page' : undefined}
                        className="flex items-center gap-3 rounded-xl p-2.5 pr-3 border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
                        style={{ background: here ? 'rgba(243,234,211,0.08)' : VELVET, borderColor: here ? 'rgba(243,234,211,0.35)' : 'transparent' }}
                      >
                        {item.cross_work ? (
                          // a cruzada: os dois pôsteres, o segundo por cima e um pouco para o lado
                          <span className="relative w-[52px] h-14 shrink-0" aria-hidden data-jornal-archive-cross>
                            <span className="absolute left-0 top-0 w-10 h-14 overflow-hidden rounded" style={{ background: NIGHT }}>
                              {item.poster_path && <img src={`https://image.tmdb.org/t/p/w92${item.poster_path}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                            </span>
                            <span className="absolute left-3 top-0 w-10 h-14 overflow-hidden rounded" style={{ background: NIGHT, boxShadow: `-2px 0 0 ${NIGHT}` }}>
                              {item.cross_work.poster_path && <img src={`https://image.tmdb.org/t/p/w92${item.cross_work.poster_path}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                            </span>
                          </span>
                        ) : (
                          <span className="w-10 h-14 shrink-0 overflow-hidden rounded" style={{ background: NIGHT }} aria-hidden>
                            {item.poster_path && <img src={`https://image.tmdb.org/t/p/w92${item.poster_path}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs" style={{ color: MIST }}>
                            #{pad2(item.number)} · {shortDate(item.published_at, lang)}
                            {here ? ` · ${c.current}` : ''}
                            {item.spoiler && ' '}
                            {item.spoiler && (
                              <span className="ml-1 px-1.5 py-px rounded font-semibold" style={{ background: 'rgba(224,82,95,0.18)', color: '#FF9BA3' }}>
                                {c.spoiler}
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-[15px]" style={{ ...PIXEL, color: PAPER }}>
                            {item.headline}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
