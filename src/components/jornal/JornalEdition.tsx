import { Fragment, type ReactNode } from 'react';
import { ORACLE_BY_ID, PIXEL } from '../../lib/oracleTheme';
import { overlays } from '../../overlays';
import { ORACLES as EMAIL_ORACLES, gifSlot, pad2, paragraphs } from '../../lib/transmissionEmail';
import { JORNAL_NAME, SECTION_META, linkHost, readingMinutes, sectionFilled, sectionHeading, type JornalSection, type TicketNoneReason, type TicketView } from '../../lib/jornalShared';
import { PERSONA_THRESHOLD } from '../../lib/persona';
import type { JornalEditionData } from '../../lib/jornal';
import '../../styles/jornal.css';

// Uma edição do jornal dos oráculos, como folha de jornal (03/12/2026).
//
// Pedido do Bruno (13h25): "vamos fazer quase como o jornalzinho [...] com as
// notícias do club penguin [...] algo inspirado no estilo do jornal The News".
// Daí: o papel creme com o cabeçalho de jornal (o nome em pixel, as réguas, a
// data, o número e o tempo de leitura), o "Nesta edição" do The News, a
// matéria principal (a resenha) com a capitular em pixel na cor do oráculo, e
// as seções embaixo, cada uma com o seu selo de emoji.
//
// A mesma folha serve à página /jornal e à prévia "No site" do editor do
// Diretor (preview: os toques não abrem nada).
//
// 03/12/2026 (15h24), mais dois pedidos do Bruno: o carimbo de spoiler ("um
// carimbo de "spoiler" ativável se a edição for comprometedora em relação a
// obra") e o ingresso de cada um ("No jornal do site, vamos adaptar para ja
// entregar a nota prevista para o usuário, ou caso o usuário ja tenha visto
// adaptar a pergunta e o botão para ele escrever uma resenha, e caso ele ja
// tenha feito os dois adaptar também, e caso não tenha previsão de nota
// adaptar também"). O ingresso chega pronto de quem desenha a folha (a página
// lê get_jornal_me; a prévia do Diretor escolhe um dos casos); ver ticketView
// em lib/jornalShared.ts.

const INK = '#1B1433';
const MUTED = '#5E5577';
const TMDB = 'https://image.tmdb.org/t/p';
// as cores dos oráculos escurecidas para ler no papel (a capitular, o aro)
const ORACLE_INK: Record<string, string> = { bogart: '#3F7A2A', fincher: '#B04E1C', cypher: '#86700F' };
// os selos das seções no papel: fundo claro e letra escura da mesma cor
const CHIP: Record<string, { bg: string; fg: string }> = {
  news: { bg: '#D5EAF6', fg: '#164A6E' },
  tribute: { bg: '#F4E1B0', fg: '#6B450A' },
  note: { bg: '#E4DAF7', fg: '#4A2F8A' },
};

export type JornalEditionView = Omit<JornalEditionData, 'prev' | 'next'> & { prev?: number | null; next?: number | null };

const COPY = {
  pt: {
    edition: (n: number) => `Edição #${pad2(n)}`,
    minutes: (m: number) => `${m} min de leitura`,
    inThis: 'Nesta edição',
    review: 'A resenha',
    by: (name: string) => `Transmitido por ${name}`,
    movie: 'Filme',
    tv: 'Série',
    source: 'Fonte',
    draft: 'Prévia',
    stamp: 'Spoiler',
    spoilers: 'contém spoilers',
    spoilersOf: (name: string | null) => (name ? `Esta edição contém spoilers de ${name}.` : 'Esta edição contém spoilers.'),
    ticket: {
      loading: (tv: boolean) => (tv ? 'Qual nota o Oráculo prevê para você nessa série?' : 'Qual nota o Oráculo prevê para você nesse filme?'),
      predict: 'O Oráculo prevê para você',
      listed: 'Está na sua Watchlist.',
      open: (name: string | null) => (name ? `Abrir ${name}` : 'Abrir a obra'),
      outOf: 'de 10',
      review: 'Você já viu e deu',
      reviewSub: 'Agora conte o porquê numa resenha.',
      reviewCta: 'Escrever minha resenha',
      done: 'Sua nota',
      doneSub: 'Nota dada e resenha escrita. O Oráculo anotou tudo.',
      doneCta: 'Ver minha resenha',
      none: {
        no_persona: 'O Oráculo ainda está conhecendo você',
        few_votes: 'Sem previsão para esta obra',
        outside_series: 'Sem previsão para esta série',
        other: 'Sem previsão agora',
      } as Record<TicketNoneReason, string>,
      noneSub: {
        no_persona: `A previsão chega com a sua Persona, depois de ${PERSONA_THRESHOLD} títulos das prateleiras avaliados.`,
        few_votes: 'Ela ainda tem poucos votos para o Oráculo prever.',
        outside_series: 'O Oráculo prevê as séries das prateleiras dele, e esta ainda não está lá.',
        other: 'O Oráculo não conseguiu prever agora. Tente de novo mais tarde.',
      } as Record<TicketNoneReason, string>,
    },
  },
  en: {
    edition: (n: number) => `Issue #${pad2(n)}`,
    minutes: (m: number) => `${m} min read`,
    inThis: 'In this issue',
    review: 'The review',
    by: (name: string) => `Broadcast by ${name}`,
    movie: 'Film',
    tv: 'Series',
    source: 'Source',
    draft: 'Preview',
    stamp: 'Spoiler',
    spoilers: 'contains spoilers',
    spoilersOf: (name: string | null) => (name ? `This issue contains spoilers for ${name}.` : 'This issue contains spoilers.'),
    ticket: {
      loading: (tv: boolean) => (tv ? 'What rating does the Oracle predict for you on this series?' : 'What rating does the Oracle predict for you on this film?'),
      predict: 'The Oracle predicts for you',
      listed: "It's on your Watchlist.",
      open: (name: string | null) => (name ? `Open ${name}` : 'Open the title'),
      outOf: 'out of 10',
      review: "You've seen it and gave it",
      reviewSub: 'Now tell everyone why in a review.',
      reviewCta: 'Write my review',
      done: 'Your rating',
      doneSub: 'Rated and reviewed. The Oracle took note of it all.',
      doneCta: 'See my review',
      none: {
        no_persona: 'The Oracle is still getting to know you',
        few_votes: 'No prediction for this title',
        outside_series: 'No prediction for this series',
        other: 'No prediction right now',
      } as Record<TicketNoneReason, string>,
      noneSub: {
        no_persona: `Predictions arrive with your Persona, after ${PERSONA_THRESHOLD} shelf titles rated.`,
        few_votes: 'It still has too few votes for the Oracle to predict.',
        outside_series: "The Oracle predicts the series on its shelves, and this one isn't there yet.",
        other: "The Oracle couldn't predict right now. Try again later.",
      } as Record<TicketNoneReason, string>,
    },
  },
};

// *itálico* e **negrito**, como no e-mail
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*\n]+?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] ? <strong key={k++}>{m[1]}</strong> : <em key={k++}>{m[2]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  const result: ReactNode[] = [];
  out.forEach((part, i) => {
    if (typeof part !== 'string') {
      result.push(part);
      return;
    }
    part.split('\n').forEach((line, j) => {
      if (j) result.push(<br key={`b${i}-${j}`} />);
      result.push(line);
    });
  });
  return result;
}

function longDate(iso: string | null, lang: 'pt' | 'en'): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  } catch {
    return '';
  }
}

function Figure({ src, alt, caption, w, h }: { src: string; alt: string; caption?: string | null; w?: number | null; h?: number | null }) {
  return (
    <figure className="my-7">
      <div className="jn-frame">
        <img src={src} alt={alt} width={w ?? undefined} height={h ?? undefined} loading="lazy" referrerPolicy="no-referrer" />
      </div>
      {caption && (
        <figcaption className="mt-2.5 text-sm italic" style={{ fontFamily: 'Georgia, serif', color: MUTED }}>
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

function Chip({ kind, lang }: { kind: JornalSection['kind']; lang: 'pt' | 'en' }) {
  const meta = SECTION_META[kind];
  const chip = CHIP[kind];
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[13px] leading-none" style={{ ...PIXEL, background: chip.bg, color: chip.fg }}>
      <span aria-hidden>{meta.emoji}</span>
      {lang === 'pt' ? meta.pt : meta.en}
    </span>
  );
}

function Section({ s, lang, wide, rule }: { s: JornalSection; lang: 'pt' | 'en'; wide: boolean; rule: string }) {
  const c = COPY[lang];
  const paras = paragraphs(s.body || '');
  const body = paras.length ? (
    <div className="jn-body" style={{ color: INK }}>
      {paras.map((p, i) => (
        <p key={i}>{inline(p)}</p>
      ))}
    </div>
  ) : null;
  return (
    <article className={`py-7 ${wide ? 'jn-sec-wide' : ''} ${rule}`} data-jornal-section={s.kind}>
      <Chip kind={s.kind} lang={lang} />
      {s.kind === 'tribute' ? (
        <>
          <div className="mt-4 flex items-start gap-4">
            {s.image_url && (
              <div className="jn-frame w-24 shrink-0">
                <img src={s.image_url} alt={s.person_name || ''} loading="lazy" referrerPolicy="no-referrer" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-[26px] leading-tight" style={{ ...PIXEL, color: INK }}>
                {s.person_name || s.title}
              </h3>
              {s.person_years && (
                <p className="mt-1 text-sm tabular-nums" style={{ color: MUTED }}>
                  {s.person_years}
                </p>
              )}
              {s.person_name && s.title && (
                <p className="mt-2 italic" style={{ fontFamily: 'Georgia, serif', color: MUTED }}>
                  {s.title}
                </p>
              )}
            </div>
          </div>
          {body && <div className="mt-5">{body}</div>}
        </>
      ) : (
        <>
          {s.title && (
            <h3 className="mt-4 text-[26px] leading-tight" style={{ ...PIXEL, color: INK }}>
              {s.title}
            </h3>
          )}
          {s.image_url && <Figure src={s.image_url} alt={s.caption || s.title || ''} caption={s.caption} w={s.image_w} h={s.image_h} />}
          {body && <div className={s.image_url ? '' : 'mt-4'}>{body}</div>}
          {s.link_url && (
            <p className="mt-4 text-sm" style={{ color: MUTED }}>
              {c.source}:{' '}
              <a href={s.link_url} target="_blank" rel="noopener noreferrer" className="inline min-h-0 min-w-0 font-semibold underline underline-offset-2" style={{ color: INK }}>
                {s.link_label || linkHost(s.link_url)}
              </a>
            </p>
          )}
        </>
      )}
    </article>
  );
}

// O carimbo: tinta vermelha no papel, torto como carimbo de verdade. É só
// enfeite (aria-hidden): quem diz "contém spoilers" em texto é a linha da obra.
function SpoilerStamp({ text, floating }: { text: string; floating: boolean }) {
  return (
    <span className={`jn-stamp ${floating ? 'jn-stamp-float' : 'mt-1 mb-2'}`} aria-hidden data-jornal-spoiler>
      {text}
    </span>
  );
}

// O número do ingresso: a nota (com "de 10" para quem lê com leitor de tela)
// ou o "?,?" do e-mail.
function TicketNumber({ value, outOf }: { value: number | null; outOf: string }) {
  const mono = { fontFamily: "'Courier Prime','Courier New',monospace" };
  if (value === null) {
    return (
      <p className="mt-2 text-[38px] leading-none font-bold" style={{ ...mono, color: '#FFFFFF' }} aria-hidden>
        ?,?
      </p>
    );
  }
  return (
    <p className="mt-2 leading-none tabular-nums" style={{ color: '#FFFFFF' }} data-jornal-ticket-number={value}>
      <span className="text-[44px] font-bold" style={mono}>
        {value}
      </span>{' '}
      <span className="text-[15px]" style={{ color: '#BDB4D6' }}>
        {outOf}
      </span>
    </p>
  );
}

export default function JornalEdition({
  edition: e,
  lang,
  preview = false,
  ticket = { kind: 'loading' },
  onTicketChange,
}: {
  edition: JornalEditionView;
  lang: 'pt' | 'en';
  preview?: boolean;
  // o ingresso de quem lê (a página lê get_jornal_me; a prévia escolhe um caso)
  ticket?: TicketView;
  // chamado quando o menu da obra, aberto pelo ingresso, fecha: a pessoa pode
  // ter dado nota ou escrito a resenha, e o ingresso é lido de novo
  onTicketChange?: () => void;
}) {
  const c = COPY[lang];
  const sections = (e.sections ?? []).filter(sectionFilled);
  const paras = paragraphs(e.body || '');
  const slot = e.gif_url ? gifSlot(e.gif_after, paras.length) : null;
  const minutes = readingMinutes([e.headline, e.preview, e.body, ...sections.flatMap((s) => [s.title, s.body, s.person_name])]);
  const oracle = ORACLE_BY_ID[e.oracle] ?? ORACLE_BY_ID.bogart;
  const role = EMAIL_ORACLES[e.oracle]?.role ?? '';
  const media = e.media_type === 'tv' ? c.tv : e.media_type === 'movie' ? c.movie : '';
  const titleLine = [e.title_name, e.title_year].filter(Boolean).join(' · ');
  const date = longDate(e.published_at, lang);
  const spoiler = !!e.spoiler;

  // o menu da obra; 'review' abre já nas resenhas (escrever ou ver a sua)
  const openWork = (focus?: 'review') => {
    if (preview || !e.media_type || !e.tmdb_id) return;
    overlays.open('title', { id: e.tmdb_id, mediaType: e.media_type, focus, onClose: onTicketChange });
  };

  // o ingresso: o rótulo, o número, a linha de baixo e o botão de cada caso
  const tc = c.ticket;
  const tv = e.media_type === 'tv';
  const card: { label: string; value: number | null; sub: string | null; cta: string; focus?: 'review' } =
    ticket.kind === 'predict'
      ? { label: tc.predict, value: ticket.predicted, sub: ticket.listed ? tc.listed : null, cta: tc.open(e.title_name) }
      : ticket.kind === 'review'
        ? { label: tc.review, value: ticket.rating, sub: tc.reviewSub, cta: tc.reviewCta, focus: 'review' }
        : ticket.kind === 'done'
          ? { label: tc.done, value: ticket.rating, sub: tc.doneSub, cta: tc.doneCta, focus: 'review' }
          : ticket.kind === 'none'
            ? { label: tc.none[ticket.reason], value: null, sub: tc.noneSub[ticket.reason], cta: tc.open(e.title_name) }
            : { label: tc.loading(tv), value: null, sub: null, cta: tc.open(e.title_name) };

  return (
    <div className="jn-sheet-wrap">
      <article className="jn-sheet" aria-label={`${JORNAL_NAME}, ${c.edition(e.number)}`} data-jornal-edition={e.number}>
        {/* ---------- o cabeçalho de jornal ---------- */}
        <header className="text-center">
          <div className="flex items-center justify-center gap-1.5" aria-hidden>
            {(['bogart', 'fincher', 'cypher'] as const).map((id) => (
              <img key={id} src={ORACLE_BY_ID[id].avatar} alt="" width={30} height={30} className="w-[30px] h-[30px] rounded-full" style={{ boxShadow: `0 0 0 2px ${INK}` }} />
            ))}
          </div>
          <p className="jn-masthead mt-3 leading-[0.95]" style={{ ...PIXEL, color: INK }}>
            {JORNAL_NAME}
          </p>
          <div className="jn-rule-double mt-4" aria-hidden />
          {/* no celular, em duas linhas: o número e o tempo; embaixo, a data */}
          <p className="py-2 text-[13px] leading-relaxed" style={{ color: INK }}>
            <span className="font-semibold">{c.edition(e.number)}</span>
            <span aria-hidden> · </span>
            <span>{c.minutes(minutes)}</span>
            <span className="jn-date-day">
              <span className="jn-date-sep" aria-hidden>
                {' '}
                ·{' '}
              </span>
              {date ? date.charAt(0).toUpperCase() + date.slice(1) : c.draft}
            </span>
          </p>
          <div className="jn-rule" aria-hidden />
        </header>

        {/* ---------- a matéria principal: a resenha ---------- */}
        <section className="mt-6" aria-label={c.review}>
          {e.backdrop_path && (
            <div className="relative">
              <button type="button" onClick={() => openWork()} disabled={preview} className="block w-full min-h-0 p-0 text-left" aria-label={e.title_name ?? ''} tabIndex={preview ? -1 : 0}>
                <span className="jn-frame block">
                  <img src={`${TMDB}/w1280${e.backdrop_path}`} alt="" loading="lazy" className="block w-full h-auto aspect-video object-cover" />
                </span>
              </button>
              {spoiler && <SpoilerStamp text={c.stamp} floating />}
            </div>
          )}
          {spoiler && !e.backdrop_path && <SpoilerStamp text={c.stamp} floating={false} />}
          {media && (
            <p className="mt-5 text-sm flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: MUTED }}>
              <span className="inline-block w-2 h-2" style={{ background: '#D8443B' }} aria-hidden />
              <span>
                {media}
                {titleLine ? `: ${titleLine}` : ''}
              </span>
              {spoiler && (
                <span className="font-semibold" style={{ color: '#A3241B' }}>
                  <span aria-hidden>· </span>
                  {c.spoilers}
                  <span className="sr-only"> ({c.spoilersOf(e.title_name)})</span>
                </span>
              )}
            </p>
          )}
          {spoiler && !media && <p className="sr-only">{c.spoilersOf(e.title_name)}</p>}
          <h1 className="jn-headline mt-2 leading-[1.05]" style={{ ...PIXEL, color: INK }}>
            {e.headline}
          </h1>
          {e.preview && (
            <p className="mt-3 text-[19px] sm:text-xl italic leading-snug" style={{ fontFamily: 'Georgia, serif', color: MUTED }}>
              {e.preview}
            </p>
          )}

          {sections.length > 0 && (
            <nav className="mt-6 px-4 py-3.5" style={{ background: 'rgba(27,20,51,0.06)', boxShadow: `inset 3px 0 0 ${INK}` }} aria-label={c.inThis} data-jornal-index>
              <p className="text-[15px]" style={{ ...PIXEL, color: INK }}>
                {c.inThis}
              </p>
              <ul className="mt-1.5 grid gap-0.5 text-[15px]" style={{ color: INK }}>
                <li>
                  <span aria-hidden>🎬</span> {c.review}
                  {e.title_name ? `: ${e.title_name}` : ''}
                </li>
                {sections.map((s) => (
                  <li key={s.id}>
                    <span aria-hidden>{SECTION_META[s.kind].emoji}</span> {sectionHeading(s) || (lang === 'pt' ? SECTION_META[s.kind].pt : SECTION_META[s.kind].en)}
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className="jn-rule-dash mt-7 mb-7" aria-hidden />

          <div className="jn-body" style={{ color: INK, ['--jn-cap' as string]: ORACLE_INK[e.oracle] ?? INK }}>
            {paras.map((p, i) => (
              <Fragment key={i}>
                <p className={i === 0 ? 'jn-dropcap' : undefined}>{inline(p)}</p>
                {slot === i + 1 && e.gif_url && (
                  <Figure src={e.gif_url} alt={e.gif_caption || (e.title_name ? `Uma cena de ${e.title_name}` : '')} caption={e.gif_caption} w={e.gif_width} h={e.gif_height} />
                )}
              </Fragment>
            ))}
          </div>

          {/* quem transmite */}
          <div className="mt-8 flex items-center gap-3.5">
            <img src={oracle.avatar} alt="" width={52} height={52} className="w-[52px] h-[52px] rounded-full" style={{ boxShadow: `0 0 0 3px ${ORACLE_INK[e.oracle] ?? INK}` }} />
            <div>
              <p className="text-[17px]" style={{ ...PIXEL, color: INK }}>
                {c.by(oracle.name)}
              </p>
              <p className="text-[13px]" style={{ color: MUTED }}>
                {role}
              </p>
            </div>
          </div>

          {/* a previsão, num ingresso escuro sobre o papel */}
          <div className="mt-8 p-[6px]" style={{ background: INK }}>
            <div className="p-4 sm:p-5 flex gap-4" style={{ background: '#2B1A4A', outline: '2px dashed #8C82A8', outlineOffset: '-8px' }}>
              {e.poster_path && <img src={`${TMDB}/w185${e.poster_path}`} alt="" width={84} className="w-[84px] h-auto self-start" loading="lazy" />}
              <div className="min-w-0" aria-live="polite" data-jornal-ticket={ticket.kind === 'none' ? `none:${ticket.reason}` : ticket.kind}>
                <p className="text-[17px] leading-snug" style={{ fontFamily: 'Georgia, serif', color: '#F3EAD3' }}>
                  {card.label}
                </p>
                <TicketNumber value={card.value} outOf={tc.outOf} />
                {card.sub && (
                  <p className="mt-2 text-sm leading-snug" style={{ color: '#BDB4D6' }}>
                    {card.sub}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => openWork(card.focus)}
                  disabled={preview}
                  className="mt-4 inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl text-sm font-bold text-white disabled:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
                  style={{ background: 'linear-gradient(90deg,#7C3AED,#C026D3)' }}
                  data-jornal-cta
                >
                  {card.cta}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- as seções ---------- */}
        {sections.length > 0 && (
          <>
            <div className="jn-rule-double mt-10" aria-hidden />
            <div className="jn-sections">
              {sections.map((s, i) => (
                <Section
                  key={s.id}
                  s={s}
                  lang={lang}
                  wide={sections.length % 2 === 1 && i === sections.length - 1}
                  // um tracejado entre as seções: no celular entre todas; no computador, só da 2ª fileira em diante
                  rule={i === 0 ? '' : i === 1 ? 'jn-sec-rule-2' : 'jn-sec-rule'}
                />
              ))}
            </div>
          </>
        )}

        <div className="jn-rule mt-6" aria-hidden />
        <p className="pt-3 text-center text-xs" style={{ color: MUTED }}>
          {JORNAL_NAME} · CineOracle
          {e.backdrop_path || e.poster_path ? ' · TMDB' : ''}
        </p>
      </article>
    </div>
  );
}
