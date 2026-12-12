import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ORACLE_BY_ID, PIXEL } from '../../lib/oracleTheme';
import { overlays } from '../../overlays';
import { ORACLES as EMAIL_ORACLES, clampScale, gifSlot, pad2, paragraphs } from '../../lib/transmissionEmail';
import {
  JORNAL_NAME,
  SECTION_META,
  crossTitle,
  linkHost,
  readingMinutes,
  sectionFilled,
  sectionHeading,
  splitRefs,
  type JornalSection,
  type RefMap,
  type TicketNoneReason,
  type TicketView,
} from '../../lib/jornalShared';
import { PERSONA_THRESHOLD } from '../../lib/persona';
import type { JornalEditionData } from '../../lib/jornal';
import HiddenChip, { type HiddenChipView } from './HiddenChip';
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
//
// 04/12/2026 (11h12), o Bruno: "Adicionar referencia de transmissão anterior,
// que quando citada de uma maneira específica a torna clicavel para acessar a
// transmissão referida e uma transmissão cruzada, que permite conectar duas
// obras em uma mesma transmissão".
//   • "Transmissão #01" no texto vira link para /jornal/1 quando a edição está
//     em refs (o banco diz quais: anteriores e já publicadas), sublinhado na
//     cor do oráculo, com a manchete no title;
//   • cruzada (cross_work): "Edição cruzada #02" no cabeçalho; as duas cenas
//     cortadas na diagonal, com a costura creme e o × no meio (cada metade
//     abre a sua obra); a linha das obras com o ×; e dois ingressos, um por
//     obra, cada um com o caso de quem lê (crossTicket).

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
    editionCross: (n: number) => `Edição cruzada #${pad2(n)}`,
    and: 'e',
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
    // a ficha escondida (07/12/2026): a dica embaixo do cabeçalho
    chipHint: {
      normal: 'Tem uma ficha do Poster Jackpot escondida nesta edição.',
      special: 'Tem uma ficha especial do Poster Jackpot escondida nesta edição.',
      claimed: 'Você achou a ficha escondida desta edição.',
    },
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
    editionCross: (n: number) => `Crossover issue #${pad2(n)}`,
    and: 'and',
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
    chipHint: {
      normal: "There's a Poster Jackpot chip hidden in this issue.",
      special: "There's a special Poster Jackpot chip hidden in this issue.",
      claimed: "You found this issue's hidden chip.",
    },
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

// as citações (04/12/2026): "Transmissão #01" vira link para a edição quando
// ela está em refs (anterior e já publicada); senão, fica texto
function withRefs(text: string, refs: RefMap | undefined, preview: boolean, key: string): ReactNode[] {
  if (!refs) return [text];
  return splitRefs(text).map((part, i) => {
    if (typeof part === 'string') return part;
    const headline = refs[part.ref];
    if (headline === undefined) return part.text;
    const title = `#${pad2(part.ref)}: ${headline}`;
    return preview ? (
      <span key={`${key}-${i}`} className="jn-ref" title={title} data-jornal-ref={part.ref}>
        {part.text}
      </span>
    ) : (
      <Link key={`${key}-${i}`} to={`/jornal/${part.ref}`} className="jn-ref inline min-h-0 min-w-0" title={title} data-jornal-ref={part.ref}>
        {part.text}
      </Link>
    );
  });
}

// *itálico* e **negrito**, como no e-mail; e as citações
function inline(text: string, refs?: RefMap, preview = false): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*\n]+?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*/g;
  let last = 0;
  let k = 0;
  const plain = (t: string) => {
    t.split('\n').forEach((line, j) => {
      if (j) out.push(<br key={`b${k++}`} />);
      out.push(...withRefs(line, refs, preview, `t${k++}`));
    });
  };
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) plain(text.slice(last, m.index));
    const key = k++;
    out.push(m[1] ? <strong key={key}>{withRefs(m[1], refs, preview, `s${key}`)}</strong> : <em key={key}>{withRefs(m[2], refs, preview, `e${key}`)}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) plain(text.slice(last));
  return out;
}

function longDate(iso: string | null, lang: 'pt' | 'en'): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  } catch {
    return '';
  }
}

// scale (04/12/2026): o GIF em 30 a 100% da coluna, centralizado
function Figure({ src, alt, caption, w, h, scale }: { src: string; alt: string; caption?: string | null; w?: number | null; h?: number | null; scale?: number | null }) {
  const pct = clampScale(scale);
  return (
    <figure className="my-7 mx-auto" style={pct < 100 ? { width: `${pct}%` } : undefined} data-jornal-gif-scale={pct}>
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

function Section({ s, lang, wide, rule, refs, preview, chip }: { s: JornalSection; lang: 'pt' | 'en'; wide: boolean; rule: string; refs?: RefMap; preview: boolean; chip?: ReactNode }) {
  const c = COPY[lang];
  const paras = paragraphs(s.body || '');
  const body = paras.length ? (
    <div className="jn-body" style={{ color: INK }}>
      {paras.map((p, i) => (
        <p key={i}>{inline(p, refs, preview)}</p>
      ))}
    </div>
  ) : null;
  return (
    <article className={`relative py-7 ${wide ? 'jn-sec-wide' : ''} ${rule}`} data-jornal-section={s.kind}>
      <Chip kind={s.kind} lang={lang} />
      {chip}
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

type TicketCopy = (typeof COPY)[keyof typeof COPY]['ticket'];

// Um ingresso: o pôster, o rótulo, o número, a linha de baixo e o botão do
// caso de quem lê. Na cruzada (04/12/2026) são dois, um por obra.
function TicketCard({
  ticket,
  name,
  media,
  poster,
  small,
  tc,
  preview,
  which,
  onOpen,
}: {
  ticket: TicketView;
  name: string | null;
  media: 'movie' | 'tv' | null;
  poster: string | null;
  small: boolean;
  tc: TicketCopy;
  preview: boolean;
  which: 'main' | 'cross';
  onOpen: (focus?: 'review') => void;
}) {
  const card: { label: string; value: number | null; sub: string | null; cta: string; focus?: 'review' } =
    ticket.kind === 'predict'
      ? { label: tc.predict, value: ticket.predicted, sub: ticket.listed ? tc.listed : null, cta: tc.open(name) }
      : ticket.kind === 'review'
        ? { label: tc.review, value: ticket.rating, sub: tc.reviewSub, cta: tc.reviewCta, focus: 'review' }
        : ticket.kind === 'done'
          ? { label: tc.done, value: ticket.rating, sub: tc.doneSub, cta: tc.doneCta, focus: 'review' }
          : ticket.kind === 'none'
            ? { label: tc.none[ticket.reason], value: null, sub: tc.noneSub[ticket.reason], cta: tc.open(name) }
            : { label: tc.loading(media === 'tv'), value: null, sub: null, cta: tc.open(name) };
  return (
    <div className="flex gap-4 min-w-0" data-jornal-work={which}>
      {poster && <img src={`${TMDB}/w185${poster}`} alt="" width={small ? 72 : 84} className={`${small ? 'w-[72px]' : 'w-[84px]'} h-auto self-start`} loading="lazy" />}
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
          onClick={() => onOpen(card.focus)}
          disabled={preview}
          className="mt-4 inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl text-sm font-bold text-white disabled:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
          style={{ background: 'linear-gradient(90deg,#7C3AED,#C026D3)' }}
          data-jornal-cta
        >
          {card.cta}
        </button>
      </div>
    </div>
  );
}

export default function JornalEdition({
  edition: e,
  lang,
  preview = false,
  ticket = { kind: 'loading' },
  crossTicket = { kind: 'loading' },
  onTicketChange,
  chip = null,
  onChipClaim,
  week,
}: {
  edition: JornalEditionView;
  lang: 'pt' | 'en';
  preview?: boolean;
  // o ingresso de quem lê (a página lê get_jornal_me; a prévia escolhe um caso)
  ticket?: TicketView;
  // o da segunda obra, na transmissão cruzada
  crossTicket?: TicketView;
  // chamado quando o menu da obra, aberto pelo ingresso, fecha: a pessoa pode
  // ter dado nota ou escrito a resenha, e o ingresso é lido de novo
  onTicketChange?: () => void;
  // a ficha escondida (07/12/2026): só na página do jornal, nunca na prévia
  chip?: HiddenChipView | null;
  onChipClaim?: () => void;
  // 12/12/2026 (Bruno: a previsão "deve ser acoplado na estrutura do jornal"):
  // a Previsão da Semana entra como a última seção da folha, depois da matéria
  // e das seções da edição. Só a página manda (na edição mais recente); a
  // prévia do Diretor não tem.
  week?: ReactNode;
}) {
  const c = COPY[lang];
  const sections = (e.sections ?? []).filter(sectionFilled);
  const paras = paragraphs(e.body || '');
  const slot = e.gif_url ? gifSlot(e.gif_after, paras.length) : null;
  const minutes = readingMinutes([e.headline, e.preview, e.body, ...sections.flatMap((s) => [s.title, s.body, s.person_name])]);
  const oracle = ORACLE_BY_ID[e.oracle] ?? ORACLE_BY_ID.bogart;
  const role = EMAIL_ORACLES[e.oracle]?.role ?? '';
  const mediaOf = (m: 'movie' | 'tv' | null | undefined) => (m === 'tv' ? c.tv : m === 'movie' ? c.movie : '');
  const media = mediaOf(e.media_type);
  const titleLine = [e.title_name, e.title_year].filter(Boolean).join(' · ');
  const date = longDate(e.published_at, lang);
  const spoiler = !!e.spoiler;
  // a cruzada (04/12/2026): a segunda obra
  const x = e.cross_work && e.cross_work.tmdb_id ? e.cross_work : null;
  const xTitleLine = x ? [x.title_name, x.title_year].filter(Boolean).join(' · ') : '';
  const names = x ? crossTitle(e.title_name, x.title_name) : e.title_name;
  const spoilerNames = x ? [e.title_name, x.title_name].filter(Boolean).join(` ${c.and} `) : e.title_name;
  const editionLabel = x ? c.editionCross(e.number) : c.edition(e.number);
  // as citações que viram link (o banco manda só as anteriores já publicadas)
  const refs: RefMap | undefined = e.refs?.length ? Object.fromEntries(e.refs.map((r) => [r.number, r.headline])) : undefined;

  // o menu da obra; 'review' abre já nas resenhas (escrever ou ver a sua)
  const openWork = (which: 'main' | 'cross', focus?: 'review') => {
    if (preview) return;
    const id = which === 'cross' ? x?.tmdb_id : e.tmdb_id;
    const mediaType = which === 'cross' ? x?.media_type : e.media_type;
    if (!id || !mediaType) return;
    overlays.open('title', { id, mediaType, focus, onClose: onTicketChange });
  };

  const tc = c.ticket;
  // as cenas da cruzada: o fundo de cada obra (sem fundo, o pôster)
  const aSrc = e.backdrop_path ? `${TMDB}/w1280${e.backdrop_path}` : e.poster_path ? `${TMDB}/w780${e.poster_path}` : null;
  const bSrc = x?.backdrop_path ? `${TMDB}/w1280${x.backdrop_path}` : x?.poster_path ? `${TMDB}/w780${x.poster_path}` : null;
  const crossHero = !!x && !!(aSrc || bSrc);
  // o filtro de cor da cena (04/12/2026): rosa, roxo ou dourado
  const tintClass = e.hero_tint ? ` jn-tint jn-tint-${e.hero_tint}` : '';

  // A ficha escondida (07/12/2026): os lugares que esta edição tem e, pela
  // semente que vem do banco, o esconderijo dela. Mesma edição, mesmo lugar,
  // em toda leitura; outra edição, outro lugar (o fim de um parágrafo, a cena,
  // o cabeçalho, a assinatura, o ingresso, uma seção, o rodapé…).
  const heroShown = crossHero || !!e.backdrop_path;
  const spots: string[] = ['masthead', 'edition', 'headline', 'rule', 'signature', 'ticket', 'footer'];
  if (heroShown) spots.push('hero');
  if (sections.length > 0) spots.push('index');
  paras.forEach((_, i) => spots.push(`p${i}`));
  sections.forEach((_, i) => spots.push(`s${i}`));
  const chipSpot = !preview && chip ? spots[chip.seed % spots.length] : null;
  const chipAt = (key: string): ReactNode =>
    chipSpot === key && chip ? <HiddenChip chip={chip} spot={key} lang={lang} onClaim={onChipClaim} /> : null;
  // no tracejado, a ficha fica num ponto da largura que também vem da semente
  const ruleLeft = chip ? 8 + (Math.floor(chip.seed / 7) % 84) : 50;

  return (
    <div className="jn-sheet-wrap">
      <article className="jn-sheet" aria-label={`${JORNAL_NAME}, ${editionLabel}`} data-jornal-edition={e.number} data-jornal-cross={x ? `${x.media_type}:${x.tmdb_id}` : undefined}>
        {/* ---------- o cabeçalho de jornal ---------- */}
        <header className="relative text-center">
          {chipAt('masthead')}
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
            <span className="font-semibold">{editionLabel}</span>
            <span aria-hidden> · </span>
            <span>{c.minutes(minutes)}</span>
            <span className="jn-date-day">
              <span className="jn-date-sep" aria-hidden>
                {' '}
                ·{' '}
              </span>
              {date ? date.charAt(0).toUpperCase() + date.slice(1) : c.draft}
            </span>
            {chipAt('edition')}
          </p>
          <div className="jn-rule" aria-hidden />
          {chipSpot && chip && (
            <p className={`jn-chip-hint ${chip.claimed ? 'is-claimed' : ''}`} data-jornal-chip-hint>
              {chip.claimed ? c.chipHint.claimed : chip.kind === 'special' ? c.chipHint.special : c.chipHint.normal}
            </p>
          )}
        </header>

        {/* ---------- a matéria principal: a resenha ---------- */}
        <section className="mt-6" aria-label={c.review}>
          {crossHero ? (
            // as duas cenas cortadas na diagonal; cada metade abre a sua obra
            <div className="relative">
              <div className="jn-frame">
                <div className={`jn-cross${tintClass}`} data-jornal-tint={e.hero_tint ?? undefined}>
                  <button type="button" onClick={() => openWork('main')} disabled={preview} tabIndex={preview ? -1 : 0} className="jn-cross-a" aria-label={e.title_name ?? ''}>
                    {aSrc && <img src={aSrc} alt="" loading="lazy" />}
                  </button>
                  <button type="button" onClick={() => openWork('cross')} disabled={preview} tabIndex={preview ? -1 : 0} className="jn-cross-b" aria-label={x?.title_name ?? ''}>
                    {bSrc && <img src={bSrc} alt="" loading="lazy" />}
                  </button>
                  <svg className="jn-cross-seam" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                    <line x1="57" y1="0" x2="43" y2="100" />
                  </svg>
                  <span className="jn-cross-x" aria-hidden>
                    ×
                  </span>
                </div>
              </div>
              {spoiler && <SpoilerStamp text={c.stamp} floating />}
              {chipAt('hero')}
            </div>
          ) : (
            e.backdrop_path && (
              <div className="relative">
                <button type="button" onClick={() => openWork('main')} disabled={preview} className="block w-full min-h-0 p-0 text-left" aria-label={e.title_name ?? ''} tabIndex={preview ? -1 : 0}>
                  <span className="jn-frame block">
                    <span className={`block relative${tintClass}`} data-jornal-tint={e.hero_tint ?? undefined}>
                      <img src={`${TMDB}/w1280${e.backdrop_path}`} alt="" loading="lazy" className="block w-full h-auto aspect-video object-cover" />
                    </span>
                  </span>
                </button>
                {spoiler && <SpoilerStamp text={c.stamp} floating />}
                {chipAt('hero')}
              </div>
            )
          )}
          {spoiler && !crossHero && !e.backdrop_path && <SpoilerStamp text={c.stamp} floating={false} />}
          {media && (
            <p className="mt-5 text-sm flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: MUTED }} data-jornal-works>
              <span className="inline-block w-2 h-2" style={{ background: '#D8443B' }} aria-hidden />
              <span>
                {media}
                {titleLine ? `: ${titleLine}` : ''}
              </span>
              {x && (
                <>
                  <span className="font-bold" style={{ ...PIXEL, color: INK }} aria-hidden>
                    ×
                  </span>
                  <span className="sr-only">{c.and}</span>
                  <span>
                    {mediaOf(x.media_type)}
                    {xTitleLine ? `: ${xTitleLine}` : ''}
                  </span>
                </>
              )}
              {spoiler && (
                <span className="font-semibold" style={{ color: '#A3241B' }}>
                  <span aria-hidden>· </span>
                  {c.spoilers}
                  <span className="sr-only"> ({c.spoilersOf(spoilerNames)})</span>
                </span>
              )}
            </p>
          )}
          {spoiler && !media && <p className="sr-only">{c.spoilersOf(spoilerNames)}</p>}
          <h1 className="jn-headline mt-2 leading-[1.05]" style={{ ...PIXEL, color: INK }}>
            {e.headline}
            {chipAt('headline')}
          </h1>
          {e.preview && (
            <p className="mt-3 text-[19px] sm:text-xl italic leading-snug" style={{ fontFamily: 'Georgia, serif', color: MUTED }}>
              {e.preview}
            </p>
          )}

          {sections.length > 0 && (
            <nav className="relative mt-6 px-4 py-3.5" style={{ background: 'rgba(27,20,51,0.06)', boxShadow: `inset 3px 0 0 ${INK}` }} aria-label={c.inThis} data-jornal-index>
              {chipAt('index')}
              <p className="text-[15px]" style={{ ...PIXEL, color: INK }}>
                {c.inThis}
              </p>
              <ul className="mt-1.5 grid gap-0.5 text-[15px]" style={{ color: INK }}>
                <li>
                  <span aria-hidden>🎬</span> {c.review}
                  {names ? `: ${names}` : ''}
                </li>
                {sections.map((s) => (
                  <li key={s.id}>
                    <span aria-hidden>{SECTION_META[s.kind].emoji}</span> {sectionHeading(s) || (lang === 'pt' ? SECTION_META[s.kind].pt : SECTION_META[s.kind].en)}
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className="relative">
            <div className="jn-rule-dash mt-7 mb-7" aria-hidden />
            {chipSpot === 'rule' && (
              <span className="jn-chip-rule" style={{ left: `${ruleLeft}%` }}>
                {chipAt('rule')}
              </span>
            )}
          </div>

          <div className="jn-body" style={{ color: INK, ['--jn-cap' as string]: ORACLE_INK[e.oracle] ?? INK }}>
            {paras.map((p, i) => (
              <Fragment key={i}>
                <p className={i === 0 ? 'jn-dropcap' : undefined}>
                  {inline(p, refs, preview)}
                  {chipAt(`p${i}`)}
                </p>
                {slot === i + 1 && e.gif_url && (
                  <Figure src={e.gif_url} alt={e.gif_caption || (e.title_name ? `Uma cena de ${e.title_name}` : '')} caption={e.gif_caption} w={e.gif_width} h={e.gif_height} scale={e.gif_scale} />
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
            {chipSpot === 'signature' && <span className="ml-auto">{chipAt('signature')}</span>}
          </div>

          {/* a previsão, num ingresso escuro sobre o papel (na cruzada, um por obra) */}
          <div className="relative mt-8 p-[6px]" style={{ background: INK }}>
            {chipAt('ticket')}
            <div className="p-4 sm:p-5" style={{ background: '#2B1A4A', outline: '2px dashed #8C82A8', outlineOffset: '-8px' }}>
              {x ? (
                <div className="jn-tickets">
                  <TicketCard ticket={ticket} name={e.title_name} media={e.media_type} poster={e.poster_path} small tc={tc} preview={preview} which="main" onOpen={(f) => openWork('main', f)} />
                  <div className="jn-tickets-x" aria-hidden>
                    <span>×</span>
                  </div>
                  <TicketCard ticket={crossTicket} name={x.title_name} media={x.media_type} poster={x.poster_path} small tc={tc} preview={preview} which="cross" onOpen={(f) => openWork('cross', f)} />
                </div>
              ) : (
                <TicketCard ticket={ticket} name={e.title_name} media={e.media_type} poster={e.poster_path} small={false} tc={tc} preview={preview} which="main" onOpen={(f) => openWork('main', f)} />
              )}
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
                  refs={refs}
                  preview={preview}
                  chip={chipAt(`s${i}`)}
                />
              ))}
            </div>
          </>
        )}

        {week}

        <div className="jn-rule mt-6" aria-hidden />
        <p className="pt-3 text-center text-xs" style={{ color: MUTED }}>
          {JORNAL_NAME} · CineOracle
          {e.backdrop_path || e.poster_path || x ? ' · TMDB' : ''}
          {chipAt('footer')}
        </p>
      </article>
    </div>
  );
}
