import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CalendarClock, Check, Film, Link2, Link2Off, Loader2, Monitor, Plus, Radio, RotateCw, Search, Send, Smartphone, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import DirectorMfaCard from './DirectorMfaCard';
import JornalSectionsEditor from './JornalSectionsEditor';
import JornalEdition from '../jornal/JornalEdition';
import { refNumbers, refToken, sectionFilled, type CrossWork, type JornalSection, type RefMap, type TicketView } from '../../lib/jornalShared';
import { BRASS, PANEL } from '../../lib/directorUi';
import { useDirector } from '../../contexts/DirectorContext';
import { NIGHT, PAPER, MIST, VELVET, FOCUS_RING } from '../../lib/oracleTheme';
import type { Lang } from '../../lib/directorTools';
import {
  EMAIL_CTA,
  ORACLES,
  defaultQuestion,
  gifSlot,
  pad2,
  paragraphs,
  renderTransmission,
  subjectOf,
  suggestOracle,
  HERO_TINTS,
  clampScale,
  type CrossContent,
  type TransmissionContent,
  type TransmissionOracle,
} from '../../lib/transmissionEmail';
import {
  cancelTransmission,
  discardTransmission,
  fetchTransmission,
  fetchTransmissions,
  gifBytes,
  gifFromLink,
  measureGif,
  saveTransmission,
  scheduleTransmission,
  searchWorks,
  sendTransmission,
  testTransmission,
  transmissionStatus,
  unscheduleTransmission,
  type HeroTint,
  type Transmission,
  type TransmissionCall,
  type TransmissionRow,
  type WorkHit,
} from '../../lib/transmissions';

// Transmissões dos Oráculos (03/12/2026), a aba nova do Correio.
//
// Pedido do Bruno (09h20): "uma review que vou fazer, estou pensando em uma
// data fixa talvez [...] Transmissões dos oráculos, dentro do módulo do e-mail
// na conta diretor, que dispara com um design personalizado para todos os
// usuários e é possível selecionar a obra cuja qual a transmissão se refere".
// E às 09h30: "as transmissões serão de obras variadas no futuro, não é para
// fazer um modulo personalizado para westworld, e sim para receber qualquer
// obra".
//
// A tela: a lista (rascunhos, agendadas, enviadas) e o editor de uma
// transmissão. No editor: a obra (busca no TMDB), a manchete (o assunto vira
// "Transmissão #NN: manchete"), a prévia (a linha que aparece ao lado do
// assunto na caixa de entrada), o texto, o oráculo que assina, a pergunta e o
// botão; à direita, o e-mail de verdade numa moldura (celular ou computador).
// Salva sozinho (rascunho). Enviar um teste vai para o e-mail da conta (ou
// outro). Mandar para todos ou agendar pede o código recente (15 minutos) e
// dois toques.

type Hour = { date: string; time: string };

const COPY = {
  pt: {
    lead: (n: number) =>
      `O jornal dos oráculos: uma edição por terça-feira, por e-mail e no site (o ícone do jornal na Home), para todas as contas com e-mail confirmado (hoje, ${n}). Sai pelo envio de listas do Resend, com o link de sair da lista.`,
    newOne: 'Nova transmissão',
    empty: 'Nenhuma transmissão ainda. A primeira vira a #01.',
    loadFail: 'Não consegui abrir as Transmissões.',
    retry: 'Tentar de novo',
    status: {
      draft: 'Rascunho',
      scheduled: 'Agendada',
      sent: 'Enviada',
      failed: 'Não saiu',
    } as Record<string, string>,
    noWork: 'sem obra',
    back: 'Voltar às transmissões',
    work: 'A obra',
    works: 'As obras (transmissão cruzada)',
    workPh: 'Buscar filme ou série…',
    crossAdd: 'Cruzar com outra obra',
    crossHint: 'Uma resenha que liga duas obras: o e-mail e o jornal mostram as duas lado a lado, e no site cada leitor vê a previsão de cada uma.',
    crossPh: 'Buscar a segunda obra…',
    crossRemove: 'Tirar',
    crossCancel: 'Cancelar',
    change: 'Trocar',
    movie: 'Filme',
    tv: 'Série',
    noResults: 'Nada encontrado.',
    headline: 'Manchete',
    headlinePh: 'Westworld não é mais ficção científica',
    subject: 'Assunto',
    preview: 'Prévia',
    previewHint: 'A linha que aparece ao lado do assunto na caixa de entrada.',
    body: 'Texto',
    bodyHint: 'Uma linha em branco separa os parágrafos. *itálico* e **negrito**. Para citar uma edição anterior, escreva Transmissão #01: vira link.',
    cite: 'Citar uma transmissão',
    citeNone: 'Ainda não há transmissão anterior enviada ou agendada para citar.',
    refOk: (n: number, h: string) => `${refToken(n)} vira link: ${h}`,
    refLater: (n: number) => `${refToken(n)} fica sem link: só dá para citar uma edição anterior a esta.`,
    refDraft: (n: number) => `${refToken(n)} fica sem link: ainda não saiu nem está agendada.`,
    refMissing: (n: number) => `${refToken(n)} fica sem link: essa edição não existe.`,
    oracle: 'Quem transmite',
    spoiler: 'Carimbo de spoiler',
    spoilerHint: 'Ligue se o texto conta o que acontece na obra. O carimbo sai no e-mail e no jornal do site.',
    seeAs: 'Ver como',
    ticketSample: { predict: 'Não viu', review: 'Já viu', done: 'Viu e resenhou', none: 'Sem previsão' },
    gif: 'GIF',
    gifOptional: 'opcional',
    gifPh: 'Link do GIF',
    gifAdd: 'Pôr',
    gifHint: 'Um só, de um momento marcante da obra. Do Giphy, serve o link da página; do Tenor, copie o endereço da imagem (termina em .gif).',
    gifBadLink: 'Esse link não é de um GIF. Use o link do Giphy ou o endereço da imagem (termina em .gif).',
    gifFail: 'Não consegui abrir esse GIF. Confira o link.',
    gifChecking: 'Abrindo o GIF…',
    gifWhere: 'Entra depois do',
    gifPara: (n: number) => `${n}º parágrafo`,
    gifNoText: 'Escreva o texto: o GIF entra entre os parágrafos.',
    gifCaption: 'Legenda',
    gifCaptionPh: 'Westworld, 1ª temporada',
    gifRemove: 'Tirar o GIF',
    gifSize: (w: number, h: number, weight: string | null) => `${w} × ${h}${weight ? ` · ${weight}` : ''}`,
    gifHeavy: 'Pesado: demora a abrir no celular. Se der, escolha uma versão menor do mesmo GIF.',
    gifScale: (n: number) => `Tamanho: ${n}% da largura do texto`,
    gifScaleSteps: { 50: 'Pequeno', 75: 'Médio', 100: 'Inteiro' } as Record<number, string>,
    tint: 'Filtro da cena',
    tintHint: 'Uma cor leve por cima da cena da obra, para diferenciar edições do mesmo título.',
    tints: { none: 'Sem filtro', rosa: 'Rosa', roxo: 'Roxo', dourado: 'Dourado' } as Record<string, string>,
    phone: 'Celular',
    desktop: 'Computador',
    previewTitle: 'Prévia',
    previewEmail: 'E-mail',
    previewSite: 'No site',
    onSite: 'Ver no site',
    scheduleThursday: 'O jornal sai às terças, às 6h30: a próxima terça livre já vem marcada.',
    saved: 'Salvo',
    saving: 'Salvando…',
    saveFail: 'Não salvou. Tente de novo.',
    discard: 'Jogar fora',
    discardConfirm: 'Tocar de novo para jogar fora',
    discarded: 'Rascunho jogado fora.',
    testTitle: 'Enviar um teste',
    testPh: 'Seu e-mail (vazio = o da conta)',
    test: 'Enviar teste',
    tested: (to: string) => `Teste enviado para ${to}.`,
    sendTitle: 'Para todos',
    sendNow: (n: number) => `Enviar agora para ${n} pessoas`,
    sendArmed: (n: number) => `Confirmar: enviar agora para ${n}`,
    schedule: 'Agendar',
    scheduleArmed: (when: string) => `Confirmar: sair em ${when}`,
    scheduleHint: 'Horário de Brasília. Fica guardada aqui e sai sozinha na hora; dá para editar até lá.',
    ownScheduled: (when: string, n: number) => `Sai sozinha em ${when} para ${n} pessoas. Até lá dá para editar: o que estiver salvo é o que sai.`,
    resendScheduled: (when: string) => `Agendada no Resend para ${when} (o jeito antigo). Em instantes ela vem para a agenda do CineOracle e fica editável.`,
    dispatching: 'Saindo agora. Daqui a pouco ela aparece como enviada.',
    moveDate: 'Mudar a data',
    moveArmed: (when: string) => `Confirmar: sair em ${when}`,
    moved: (when: string) => `Agora sai em ${when}.`,
    sent: (n: number) => `Enviada para ${n} pessoas.`,
    scheduled: (when: string) => `Agendada para ${when}.`,
    needCode: 'Mandar para todos pede o código do app digitado há menos de 15 minutos.',
    sentAt: (when: string, n: number | null) => `Enviada em ${when}${n ? ` para ${n} pessoas` : ''}.`,
    scheduledAt: (when: string, n: number | null) => `Sai em ${when}${n ? ` para ${n} pessoas` : ''}.`,
    cancel: 'Cancelar o agendamento',
    canceled: 'Agendamento cancelado. Voltou a ser rascunho.',
    newDate: 'Nova data',
    check: 'Conferir se já saiu',
    stillScheduled: 'Ainda agendada.',
    failed: (m: string) => `O Resend recusou: ${m}`,
    errors: {
      bad_cross: 'A segunda obra não foi aceita (precisa ser outra obra).',
      incomplete: 'Falta a obra, a manchete ou o texto.',
      no_unsubscribe: 'O e-mail ficou sem o link de sair da lista. Salve de novo.',
      locked: 'Esta transmissão já saiu ou está agendada.',
      bad_time: 'Escolha um horário daqui a pelo menos alguns minutos.',
      bad_to: 'Confira o e-mail do teste.',
      no_key: 'Falta a chave do Resend nos segredos das funções (ver a aba Entrada).',
      need_recent_code: 'Digite o código do app de novo (vale 15 minutos).',
      not_scheduled: 'Ela não está mais agendada.',
      bad_gif: 'O link do GIF não foi aceito.',
      bad_sections: 'Alguma seção ficou estranha. Confira e salve de novo.',
      bad_link: 'Um link de imagem ou de fonte não foi aceito (precisa começar com https://).',
      generic: 'Não deu certo. Tente de novo.',
    } as Record<string, string>,
  },
  en: {
    lead: (n: number) =>
      `The oracles' paper: one issue every Tuesday, by e-mail and on the site (the paper icon on Home), to every account with a confirmed e-mail (today, ${n}). Goes out through Resend's list sending, with the unsubscribe link.`,
    newOne: 'New transmission',
    empty: 'No transmissions yet. The first one becomes #01.',
    loadFail: "Couldn't open Transmissions.",
    retry: 'Try again',
    status: {
      draft: 'Draft',
      scheduled: 'Scheduled',
      sent: 'Sent',
      failed: 'Failed',
    } as Record<string, string>,
    noWork: 'no title',
    back: 'Back to transmissions',
    work: 'The title',
    works: 'The titles (crossover)',
    workPh: 'Search a film or series…',
    crossAdd: 'Cross with another title',
    crossHint: 'A review that links two titles: the email and the paper show both side by side, and on the site each reader sees the prediction for each one.',
    crossPh: 'Search the second title…',
    crossRemove: 'Remove',
    crossCancel: 'Cancel',
    change: 'Change',
    movie: 'Film',
    tv: 'Series',
    noResults: 'Nothing found.',
    headline: 'Headline',
    headlinePh: 'Westworld is no longer science fiction',
    subject: 'Subject',
    preview: 'Preview',
    previewHint: 'The line shown next to the subject in the inbox.',
    body: 'Text',
    bodyHint: 'A blank line separates paragraphs. *italic* and **bold**. To cite a past issue, write Transmissão #01: it becomes a link.',
    cite: 'Cite a transmission',
    citeNone: 'No past transmission sent or scheduled to cite yet.',
    refOk: (n: number, h: string) => `${refToken(n)} becomes a link: ${h}`,
    refLater: (n: number) => `${refToken(n)} stays plain: you can only cite an issue before this one.`,
    refDraft: (n: number) => `${refToken(n)} stays plain: it hasn't gone out and isn't scheduled.`,
    refMissing: (n: number) => `${refToken(n)} stays plain: that issue doesn't exist.`,
    oracle: 'Signed by',
    spoiler: 'Spoiler stamp',
    spoilerHint: 'Turn on if the text tells what happens in the title. The stamp shows in the email and in the paper on the site.',
    seeAs: 'See as',
    ticketSample: { predict: "Hasn't seen", review: 'Has seen', done: 'Seen + reviewed', none: 'No prediction' },
    gif: 'GIF',
    gifOptional: 'optional',
    gifPh: 'GIF link',
    gifAdd: 'Add',
    gifHint: 'Just one, from a memorable moment of the title. From Giphy, the page link works; from Tenor, copy the image address (ends in .gif).',
    gifBadLink: "That link isn't a GIF. Use the Giphy link or the image address (ends in .gif).",
    gifFail: "Couldn't open that GIF. Check the link.",
    gifChecking: 'Opening the GIF…',
    gifWhere: 'Goes after the',
    gifPara: (n: number) => `paragraph ${n}`,
    gifNoText: 'Write the text: the GIF goes between paragraphs.',
    gifCaption: 'Caption',
    gifCaptionPh: 'Westworld, season 1',
    gifRemove: 'Remove the GIF',
    gifSize: (w: number, h: number, weight: string | null) => `${w} × ${h}${weight ? ` · ${weight}` : ''}`,
    gifHeavy: 'Heavy: slow to open on phones. If you can, pick a smaller version of the same GIF.',
    gifScale: (n: number) => `Size: ${n}% of the text width`,
    gifScaleSteps: { 50: 'Small', 75: 'Medium', 100: 'Full' } as Record<number, string>,
    tint: 'Scene filter',
    tintHint: "A light color over the title's scene, to tell issues of the same title apart.",
    tints: { none: 'No filter', rosa: 'Pink', roxo: 'Purple', dourado: 'Gold' } as Record<string, string>,
    phone: 'Phone',
    desktop: 'Desktop',
    previewTitle: 'Preview',
    previewEmail: 'E-mail',
    previewSite: 'On the site',
    onSite: 'See on the site',
    scheduleThursday: 'The paper comes out on Tuesdays at 6:30: the next free Tuesday is already set.',
    saved: 'Saved',
    saving: 'Saving…',
    saveFail: "Didn't save. Try again.",
    discard: 'Discard',
    discardConfirm: 'Tap again to discard',
    discarded: 'Draft discarded.',
    testTitle: 'Send a test',
    testPh: 'Your e-mail (empty = the account one)',
    test: 'Send test',
    tested: (to: string) => `Test sent to ${to}.`,
    sendTitle: 'To everyone',
    sendNow: (n: number) => `Send now to ${n} people`,
    sendArmed: (n: number) => `Confirm: send now to ${n}`,
    schedule: 'Schedule',
    scheduleArmed: (when: string) => `Confirm: goes out ${when}`,
    scheduleHint: 'Brasília time. It stays here and goes out by itself on time; you can edit it until then.',
    ownScheduled: (when: string, n: number) => `Goes out by itself on ${when} to ${n} people. You can edit it until then: whatever is saved is what goes out.`,
    resendScheduled: (when: string) => `Scheduled in Resend for ${when} (the old way). It moves to the CineOracle schedule in a moment and becomes editable.`,
    dispatching: 'Going out now. It shows as sent in a moment.',
    moveDate: 'Change the date',
    moveArmed: (when: string) => `Confirm: goes out ${when}`,
    moved: (when: string) => `Now it goes out on ${when}.`,
    sent: (n: number) => `Sent to ${n} people.`,
    scheduled: (when: string) => `Scheduled for ${when}.`,
    needCode: 'Sending to everyone needs the app code typed in the last 15 minutes.',
    sentAt: (when: string, n: number | null) => `Sent on ${when}${n ? ` to ${n} people` : ''}.`,
    scheduledAt: (when: string, n: number | null) => `Goes out on ${when}${n ? ` to ${n} people` : ''}.`,
    cancel: 'Cancel the schedule',
    canceled: 'Schedule canceled. Back to draft.',
    newDate: 'New date',
    check: 'Check if it went out',
    stillScheduled: 'Still scheduled.',
    failed: (m: string) => `Resend refused: ${m}`,
    errors: {
      bad_cross: "The second title wasn't accepted (it must be a different title).",
      incomplete: 'The title, the headline or the text is missing.',
      no_unsubscribe: 'The e-mail lost its unsubscribe link. Save again.',
      locked: 'This transmission already went out or is scheduled.',
      bad_time: 'Pick a time at least a few minutes from now.',
      bad_to: 'Check the test e-mail.',
      no_key: 'The Resend key is missing from the function secrets (see the Inbox tab).',
      need_recent_code: 'Type the app code again (valid for 15 minutes).',
      not_scheduled: "It's no longer scheduled.",
      bad_gif: "The GIF link wasn't accepted.",
      bad_sections: 'A section looks off. Check it and save again.',
      bad_link: "An image or source link wasn't accepted (must start with https://).",
      generic: "Didn't work. Try again.",
    } as Record<string, string>,
  },
};

const ORACLE_IDS: TransmissionOracle[] = ['bogart', 'fincher', 'cypher'];
const ORACLE_AVATAR: Record<TransmissionOracle, string> = {
  bogart: '/oracles/bogart-v1.png',
  fincher: '/oracles/fincher-v1.png',
  cypher: '/oracles/cypher-v1.png',
};
const TMDB = 'https://image.tmdb.org/t/p';

interface Form {
  id: string | null;
  number: number;
  headline: string;
  preview: string;
  body: string;
  work: WorkHit | null;
  // a segunda obra da transmissão cruzada (04/12/2026)
  cross: WorkHit | null;
  oracle: TransmissionOracle;
  oracleTouched: boolean;
  // o carimbo de spoiler (03/12/2026)
  spoiler: boolean;
  // o GIF (03/12/2026): o endereço, depois de qual parágrafo, a legenda e o tamanho
  gifUrl: string | null;
  gifAfter: number | null;
  gifCaption: string;
  gifWidth: number | null;
  gifHeight: number | null;
  // 04/12/2026: o tamanho do GIF (30 a 100% da largura) e o filtro da cena
  gifScale: number;
  heroTint: HeroTint | null;
  // as seções do jornal (03/12/2026), depois da resenha
  sections: JornalSection[];
}

const emptyForm = (number: number): Form => ({
  id: null,
  number,
  headline: '',
  preview: '',
  body: '',
  work: null,
  cross: null,
  oracle: 'bogart',
  oracleTouched: false,
  spoiler: false,
  gifUrl: null,
  gifAfter: null,
  gifCaption: '',
  gifWidth: null,
  gifHeight: null,
  gifScale: 100,
  heroTint: null,
  sections: [],
});

function formFrom(t: Transmission): Form {
  const work: WorkHit | null =
    t.media_type && t.tmdb_id
      ? {
          id: t.tmdb_id,
          media: t.media_type,
          title: t.title_name ?? '',
          year: t.title_year,
          poster: t.poster_path,
          backdrop: t.backdrop_path,
          overview: '',
        }
      : null;
  const x = t.cross_work;
  const cross: WorkHit | null = x
    ? { id: x.tmdb_id, media: x.media_type, title: x.title_name ?? '', year: x.title_year, poster: x.poster_path, backdrop: x.backdrop_path, overview: '' }
    : null;
  return {
    id: t.id,
    number: t.number,
    headline: t.headline,
    preview: t.preview,
    body: t.body,
    work,
    cross,
    oracle: t.oracle,
    oracleTouched: true,
    spoiler: !!t.spoiler,
    gifUrl: t.gif_url ?? null,
    gifAfter: t.gif_after ?? null,
    gifCaption: t.gif_caption ?? '',
    gifWidth: t.gif_width ?? null,
    gifHeight: t.gif_height ?? null,
    gifScale: clampScale(t.gif_scale),
    heroTint: t.hero_tint ?? null,
    sections: Array.isArray(t.sections) ? t.sections : [],
  };
}

// a pergunta que o e-mail mostra (fixa; "nessa série" para série)
const renderedQuestion = (f: Form) => defaultQuestion(f.work?.media ?? null);

// Os casos do ingresso na prévia "No site" (03/12/2026): no site cada pessoa
// vê o seu; aqui o Diretor escolhe qual olhar (números de exemplo).
const TICKET_SAMPLES: Record<'predict' | 'review' | 'done' | 'none', TicketView> = {
  predict: { kind: 'predict', predicted: 8, listed: false },
  review: { kind: 'review', rating: 9 },
  done: { kind: 'done', rating: 9 },
  none: { kind: 'none', reason: 'no_persona' },
};
type TicketSample = keyof typeof TICKET_SAMPLES;

// a segunda obra para o banco e para o e-mail
const crossWorkOf = (w: WorkHit | null): CrossWork | null =>
  w ? { media_type: w.media, tmdb_id: w.id, title_name: w.title || null, title_year: w.year, poster_path: w.poster, backdrop_path: w.backdrop } : null;
const crossContentOf = (w: WorkHit | null): CrossContent | null =>
  w ? { mediaType: w.media, tmdbId: w.id, titleName: w.title || null, titleYear: w.year, posterPath: w.poster, backdropPath: w.backdrop } : null;

// As edições que esta pode citar com link (04/12/2026): as anteriores já
// enviadas ou agendadas (agendada sai antes desta, que tem número maior).
function refMapOf(items: TransmissionRow[] | null, number: number): RefMap {
  const map: RefMap = {};
  for (const it of items ?? []) {
    if (it.number > 0 && it.number < number && (it.status === 'sent' || it.status === 'scheduled')) map[it.number] = it.headline;
  }
  return map;
}

const contentOf = (f: Form, refs: RefMap): TransmissionContent => ({
  number: f.number,
  headline: f.headline,
  preview: f.preview,
  body: f.body,
  mediaType: f.work?.media ?? null,
  tmdbId: f.work?.id ?? null,
  titleName: f.work?.title ?? null,
  titleYear: f.work?.year ?? null,
  posterPath: f.work?.poster ?? null,
  backdropPath: f.work?.backdrop ?? null,
  oracle: f.oracle,
  spoiler: f.spoiler,
  gifUrl: f.gifUrl,
  gifAfter: f.gifAfter,
  gifCaption: f.gifCaption,
  gifWidth: f.gifWidth,
  gifHeight: f.gifHeight,
  gifScale: f.gifScale,
  heroTint: f.heroTint,
  sections: f.sections,
  cross: crossContentOf(f.cross),
  refs,
});

// o peso do GIF: KB abaixo de 1 MB
function weightText(bytes: number | null, lang: Lang): string | null {
  if (!bytes) return null;
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { maximumFractionDigits: 1 })} MB`;
}

function whenText(iso: string | null, lang: Lang): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// a data e a hora de agora + 1 dia em Brasília, para o campo de agendar
function tomorrowAt20(): Hour {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return { date: parts, time: '20:00' };
}

// a data (aaaa-mm-dd) de um instante no calendário de Brasília
const brDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// O jornal sai às terças às 6h30 (04/12/2026; o Bruno: "Nas datas do
// agendamento ja deixe automatizado para todas terça feira as 6:30, veja o
// padrão que fiz nos ultimos e siga para os outros (claro, possibilitando
// muda-lo manualmente)"; antes eram as quintas às 8h): o campo de agendar já
// vem com a próxima terça às 6h30 de Brasília que não tenha edição agendada ou
// enviada (hoje, se for terça e faltar mais de uma hora).
function nextFreeTuesday(items: TransmissionRow[] | null): Hour {
  const taken = new Set(
    (items ?? []).filter((t) => (t.status === 'scheduled' || t.status === 'sent') && (t.scheduled_for || t.sent_at)).map((t) => brDate(new Date((t.scheduled_for || t.sent_at) as string))),
  );
  const now = Date.now();
  for (let k = 0; k < 800; k += 1) {
    const d = new Date(now + k * 24 * 3600 * 1000);
    if (new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(d) !== 'Tue') continue;
    const date = brDate(d);
    if (Date.parse(`${date}T06:30:00-03:00`) < now + 3600 * 1000 || taken.has(date)) continue;
    return { date, time: '06:30' };
  }
  return tomorrowAt20();
}

// um instante no calendário e no relógio de Brasília, para os campos de data e hora
function hourOf(iso: string): Hour {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return { date: brDate(d), time };
}

// "2026-12-05" + "20:00" no horário de Brasília (sem horário de verão desde 2019)
const brasiliaIso = (h: Hour) => (h.date && h.time ? `${h.date}T${h.time}:00-03:00` : '');
// o instante guardado, no mesmo formato (para saber se a data mudou)
const hourIso = (iso: string | null) => (iso ? brasiliaIso(hourOf(iso)) : '');

function errorText(result: TransmissionCall | null, c: (typeof COPY)['pt']): string {
  const code = result?.error ?? '';
  if (code.startsWith('resend_')) return c.failed(code.replace(/^resend_\d+: /, ''));
  return c.errors[code] ?? c.errors.generic;
}

// A busca da segunda obra da transmissão cruzada (04/12/2026): a mesma busca
// da primeira (filmes e séries do TMDB), sem a obra que já está escolhida.
function CrossSearch({ c, exclude, onPick, onCancel }: { c: (typeof COPY)[Lang]; exclude: string | null; onPick: (w: WorkHit) => void; onCancel: () => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<WorkHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits(null);
      return;
    }
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        setHits((await searchWorks(term)).filter((h) => `${h.media}:${h.id}` !== exclude));
      } catch (error) {
        console.error('Transmissões (busca da segunda obra):', error);
        setHits([]);
      } finally {
        setBusy(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [q, exclude]);
  const fieldStyle = { background: VELVET, color: PAPER, border: '1px solid rgba(243,234,211,0.12)' };
  return (
    <div className="mt-2" data-cross-picker>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MIST }} aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={c.crossPh}
            aria-label={c.crossPh}
            autoFocus
            className="w-full rounded-xl px-3 py-2.5 pl-9 text-sm outline-none"
            style={fieldStyle}
            data-cross-search
          />
          {busy && <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin" style={{ color: MIST }} aria-hidden />}
        </div>
        <button type="button" onClick={onCancel} className={`inline-flex items-center h-10 min-h-0 px-3.5 rounded-full text-xs font-semibold ${FOCUS_RING}`} style={{ background: NIGHT, color: PAPER }}>
          {c.crossCancel}
        </button>
      </div>
      {hits && (
        <ul className="mt-2 grid gap-1 max-h-80 overflow-y-auto" data-cross-hits>
          {hits.length === 0 ? (
            <li className="text-xs px-1 py-2" style={{ color: MIST }}>
              {c.noResults}
            </li>
          ) : (
            hits.map((h) => (
              <li key={`${h.media}:${h.id}`}>
                <button type="button" onClick={() => onPick(h)} className={`w-full text-left flex items-center gap-2.5 rounded-lg p-2 ${FOCUS_RING}`} style={{ background: VELVET }} data-cross-hit={`${h.media}:${h.id}`}>
                  <span className="w-8 h-12 shrink-0 rounded overflow-hidden" style={{ background: NIGHT }} aria-hidden>
                    {h.poster && <img src={`${TMDB}/w92${h.poster}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm" style={{ color: PAPER }}>
                      {h.title}
                    </span>
                    <span className="block text-xs" style={{ color: MIST }}>
                      {h.media === 'tv' ? c.tv : c.movie}
                      {h.year ? ` · ${h.year}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function StatusChip({ status, label }: { status: string; label: string }) {
  const tone = status === 'sent' ? '#86E3CC' : status === 'scheduled' ? BRASS : status === 'failed' ? '#FF8A8E' : MIST;
  return (
    <span className="shrink-0 inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-semibold" style={{ color: tone, border: `1px solid ${tone}55` }} data-chip={status}>
      {label}
    </span>
  );
}

export default function TransmissionsPanel({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const director = useDirector();
  const [items, setItems] = useState<TransmissionRow[] | null>(null);
  const [audience, setAudience] = useState(0);
  const [nextNumber, setNextNumber] = useState(1);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Transmission | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<WorkHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [width, setWidth] = useState<'phone' | 'desktop'>('phone');
  // a prévia: o e-mail ou a folha do jornal no site
  const [previewMode, setPreviewMode] = useState<'email' | 'site'>('email');
  const [ticketSample, setTicketSample] = useState<TicketSample>('predict');
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [when, setWhen] = useState<Hour>(tomorrowAt20);
  const [askCode, setAskCode] = useState(false);
  // o GIF: o link digitado, abrindo, o erro e o peso (só para mostrar)
  const [gifLink, setGifLink] = useState('');
  const [gifState, setGifState] = useState<'idle' | 'checking' | 'bad' | 'fail'>('idle');
  const [gifWeight, setGifWeight] = useState<number | null>(null);
  // a cruzada: buscando a segunda obra; a citação: a lista aberta
  const [crossPicking, setCrossPicking] = useState(false);
  const [citing, setCiting] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const formRef = useRef<Form | null>(null);
  formRef.current = form;
  // as edições que esta pode citar com link
  const formNumber = form?.number ?? 0;
  const refMap = useMemo(() => refMapOf(items, formNumber), [items, formNumber]);
  const refMapRef = useRef<RefMap>(refMap);
  refMapRef.current = refMap;

  const load = useCallback(async () => {
    try {
      const data = await fetchTransmissions();
      setItems(data.items);
      setAudience(data.audience);
      setNextNumber(data.nextNumber);
      setFailed(false);
    } catch (error) {
      console.error('Transmissões:', error);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 04/12/2026: a agendada pelo CineOracle continua editável até sair; trava a
  // que saiu, a que está saindo e a que o Resend ainda guarda (o jeito antigo)
  const locked = !!open && (open.status === 'sent' || (open.status === 'scheduled' && (!!open.resend_broadcast_id || !!open.dispatch_started_at)));
  const ownScheduled = !!open && open.status === 'scheduled' && !open.resend_broadcast_id && !open.dispatch_started_at;
  const content = useMemo(() => (form ? contentOf(form, refMap) : null), [form, refMap]);
  const previewHtml = useMemo(() => (content ? renderTransmission(content, { unsubscribeUrl: '#sair' }).html : ''), [content]);

  // salva o rascunho (com o e-mail montado: o banco guarda o que vai sair)
  const save = useCallback(async (): Promise<Transmission | null> => {
    const f = formRef.current;
    if (!f) return null;
    const final = renderTransmission(contentOf(f, refMapRef.current));
    setSaveState('saving');
    try {
      const saved = await saveTransmission({
        id: f.id,
        headline: f.headline,
        preview: f.preview,
        body: f.body,
        media_type: f.work?.media ?? null,
        tmdb_id: f.work?.id ?? null,
        title_name: f.work?.title ?? null,
        title_year: f.work?.year ?? null,
        poster_path: f.work?.poster ?? null,
        backdrop_path: f.work?.backdrop ?? null,
        oracle: f.oracle,
        // 03/12/2026: a pergunta e o botão do e-mail são fixos (o que vai aqui
        // é só o registro do que saiu; ninguém mais lê essas colunas)
        question: renderedQuestion(f),
        cta_label: EMAIL_CTA,
        spoiler: f.spoiler,
        subject: final.subject,
        html_body: final.html,
        text_body: final.text,
        gif_url: f.gifUrl,
        gif_after: f.gifAfter,
        gif_caption: f.gifCaption.trim() || null,
        gif_width: f.gifWidth,
        gif_height: f.gifHeight,
        gif_scale: f.gifUrl ? f.gifScale : null,
        hero_tint: f.heroTint,
        sections: f.sections.filter(sectionFilled),
        cross_work: crossWorkOf(f.cross),
      });
      setOpen(saved);
      setForm((prev) => (prev ? { ...prev, id: saved.id, number: saved.number } : prev));
      setDirty(false);
      setSaveState('saved');
      return saved;
    } catch (error) {
      console.error('Transmissões (salvar):', error);
      setSaveState('error');
      toast.error(c.saveFail);
      return null;
    }
  }, [c]);

  // salva sozinho 1,5 s depois da última mudança
  useEffect(() => {
    if (!dirty || locked) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void save(), 1500);
    return () => window.clearTimeout(saveTimer.current);
  }, [dirty, form, locked, save]);

  // o peso do GIF de um rascunho aberto (quando o servidor conta)
  const gifShown = form?.gifUrl ?? null;
  useEffect(() => {
    if (!gifShown) return;
    let alive = true;
    void gifBytes(gifShown).then((n) => alive && setGifWeight(n));
    return () => {
      alive = false;
    };
  }, [gifShown]);

  const edit = (patch: Partial<Form>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
    setArmed(null);
  };

  const updateSections = (fn: (prev: JornalSection[]) => JornalSection[]) => {
    setForm((prev) => (prev ? { ...prev, sections: fn(prev.sections) } : prev));
    setDirty(true);
    setArmed(null);
  };

  const addGif = async () => {
    const src = gifFromLink(gifLink);
    if (!src) {
      setGifState('bad');
      return;
    }
    setGifState('checking');
    try {
      const size = await measureGif(src);
      const total = paragraphs(formRef.current?.body ?? '').length;
      edit({ gifUrl: src, gifWidth: size.width, gifHeight: size.height, gifAfter: gifSlot(null, total) });
      setGifLink('');
      setGifState('idle');
    } catch {
      setGifState('fail');
    }
  };

  const pickWork = (work: WorkHit) => {
    setForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        work,
        oracle: prev.oracleTouched ? prev.oracle : suggestOracle(work.year),
      };
    });
    setDirty(true);
    setHits(null);
    setQuery('');
  };

  // a segunda obra (04/12/2026)
  const pickCross = (work: WorkHit) => {
    edit({ cross: work });
    setCrossPicking(false);
  };

  // citar: põe "Transmissão #NN" onde o cursor está no texto
  const cite = (n: number) => {
    const f = formRef.current;
    if (!f) return;
    const el = bodyRef.current;
    const token = refToken(n);
    const start = el ? el.selectionStart : f.body.length;
    const end = el ? el.selectionEnd : start;
    const before = f.body.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const caret = (before + pad + token).length;
    edit({ body: (before + pad + token + f.body.slice(end)).slice(0, 20000) });
    setCiting(false);
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  // a busca da obra, 350 ms depois de parar de digitar
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        setHits(await searchWorks(q));
      } catch (error) {
        console.error('Transmissões (busca):', error);
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const openOne = async (id: string) => {
    try {
      const t = await fetchTransmission(id);
      setOpen(t);
      setForm(formFrom(t));
      setDirty(false);
      setSaveState('idle');
      setArmed(null);
      setAskCode(false);
      setGifLink('');
      setGifState('idle');
      setGifWeight(null);
      setCrossPicking(false);
      setCiting(false);
      // a agendada abre com a data dela no campo de "Mudar a data"
      setWhen(t.status === 'scheduled' && t.scheduled_for ? hourOf(t.scheduled_for) : nextFreeTuesday(items));
      window.scrollTo({ top: 0 });
    } catch (error) {
      console.error('Transmissões (abrir):', error);
      toast.error(c.loadFail);
    }
  };

  const startNew = () => {
    setOpen(null);
    setForm(emptyForm(nextNumber));
    setDirty(false);
    setSaveState('idle');
    setArmed(null);
    setAskCode(false);
    setGifLink('');
    setGifState('idle');
    setGifWeight(null);
    setCrossPicking(false);
    setCiting(false);
    setWhen(nextFreeTuesday(items));
  };

  const close = async () => {
    if (dirty && !locked) await save();
    setOpen(null);
    setForm(null);
    void load();
  };

  const run = async (key: string, fn: () => Promise<TransmissionCall>, onOk: (r: TransmissionCall) => void, onFail?: () => void) => {
    setBusy(key);
    try {
      const result = await fn();
      if (!result.ok) {
        if (result.error === 'need_recent_code') {
          setAskCode(true);
          director.refresh();
        }
        toast.error(errorText(result, c));
        onFail?.();
        return;
      }
      onOk(result);
    } catch (error) {
      console.error(`Transmissões (${key}):`, error);
      toast.error(c.errors.generic);
    } finally {
      setBusy(null);
      setArmed(null);
    }
  };

  const doTest = async () => {
    const saved = await save();
    if (!saved) return;
    await run(
      'test',
      () => testTransmission(saved.id, testTo.trim() || undefined),
      (r) => toast.success(c.tested(r.to ?? '')),
    );
  };

  const canSendNow = director.mfa && director.recent;

  const doSend = async (scheduled: boolean) => {
    const key = scheduled ? 'schedule' : 'send';
    if (!canSendNow) {
      setAskCode(true);
      return;
    }
    if (armed !== key) {
      setArmed(key);
      return;
    }
    // salva sempre antes de mandar: o e-mail sai montado com o desenho de agora
    // (e um rascunho criado direto no banco, sem o HTML, ganha o HTML aqui)
    const saved = await save();
    if (!saved) return;
    const at = scheduled ? brasiliaIso(when) : null;
    await run(
      key,
      // agendar só anota a hora no banco (04/12/2026); mandar agora vai ao Resend
      () => (at ? scheduleTransmission(saved.id, at) : sendTransmission(saved.id, null)),
      async (r) => {
        if (r.status === 'scheduled') toast.success(c.scheduled(whenText(at, lang)));
        else toast.success(c.sent(r.recipients ?? 0));
        await openOne(saved.id);
        void load();
      },
      // o Resend recusou: a transmissão ficou "Não saiu", com o motivo
      async () => {
        try {
          setOpen(await fetchTransmission(saved.id));
        } catch {
          // fica como estava
        }
        void load();
      },
    );
  };

  const doCancel = async () => {
    if (!open) return;
    await run(
      'cancel',
      () => (open.resend_broadcast_id ? cancelTransmission(open.id) : unscheduleTransmission(open.id)),
      async () => {
        toast.success(c.canceled);
        await openOne(open.id);
        void load();
      },
    );
  };

  // mudar a data de uma agendada (pede o código recente, como agendar)
  const doMove = async () => {
    if (!open) return;
    if (!canSendNow) {
      setAskCode(true);
      return;
    }
    if (armed !== 'move') {
      setArmed('move');
      return;
    }
    const saved = await save();
    if (!saved) return;
    const at = brasiliaIso(when);
    await run(
      'move',
      () => scheduleTransmission(saved.id, at),
      async () => {
        toast.success(c.moved(whenText(at, lang)));
        await openOne(saved.id);
        void load();
      },
    );
  };

  const doCheck = async () => {
    if (!open) return;
    await run(
      'check',
      () => transmissionStatus(open.id),
      async (r) => {
        if (r.status === 'scheduled') toast(c.stillScheduled);
        await openOne(open.id);
        void load();
      },
    );
  };

  const doDiscard = async () => {
    if (!open) {
      setForm(null);
      return;
    }
    if (armed !== 'discard') {
      setArmed('discard');
      return;
    }
    try {
      await discardTransmission(open.id);
      toast(c.discarded);
      setOpen(null);
      setForm(null);
      void load();
    } catch (error) {
      console.error('Transmissões (jogar fora):', error);
      toast.error(c.errors.generic);
    }
  };

  const button = `inline-flex items-center justify-center gap-1.5 h-10 min-h-0 px-3.5 rounded-full text-xs font-semibold disabled:opacity-40 ${FOCUS_RING}`;
  const field = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none';
  const fieldStyle = {
    background: VELVET,
    color: PAPER,
    border: '1px solid rgba(243,234,211,0.12)',
  };
  const label = 'block text-xs font-semibold mb-1.5';

  // ------------------------------------------------------------- a lista
  if (!form) {
    return (
      <section className="mt-4" aria-label="Transmissões" data-transmissions>
        <div className="rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-3" style={PANEL}>
          <Radio className="w-5 h-5 shrink-0" style={{ color: BRASS }} aria-hidden />
          <p className="text-sm leading-relaxed flex-1 min-w-[220px]" style={{ color: MIST }}>
            {c.lead(audience)}
          </p>
          <button type="button" onClick={startNew} className={button} style={{ background: BRASS, color: NIGHT }} data-transmission-new>
            <Plus className="w-3.5 h-3.5" aria-hidden />
            {c.newOne}
          </button>
        </div>
        {failed ? (
          <div className="mt-3 rounded-2xl p-4 text-sm" style={PANEL}>
            <p style={{ color: PAPER }}>{c.loadFail}</p>
            <button type="button" onClick={load} className={`${button} mt-3`} style={{ background: BRASS, color: NIGHT }}>
              {c.retry}
            </button>
          </div>
        ) : items === null ? (
          <div className="grid place-items-center h-40">
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: MIST }} aria-label="…" />
          </div>
        ) : items.length === 0 ? (
          <p className="mt-3 rounded-2xl p-4 text-sm" style={{ ...PANEL, color: MIST }}>
            {c.empty}
          </p>
        ) : (
          <ul className="mt-3 grid gap-2" data-transmission-list>
            {items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => openOne(t.id)}
                  className={`w-full text-left rounded-xl p-3 flex items-center gap-3 ${FOCUS_RING}`}
                  style={PANEL}
                  data-transmission={t.id}
                  data-status={t.status}
                >
                  <span className="w-11 h-16 shrink-0 rounded-md overflow-hidden" style={{ background: VELVET }} aria-hidden>
                    {t.poster_path && <img src={`${TMDB}/w92${t.poster_path}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                  </span>
                  <span className="min-w-0 flex-1 grid gap-0.5">
                    <span className="text-[11px] font-semibold" style={{ color: BRASS }}>
                      #{pad2(t.number)} · {t.title_name ?? c.noWork}
                      {t.title_year ? ` (${t.title_year})` : ''}
                    </span>
                    <span className="truncate text-sm font-semibold" style={{ color: PAPER }}>
                      {t.headline || '—'}
                    </span>
                    <span className="text-xs" style={{ color: MIST }}>
                      {t.status === 'sent'
                        ? c.sentAt(whenText(t.sent_at, lang), t.recipients)
                        : t.status === 'scheduled'
                          ? c.scheduledAt(whenText(t.scheduled_for, lang), t.recipients)
                          : c.status[t.status]}
                    </span>
                  </span>
                  <StatusChip status={t.status} label={c.status[t.status]} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  // ------------------------------------------------------------- o editor
  const subjectPreview = subjectOf({
    number: form.number,
    headline: form.headline || '…',
  });
  const ready = !!form.work && !!form.headline.trim() && !!form.body.trim();
  const gifParas = paragraphs(form.body).length;
  // as citações (04/12/2026): o que dá para citar e o que o texto cita
  const citeable = Object.entries(refMap)
    .map(([n, h]) => [Number(n), h] as [number, string])
    .sort((a, b) => b[0] - a[0]);
  const refChecks = refNumbers([form.body, ...form.sections.flatMap((x) => [x.title, x.body])]).map((n) => {
    const h = refMap[n];
    if (h !== undefined) return { n, ok: true, text: c.refOk(n, h) };
    if (n >= form.number) return { n, ok: false, text: c.refLater(n) };
    if ((items ?? []).some((it) => it.number === n)) return { n, ok: false, text: c.refDraft(n) };
    return { n, ok: false, text: c.refMissing(n) };
  });
  // a folha do jornal com o que está no formulário (a prévia "No site"); a data
  // é a do envio, a do agendamento ou, no rascunho, a marcada no campo de agendar
  const siteEdition = {
    number: form.number,
    headline: form.headline,
    preview: form.preview,
    body: form.body,
    media_type: form.work?.media ?? null,
    tmdb_id: form.work?.id ?? null,
    title_name: form.work?.title ?? null,
    title_year: form.work?.year ?? null,
    poster_path: form.work?.poster ?? null,
    backdrop_path: form.work?.backdrop ?? null,
    oracle: form.oracle,
    question: renderedQuestion(form),
    cta_label: EMAIL_CTA,
    spoiler: form.spoiler,
    gif_url: form.gifUrl,
    gif_after: form.gifAfter,
    gif_caption: form.gifCaption || null,
    gif_width: form.gifWidth,
    gif_height: form.gifHeight,
    gif_scale: form.gifScale,
    hero_tint: form.heroTint,
    sections: form.sections,
    cross_work: crossWorkOf(form.cross),
    refs: Object.entries(refMap).map(([n, h]) => ({ number: Number(n), headline: h })),
    published_at: open?.status === 'sent' ? open.sent_at : open?.status === 'scheduled' ? open.scheduled_for : brasiliaIso(when) || null,
  };

  // o teste vale para o rascunho e para a agendada (04/12/2026: editável até sair)
  const testCard = (
    <div className="rounded-2xl p-4 sm:p-5 grid gap-3" style={PANEL}>
      <h3 className="text-sm font-semibold" style={{ color: PAPER }}>
        {c.testTitle}
      </h3>
      <div className="flex flex-wrap gap-2">
        <input
          value={testTo}
          onChange={(e) => setTestTo(e.target.value)}
          type="email"
          autoCapitalize="none"
          placeholder={c.testPh}
          aria-label={c.testTitle}
          className={`${field} flex-1 min-w-[200px]`}
          style={fieldStyle}
          data-test-to
        />
        <button
          type="button"
          onClick={doTest}
          disabled={!!busy || !ready}
          className={button}
          style={{
            background: VELVET,
            color: PAPER,
            border: '1px solid rgba(243,234,211,0.18)',
          }}
          data-test
        >
          {busy === 'test' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Send className="w-3.5 h-3.5" aria-hidden />}
          {c.test}
        </button>
      </div>
      </div>
  );

  return (
    <section className="mt-4" aria-label={subjectPreview} data-transmission-editor={form.id ?? 'new'}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={close} className={`inline-flex items-center gap-1.5 min-h-[40px] text-sm ${FOCUS_RING}`} style={{ color: MIST }}>
          <ArrowLeft className="w-4 h-4" aria-hidden />
          {c.back}
        </button>
        <span className="ml-auto text-xs inline-flex items-center gap-1.5" style={{ color: MIST }} aria-live="polite" data-save-state={saveState}>
          {saveState === 'saving' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : saveState === 'saved' ? <Check className="w-3.5 h-3.5" aria-hidden /> : null}
          {saveState === 'saving' ? c.saving : saveState === 'saved' && !dirty ? c.saved : ''}
        </span>
        {open && <StatusChip status={open.status} label={c.status[open.status]} />}
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] items-start">
        {/* ---------- o formulário ---------- */}
        <fieldset disabled={locked} className="rounded-2xl p-4 sm:p-5 grid gap-4 min-w-0 lg:col-start-1" style={PANEL}>
          {/* a obra (e, na transmissão cruzada, a segunda) */}
          <div>
            <span className={label} style={{ color: PAPER }}>
              {form.cross ? c.works : c.work}
            </span>
            {form.work ? (
              <div className="flex items-center gap-3 rounded-xl p-2.5" style={{ background: VELVET }} data-work={`${form.work.media}:${form.work.id}`}>
                <span className="w-10 h-14 shrink-0 rounded overflow-hidden" style={{ background: NIGHT }} aria-hidden>
                  {form.work.poster && <img src={`${TMDB}/w92${form.work.poster}`} alt="" className="w-full h-full object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold" style={{ color: PAPER }}>
                    {form.work.title}
                  </span>
                  <span className="block text-xs" style={{ color: MIST }}>
                    {form.work.media === 'tv' ? c.tv : c.movie}
                    {form.work.year ? ` · ${form.work.year}` : ''}
                  </span>
                </span>
                {!locked && (
                  <button type="button" onClick={() => edit({ work: null })} className={button} style={{ background: NIGHT, color: PAPER }}>
                    {c.change}
                  </button>
                )}
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MIST }} aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={c.workPh} aria-label={c.work} className={`${field} pl-9`} style={fieldStyle} data-work-search />
                {searching && <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin" style={{ color: MIST }} aria-hidden />}
                {hits && (
                  <ul className="mt-2 grid gap-1 max-h-80 overflow-y-auto" data-work-hits>
                    {hits.length === 0 ? (
                      <li className="text-xs px-1 py-2" style={{ color: MIST }}>
                        {c.noResults}
                      </li>
                    ) : (
                      hits.map((h) => (
                        <li key={`${h.media}:${h.id}`}>
                          <button
                            type="button"
                            onClick={() => pickWork(h)}
                            className={`w-full text-left flex items-center gap-2.5 rounded-lg p-2 ${FOCUS_RING}`}
                            style={{ background: VELVET }}
                            data-hit={`${h.media}:${h.id}`}
                          >
                            <span className="w-8 h-12 shrink-0 rounded overflow-hidden" style={{ background: NIGHT }} aria-hidden>
                              {h.poster && <img src={`${TMDB}/w92${h.poster}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm" style={{ color: PAPER }}>
                                {h.title}
                              </span>
                              <span className="block text-xs" style={{ color: MIST }}>
                                {h.media === 'tv' ? c.tv : c.movie}
                                {h.year ? ` · ${h.year}` : ''}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
            )}
            {/* a transmissão cruzada (04/12/2026): a segunda obra */}
            {form.work &&
              (form.cross ? (
                <>
                  <p className="py-1 text-center text-lg font-bold leading-none" style={{ color: BRASS }} aria-hidden>
                    ×
                  </p>
                  <div className="flex items-center gap-3 rounded-xl p-2.5" style={{ background: VELVET }} data-cross-work={`${form.cross.media}:${form.cross.id}`}>
                    <span className="w-10 h-14 shrink-0 rounded overflow-hidden" style={{ background: NIGHT }} aria-hidden>
                      {form.cross.poster && <img src={`${TMDB}/w92${form.cross.poster}`} alt="" className="w-full h-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold" style={{ color: PAPER }}>
                        {form.cross.title}
                      </span>
                      <span className="block text-xs" style={{ color: MIST }}>
                        {form.cross.media === 'tv' ? c.tv : c.movie}
                        {form.cross.year ? ` · ${form.cross.year}` : ''}
                      </span>
                    </span>
                    {!locked && (
                      <span className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            edit({ cross: null });
                            setCrossPicking(true);
                          }}
                          className={button}
                          style={{ background: NIGHT, color: PAPER }}
                          data-cross-change
                        >
                          {c.change}
                        </button>
                        <button type="button" onClick={() => edit({ cross: null })} className={button} style={{ background: NIGHT, color: PAPER }} data-cross-remove>
                          {c.crossRemove}
                        </button>
                      </span>
                    )}
                  </div>
                </>
              ) : crossPicking ? (
                <CrossSearch c={c} exclude={`${form.work.media}:${form.work.id}`} onPick={pickCross} onCancel={() => setCrossPicking(false)} />
              ) : (
                !locked && (
                  <div className="mt-2">
                    <button type="button" onClick={() => setCrossPicking(true)} className={button} style={{ background: NIGHT, color: PAPER }} data-cross-add>
                      <Plus className="w-3.5 h-3.5" aria-hidden />
                      {c.crossAdd}
                    </button>
                    <p className="mt-1.5 text-xs" style={{ color: MIST }}>
                      {c.crossHint}
                    </p>
                  </div>
                )
              ))}
            {/* o filtro de cor da cena (04/12/2026): para diferenciar edições do mesmo título */}
            {form.work && (
              <div className="mt-3" role="radiogroup" aria-label={c.tint} data-tint-field>
                <span className="block text-xs mb-1.5" style={{ color: MIST }}>
                  {c.tint}
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {(['none', 'rosa', 'roxo', 'dourado'] as const).map((k) => {
                    const on = (form.heroTint ?? 'none') === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => edit({ heroTint: k === 'none' ? null : k })}
                        className={`inline-flex items-center gap-1.5 h-8 min-h-0 px-3 rounded-full text-xs font-semibold ${FOCUS_RING}`}
                        style={on ? { background: PAPER, color: NIGHT } : { background: VELVET, color: PAPER }}
                        data-tint={k}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={k === 'none' ? { border: `1.5px dashed ${on ? NIGHT : MIST}` } : { background: HERO_TINTS[k] }}
                          aria-hidden
                        />
                        {c.tints[k]}
                      </button>
                    );
                  })}
                </span>
                <p className="mt-1.5 text-xs" style={{ color: MIST }}>
                  {c.tintHint}
                </p>
              </div>
            )}
          </div>

          {/* a manchete e o assunto */}
          <div>
            <label className={label} style={{ color: PAPER }} htmlFor="tr-headline">
              {c.headline}
            </label>
            <input
              id="tr-headline"
              value={form.headline}
              onChange={(e) => edit({ headline: e.target.value.slice(0, 200) })}
              placeholder={c.headlinePh}
              className={field}
              style={fieldStyle}
              data-headline
            />
            <p className="mt-1.5 text-xs break-words" style={{ color: MIST }} data-subject>
              {c.subject}: <span style={{ color: PAPER }}>{subjectPreview}</span>
            </p>
          </div>

          <div>
            <label className={label} style={{ color: PAPER }} htmlFor="tr-preview">
              {c.preview}
            </label>
            <input id="tr-preview" value={form.preview} onChange={(e) => edit({ preview: e.target.value.slice(0, 300) })} className={field} style={fieldStyle} data-preview />
            <p className="mt-1.5 text-xs" style={{ color: MIST }}>
              {c.previewHint} {form.preview.length > 0 && <span className="tabular-nums">({form.preview.length})</span>}
            </p>
          </div>

          <div>
            <label className={label} style={{ color: PAPER }} htmlFor="tr-body">
              {c.body}
            </label>
            <textarea
              id="tr-body"
              ref={bodyRef}
              value={form.body}
              onChange={(e) => edit({ body: e.target.value.slice(0, 20000) })}
              rows={16}
              className={`${field} resize-y leading-relaxed`}
              style={{
                ...fieldStyle,
                fontFamily: 'Georgia, serif',
                fontSize: 15,
              }}
              data-body
            />
            <p className="mt-1.5 text-xs" style={{ color: MIST }}>
              {c.bodyHint}
            </p>
            {/* citar uma transmissão anterior (04/12/2026) */}
            {!locked && (
              <button type="button" onClick={() => setCiting((v) => !v)} aria-expanded={citing} className={`${button} mt-2`} style={{ background: NIGHT, color: PAPER }} data-cite-open>
                <Link2 className="w-3.5 h-3.5" aria-hidden />
                {c.cite}
              </button>
            )}
            {citing && (
              <ul className="mt-2 grid gap-1 max-h-56 overflow-y-auto" data-cite-list>
                {citeable.length === 0 ? (
                  <li className="text-xs px-1 py-2" style={{ color: MIST }}>
                    {c.citeNone}
                  </li>
                ) : (
                  citeable.map(([n, h]) => (
                    <li key={n}>
                      <button type="button" onClick={() => cite(n)} className={`w-full text-left rounded-lg px-2.5 py-2 text-sm ${FOCUS_RING}`} style={{ background: VELVET, color: PAPER }} data-cite={n}>
                        <span className="font-semibold tabular-nums" style={{ color: BRASS }}>
                          #{pad2(n)}
                        </span>{' '}
                        {h}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
            {refChecks.length > 0 && (
              <ul className="mt-2 grid gap-1 text-xs" data-ref-checks>
                {refChecks.map((r) => (
                  <li key={r.n} className="flex items-start gap-1.5" style={{ color: r.ok ? '#86E3CC' : '#FFB4A9' }} data-ref-check={r.n} data-ref-ok={r.ok ? 'yes' : 'no'}>
                    {r.ok ? <Link2 className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden /> : <Link2Off className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden />}
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* o GIF (03/12/2026): um só, entre os parágrafos */}
          <div data-gif-field>
            <span className={label} style={{ color: PAPER }}>
              {c.gif}{' '}
              <span className="font-normal" style={{ color: MIST }}>
                ({c.gifOptional})
              </span>
            </span>
            {form.gifUrl ? (
              <div className="rounded-xl p-2.5 flex flex-wrap gap-3" style={{ background: VELVET }} data-gif={form.gifUrl}>
                <span className="w-32 shrink-0 rounded-lg overflow-hidden self-start" style={{ background: NIGHT, padding: 3 }}>
                  <img src={form.gifUrl} alt="" referrerPolicy="no-referrer" className="block w-full h-auto rounded-md" />
                </span>
                <div className="min-w-[180px] flex-1 grid gap-2.5 content-start">
                  {gifParas > 0 ? (
                    <label className="grid gap-1 text-xs" style={{ color: MIST }}>
                      {c.gifWhere}
                      <select value={gifSlot(form.gifAfter, gifParas) ?? 1} onChange={(e) => edit({ gifAfter: Number(e.target.value) })} className={`${field} py-2`} style={fieldStyle} data-gif-after>
                        {Array.from({ length: gifParas }, (_, i) => (
                          <option key={i} value={i + 1}>
                            {c.gifPara(i + 1)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="text-xs" style={{ color: MIST }}>
                      {c.gifNoText}
                    </p>
                  )}
                  <label className="grid gap-1 text-xs" style={{ color: MIST }}>
                    {c.gifCaption}
                    <input
                      value={form.gifCaption}
                      onChange={(e) => edit({ gifCaption: e.target.value.slice(0, 200) })}
                      placeholder={c.gifCaptionPh}
                      className={`${field} py-2`}
                      style={fieldStyle}
                      data-gif-caption
                    />
                  </label>
                  {/* o tamanho (04/12/2026): 30 a 100% da largura do texto */}
                  <div className="grid gap-1.5 text-xs" style={{ color: MIST }} data-gif-scale-field>
                    <span className="tabular-nums">{c.gifScale(form.gifScale)}</span>
                    <input
                      type="range"
                      min={30}
                      max={100}
                      step={5}
                      value={form.gifScale}
                      onChange={(e) => edit({ gifScale: clampScale(Number(e.target.value)) })}
                      aria-label={c.gifScale(form.gifScale)}
                      className="w-full accent-[#F5C451]"
                      data-gif-scale
                    />
                    <span className="flex flex-wrap gap-1.5">
                      {[50, 75, 100].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={form.gifScale === n}
                          onClick={() => edit({ gifScale: n })}
                          className={`inline-flex items-center h-7 min-h-0 px-2.5 rounded-full text-[11px] font-semibold ${FOCUS_RING}`}
                          style={form.gifScale === n ? { background: PAPER, color: NIGHT } : { background: NIGHT, color: PAPER }}
                          data-gif-scale-step={n}
                        >
                          {c.gifScaleSteps[n]}
                        </button>
                      ))}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {form.gifWidth && form.gifHeight && (
                      <span className="text-[11px] tabular-nums" style={{ color: MIST }} data-gif-size>
                        {c.gifSize(form.gifWidth, form.gifHeight, weightText(gifWeight, lang))}
                      </span>
                    )}
                    {!locked && (
                      <button
                        type="button"
                        onClick={() => edit({ gifUrl: null, gifAfter: null, gifCaption: '', gifWidth: null, gifHeight: null })}
                        className={`${button} ml-auto h-8 px-3`}
                        style={{ background: NIGHT, color: PAPER }}
                        data-gif-remove
                      >
                        <X className="w-3.5 h-3.5" aria-hidden />
                        {c.gifRemove}
                      </button>
                    )}
                  </div>
                  {gifWeight !== null && gifWeight > 5 * 1048576 && (
                    <p className="text-xs" style={{ color: '#F5C451' }} data-gif-heavy>
                      {c.gifHeavy}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Film className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MIST }} aria-hidden />
                    <input
                      value={gifLink}
                      onChange={(e) => {
                        setGifLink(e.target.value);
                        if (gifState !== 'checking') setGifState('idle');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void addGif();
                        }
                      }}
                      type="url"
                      inputMode="url"
                      autoCapitalize="none"
                      placeholder={c.gifPh}
                      aria-label={c.gifPh}
                      aria-invalid={gifState === 'bad' || gifState === 'fail'}
                      className={`${field} pl-9`}
                      style={fieldStyle}
                      data-gif-link
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void addGif()}
                    disabled={!gifLink.trim() || gifState === 'checking'}
                    className={button}
                    style={{ background: VELVET, color: PAPER, border: '1px solid rgba(243,234,211,0.18)' }}
                    data-gif-add
                  >
                    {gifState === 'checking' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Plus className="w-3.5 h-3.5" aria-hidden />}
                    {c.gifAdd}
                  </button>
                </div>
                <p className="mt-1.5 text-xs" style={{ color: gifState === 'bad' || gifState === 'fail' ? '#FF8A8E' : MIST }} aria-live="polite" data-gif-hint>
                  {gifState === 'bad' ? c.gifBadLink : gifState === 'fail' ? c.gifFail : gifState === 'checking' ? c.gifChecking : c.gifHint}
                </p>
              </>
            )}
          </div>

          {/* quem transmite */}
          <div role="radiogroup" aria-label={c.oracle}>
            <span className={label} style={{ color: PAPER }}>
              {c.oracle}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ORACLE_IDS.map((id) => {
                const on = form.oracle === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => edit({ oracle: id, oracleTouched: true })}
                    className={`rounded-xl p-2 flex flex-col items-center gap-1.5 text-center ${FOCUS_RING}`}
                    style={{
                      background: VELVET,
                      border: `2px solid ${on ? BRASS : 'transparent'}`,
                    }}
                    data-oracle={id}
                  >
                    <img src={ORACLE_AVATAR[id]} alt="" className="w-11 h-11 rounded-full object-cover" />
                    <span className="text-xs font-semibold" style={{ color: PAPER }}>
                      {ORACLES[id].name}
                    </span>
                    <span className="text-[10px] leading-tight" style={{ color: MIST }}>
                      {ORACLES[id].role}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* o carimbo de spoiler (03/12/2026) */}
          <button
            type="button"
            role="switch"
            aria-checked={form.spoiler}
            onClick={() => edit({ spoiler: !form.spoiler })}
            className={`w-full flex items-start gap-3 rounded-xl p-3 text-left ${FOCUS_RING}`}
            style={{ background: VELVET, border: `2px solid ${form.spoiler ? '#E0525F' : 'transparent'}` }}
            data-spoiler={form.spoiler ? 'on' : 'off'}
          >
            <span className="mt-0.5 shrink-0 w-10 h-6 rounded-full p-0.5" style={{ background: form.spoiler ? '#E0525F' : 'rgba(243,234,211,0.18)' }} aria-hidden>
              <span className="block w-5 h-5 rounded-full" style={{ background: PAPER, transform: form.spoiler ? 'translateX(16px)' : 'none' }} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold" style={{ color: PAPER }}>
                {c.spoiler}
              </span>
              <span className="block mt-0.5 text-xs" style={{ color: MIST }}>
                {c.spoilerHint}
              </span>
            </span>
          </button>
        </fieldset>

        {/* ---------- as seções do jornal (03/12/2026) ---------- */}
        <div className="lg:col-start-1 min-w-0">
          <JornalSectionsEditor sections={form.sections} update={updateSections} locked={locked} lang={lang} />
        </div>

        {/* ---------- a prévia (no celular, entre o texto e o enviar) ---------- */}
        <aside className="lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:sticky lg:top-4 min-w-0 rounded-2xl p-3" style={PANEL} aria-label={c.previewTitle}>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="inline-flex rounded-full p-0.5" style={{ background: VELVET }} role="group" aria-label={c.previewTitle}>
              {(['email', 'site'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={previewMode === m}
                  onClick={() => setPreviewMode(m)}
                  className={`inline-flex items-center h-8 min-h-0 px-2.5 rounded-full text-[11px] font-semibold ${FOCUS_RING}`}
                  style={previewMode === m ? { background: PAPER, color: NIGHT } : { color: PAPER }}
                  data-preview-mode={m}
                >
                  {m === 'email' ? c.previewEmail : c.previewSite}
                </button>
              ))}
            </div>
            <div className="ml-auto inline-flex rounded-full p-0.5" style={{ background: VELVET }} role="group" aria-label={c.previewTitle}>
              {(['phone', 'desktop'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={width === w}
                  onClick={() => setWidth(w)}
                  className={`inline-flex items-center gap-1 h-8 min-h-0 px-2.5 rounded-full text-[11px] font-semibold ${FOCUS_RING}`}
                  style={width === w ? { background: BRASS, color: NIGHT } : { color: PAPER }}
                >
                  {w === 'phone' ? <Smartphone className="w-3 h-3" aria-hidden /> : <Monitor className="w-3 h-3" aria-hidden />}
                  {w === 'phone' ? c.phone : c.desktop}
                </button>
              ))}
            </div>
          </div>
          {previewMode === 'site' && (
            <div className="flex flex-wrap items-center gap-1.5 mb-2" role="group" aria-label={c.seeAs}>
              <span className="text-[11px] mr-0.5" style={{ color: MIST }}>
                {c.seeAs}
              </span>
              {(Object.keys(TICKET_SAMPLES) as TicketSample[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={ticketSample === k}
                  onClick={() => setTicketSample(k)}
                  className={`inline-flex items-center h-7 min-h-0 px-2.5 rounded-full text-[11px] font-semibold ${FOCUS_RING}`}
                  style={ticketSample === k ? { background: PAPER, color: NIGHT } : { background: VELVET, color: PAPER }}
                  data-preview-ticket={k}
                >
                  {c.ticketSample[k]}
                </button>
              ))}
            </div>
          )}
          {previewMode === 'site' ? (
            <div className="overflow-auto rounded-xl" style={{ background: '#120D22', height: '72vh', minHeight: 520 }} data-preview-site>
              <div className="mx-auto p-3" style={{ width: width === 'phone' ? 390 : 760, maxWidth: width === 'phone' ? '100%' : undefined }}>
                <JornalEdition edition={siteEdition} lang={lang} preview ticket={TICKET_SAMPLES[ticketSample]} crossTicket={TICKET_SAMPLES[ticketSample]} />
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl" style={{ background: '#120D22' }}>
              <iframe
                title={c.previewTitle}
                srcDoc={previewHtml}
                sandbox=""
                className="block mx-auto border-0"
                style={{
                  width: width === 'phone' ? 390 : 640,
                  maxWidth: width === 'phone' ? '100%' : undefined,
                  height: '72vh',
                  minHeight: 520,
                  background: '#120D22',
                }}
                data-preview-frame
              />
            </div>
          )}
        </aside>

        <div className="grid gap-4 min-w-0 lg:col-start-1">
          {/* ---------- enviar ---------- */}
          {open?.status === 'sent' || open?.status === 'scheduled' ? (
            <div className="rounded-2xl p-4 sm:p-5 grid gap-3" style={{ ...PANEL, borderColor: 'rgba(245,196,81,0.3)' }} data-sent-card data-schedule-kind={ownScheduled ? 'own' : open.status === 'scheduled' ? (open.dispatch_started_at ? 'dispatching' : 'resend') : 'sent'}>
              <p className="text-sm" style={{ color: PAPER }}>
                {open.status === 'sent'
                  ? c.sentAt(whenText(open.sent_at, lang), open.recipients)
                  : open.dispatch_started_at
                    ? c.dispatching
                    : ownScheduled
                      ? c.ownScheduled(whenText(open.scheduled_for, lang), audience)
                      : c.resendScheduled(whenText(open.scheduled_for, lang))}
              </p>
              {open.status === 'sent' && (
                <Link to={`/jornal/${open.number}`} className={`${button} justify-self-start`} style={{ background: VELVET, color: PAPER }} data-on-site>
                  {c.onSite}
                </Link>
              )}
              {/* a agenda do CineOracle (04/12/2026): mudar a data ou voltar a rascunho */}
              {ownScheduled && (
                <>
                  {askCode && <DirectorMfaCard lang={lang} need={director.mfa ? 3 : 2} style={PANEL} />}
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-xs" style={{ color: MIST }}>
                      {c.newDate}
                      <span className="flex gap-2">
                        <input
                          type="date"
                          value={when.date}
                          onChange={(e) => (setWhen({ ...when, date: e.target.value }), setArmed(null))}
                          className={`${field} w-auto`}
                          style={fieldStyle}
                          data-when-date
                        />
                        <input
                          type="time"
                          value={when.time}
                          onChange={(e) => (setWhen({ ...when, time: e.target.value }), setArmed(null))}
                          className={`${field} w-auto`}
                          style={fieldStyle}
                          data-when-time
                        />
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={doMove}
                      onBlur={() => armed === 'move' && setArmed(null)}
                      disabled={!!busy || !when.date || !when.time || brasiliaIso(when) === hourIso(open.scheduled_for)}
                      className={button}
                      style={armed === 'move' ? { background: '#FF5A5F', color: NIGHT } : { background: VELVET, color: PAPER, border: '1px solid rgba(245,196,81,0.45)' }}
                      data-move
                    >
                      {busy === 'move' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <CalendarClock className="w-3.5 h-3.5" aria-hidden />}
                      {armed === 'move' ? c.moveArmed(whenText(brasiliaIso(when), lang)) : c.moveDate}
                    </button>
                  </div>
                </>
              )}
              {open.status === 'scheduled' && !open.dispatch_started_at && (
                <div className="flex flex-wrap gap-2">
                  {!ownScheduled && (
                    <button type="button" onClick={doCheck} disabled={!!busy} className={button} style={{ background: VELVET, color: PAPER }}>
                      {busy === 'check' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RotateCw className="w-3.5 h-3.5" aria-hidden />}
                      {c.check}
                    </button>
                  )}
                  <button type="button" onClick={doCancel} disabled={!!busy} className={button} style={{ background: VELVET, color: PAPER }} data-cancel>
                    {busy === 'cancel' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <X className="w-3.5 h-3.5" aria-hidden />}
                    {c.cancel}
                  </button>
                </div>
              )}
            </div>
          ) : null}
          {ownScheduled && testCard}
          {open?.status === 'sent' || open?.status === 'scheduled' ? null : (
            <>
              {open?.status === 'failed' && open.last_error && (
                <p
                  className="rounded-2xl p-4 text-sm"
                  style={{
                    ...PANEL,
                    color: PAPER,
                    borderColor: 'rgba(255,90,95,0.4)',
                  }}
                  data-last-error
                >
                  {c.failed(open.last_error.replace(/^resend_\d+: /, ''))}
                </p>
              )}
              {testCard}

              <div className="rounded-2xl p-4 sm:p-5 grid gap-3" style={{ ...PANEL, borderColor: 'rgba(245,196,81,0.3)' }} data-send-card>
                <h3 className="text-sm font-semibold" style={{ color: PAPER }}>
                  {c.sendTitle}
                </h3>
                {(askCode || !canSendNow) && (
                  <>
                    <p className="text-xs" style={{ color: MIST }}>
                      {c.needCode}
                    </p>
                    {askCode && <DirectorMfaCard lang={lang} need={director.mfa ? 3 : 2} style={PANEL} />}
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => doSend(false)}
                    onBlur={() => armed === 'send' && setArmed(null)}
                    disabled={!!busy || !ready}
                    className={button}
                    style={armed === 'send' ? { background: '#FF5A5F', color: NIGHT } : { background: BRASS, color: NIGHT }}
                    data-send
                  >
                    {busy === 'send' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Radio className="w-3.5 h-3.5" aria-hidden />}
                    {armed === 'send' ? c.sendArmed(audience) : c.sendNow(audience)}
                  </button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="grid gap-1 text-xs" style={{ color: MIST }}>
                    {c.schedule}
                    <span className="flex gap-2">
                      <input
                        type="date"
                        value={when.date}
                        onChange={(e) => (setWhen({ ...when, date: e.target.value }), setArmed(null))}
                        className={`${field} w-auto`}
                        style={fieldStyle}
                        data-when-date
                      />
                      <input
                        type="time"
                        value={when.time}
                        onChange={(e) => (setWhen({ ...when, time: e.target.value }), setArmed(null))}
                        className={`${field} w-auto`}
                        style={fieldStyle}
                        data-when-time
                      />
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => doSend(true)}
                    onBlur={() => armed === 'schedule' && setArmed(null)}
                    disabled={!!busy || !ready || !when.date || !when.time}
                    className={button}
                    style={
                      armed === 'schedule'
                        ? { background: '#FF5A5F', color: NIGHT }
                        : {
                            background: VELVET,
                            color: PAPER,
                            border: '1px solid rgba(245,196,81,0.45)',
                          }
                    }
                    data-schedule
                  >
                    {busy === 'schedule' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <CalendarClock className="w-3.5 h-3.5" aria-hidden />}
                    {armed === 'schedule' ? c.scheduleArmed(whenText(brasiliaIso(when), lang)) : c.schedule}
                  </button>
                </div>
                <p className="text-xs" style={{ color: MIST }}>
                  {c.scheduleHint} {c.scheduleThursday}
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={doDiscard}
                  onBlur={() => armed === 'discard' && setArmed(null)}
                  className={`${button} px-0`}
                  style={{ color: armed === 'discard' ? '#FF8A8E' : MIST }}
                  data-discard
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden />
                  {armed === 'discard' ? c.discardConfirm : c.discard}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
