import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowLeft, Inbox, Loader2, Mail, MailOpen, Paperclip, PenLine, Radio, RotateCw, Send, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import DirectorPage from '../components/director/DirectorPage';
import DirectorMfaCard from '../components/director/DirectorMfaCard';
import TransmissionsPanel from '../components/director/TransmissionsPanel';
import { BRASS, PANEL, useDirectorLang } from '../lib/directorUi';
import { useDirector } from '../contexts/DirectorContext';
import { NIGHT, PAPER, MIST, VELVET, FOCUS_RING } from '../lib/oracleTheme';
import { fetchMail, fetchMailList, mailAttachment, sendMail, setMail, syncMail, type MailBox, type MailMessage, type MailRow } from '../lib/directorMail';

// O Correio (/diretor/correio, 01/12/2026).
//
// Pedido do Bruno (01/12/2026, 19h06): "Adicione uma central de e-mails na
// conta diretor, referente ao support@cineoracle.com, acredito ser o e-mail que
// utilizamos via 'Resend' [...] Primeiramente algo apenas para ler e responder,
// futuramente podemos fazer e-mail de campanhas, propagandas, recomendações
// mensais, etc".
//
// O que chega ao support@ fica no Resend (o recebimento dele); ao abrir esta
// tela (e no Atualizar) a função de borda director-mail traz o que é novo para
// o banco. Responder sai do Resend, de support@cineoracle.com, na mesma conversa
// (In-Reply-To). Tudo pede a Conta Diretor com o código do app autenticador
// nesta sessão (nível 2), no banco e na função.
//
// O HTML de um e-mail nunca roda aqui dentro: por padrão a tela mostra o texto;
// "Ver como chegou" abre o HTML numa moldura sem script, sem acesso ao site e
// sem baixar imagens de fora (que avisariam o remetente de que o e-mail foi
// aberto), a não ser que o Diretor peça.

const COPY = {
  pt: {
    title: 'Correio',
    lead: 'O que chega ao support@cineoracle.com, para ler e responder. As respostas saem de support@cineoracle.com, na mesma conversa.',
    boxes: { in: 'Entrada', sent: 'Enviados', archived: 'Arquivados' } as Record<MailBox, string>,
    transmissions: 'Transmissões',
    refresh: 'Atualizar',
    compose: 'Escrever',
    empty: { in: 'Nada na entrada.', sent: 'Nada enviado ainda.', archived: 'Nada arquivado.' } as Record<MailBox, string>,
    pick: 'Escolha uma mensagem.',
    loadFail: 'Não consegui abrir o Correio.',
    retry: 'Tentar de novo',
    synced: (n: number) => (n === 0 ? 'Nada novo.' : n === 1 ? '1 mensagem nova.' : `${n} mensagens novas.`),
    noKeyTitle: 'Falta ligar o Resend',
    noKey: [
      'No Resend, em Domains, abra cineoracle.com e ligue o recebimento (Receiving). Ele mostra um registro MX: ponha no DNS do domínio e espere aparecer como verificado. Se o domínio já recebe e-mail em outro serviço, peça lá um encaminhamento do support@ para um endereço de recebimento do Resend.',
      'No Resend, em API Keys, crie uma chave com acesso total (Full access).',
      'No Supabase, em Edge Functions → Secrets, crie RESEND_API_KEY com essa chave.',
      'Volte aqui e toque em Atualizar.',
    ],
    resendFail: (m: string) => `O Resend recusou: ${m}`,
    from: 'De',
    to: 'Para',
    cc: 'Cópia',
    subject: 'Assunto',
    reply: 'Responder',
    archive: 'Arquivar',
    unarchive: 'Tirar do arquivo',
    unread: 'Marcar como não lida',
    replied: 'Respondida',
    asReceived: 'Ver como chegou',
    asText: 'Ver só o texto',
    images: 'Mostrar imagens',
    imagesNote: 'As imagens de fora estão bloqueadas (elas avisariam o remetente de que você abriu).',
    noText: '(sem texto; veja como chegou)',
    attachments: 'Anexos',
    download: 'Baixar',
    thread: 'Na mesma conversa',
    writeReply: 'Sua resposta',
    replyPh: 'Escreva a resposta…',
    send: 'Enviar',
    sending: 'Enviando…',
    sent: 'Enviada.',
    sendFail: 'Não deu para enviar. Tente de novo.',
    badTo: 'Confira o endereço de quem recebe.',
    newTitle: 'Mensagem nova',
    toPh: 'nome@exemplo.com',
    subjectPh: 'Assunto',
    bodyPh: 'Mensagem…',
    cancel: 'Cancelar',
    back: 'Voltar à lista',
    more: 'Mais antigas',
    me: 'você',
  },
  en: {
    title: 'Mailbox',
    lead: 'What arrives at support@cineoracle.com, to read and reply. Replies go out from support@cineoracle.com, in the same thread.',
    boxes: { in: 'Inbox', sent: 'Sent', archived: 'Archived' } as Record<MailBox, string>,
    transmissions: 'Transmissions',
    refresh: 'Refresh',
    compose: 'Write',
    empty: { in: 'Nothing in the inbox.', sent: 'Nothing sent yet.', archived: 'Nothing archived.' } as Record<MailBox, string>,
    pick: 'Pick a message.',
    loadFail: "Couldn't open the Mailbox.",
    retry: 'Try again',
    synced: (n: number) => (n === 0 ? 'Nothing new.' : n === 1 ? '1 new message.' : `${n} new messages.`),
    noKeyTitle: 'Resend is not connected yet',
    noKey: [
      'In Resend, under Domains, open cineoracle.com and turn on Receiving. It shows an MX record: add it to the domain DNS and wait until it shows as verified. If the domain already receives mail elsewhere, set up forwarding from support@ there to a Resend receiving address.',
      'In Resend, under API Keys, create a key with Full access.',
      'In Supabase, under Edge Functions → Secrets, create RESEND_API_KEY with that key.',
      'Come back here and tap Refresh.',
    ],
    resendFail: (m: string) => `Resend refused: ${m}`,
    from: 'From',
    to: 'To',
    cc: 'Cc',
    subject: 'Subject',
    reply: 'Reply',
    archive: 'Archive',
    unarchive: 'Unarchive',
    unread: 'Mark as unread',
    replied: 'Replied',
    asReceived: 'View as received',
    asText: 'View text only',
    images: 'Show images',
    imagesNote: 'Outside images are blocked (they would tell the sender you opened it).',
    noText: '(no text; view it as received)',
    attachments: 'Attachments',
    download: 'Download',
    thread: 'In the same thread',
    writeReply: 'Your reply',
    replyPh: 'Write the reply…',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Sent.',
    sendFail: "Couldn't send. Try again.",
    badTo: "Check the recipient's address.",
    newTitle: 'New message',
    toPh: 'name@example.com',
    subjectPh: 'Subject',
    bodyPh: 'Message…',
    cancel: 'Cancel',
    back: 'Back to the list',
    more: 'Older',
    me: 'you',
  },
} as const;

const BOXES: MailBox[] = ['in', 'sent', 'archived'];

const shortDate = (iso: string, lang: 'pt' | 'en') => {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? d.toLocaleTimeString(lang === 'pt' ? 'pt-BR' : 'en-US', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: 'short' });
};
const longDate = (iso: string, lang: 'pt' | 'en') =>
  new Date(iso).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const who = (row: { from_name: string | null; from_addr: string }) => row.from_name || row.from_addr;

// O HTML do e-mail numa moldura fechada: sem script, sem o site, sem rede (a
// não ser imagens, se o Diretor pedir). Os links abrem em outra aba.
function htmlDoc(html: string, images: boolean): string {
  const img = images ? 'data: https: http:' : 'data:';
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:"><base target="_blank"><style>body{margin:12px;font:15px/1.5 Arial,Helvetica,sans-serif;color:#1b1430;background:#fff;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
}

export default function DirectorMail() {
  const lang = useDirectorLang();
  const c = COPY[lang];
  const director = useDirector();
  const canUse = director.isDirector && director.mfa;

  const [box, setBox] = useState<MailBox>('in');
  // a aba Transmissões (03/12/2026): as cartas dos oráculos para todos
  const [transmissions, setTransmissions] = useState(false);
  const [rows, setRows] = useState<MailRow[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [setup, setSetup] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<MailMessage | null>(null);
  const [asHtml, setAsHtml] = useState(false);
  const [images, setImages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [composing, setComposing] = useState(false);
  const [fresh, setFresh] = useState({ to: '', subject: '', text: '' });
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const readerRef = useRef<HTMLElement>(null);
  const latest = useRef(0);

  const load = useCallback(
    async (which: MailBox = box) => {
      const ticket = ++latest.current;
      try {
        const data = await fetchMailList(which);
        if (ticket !== latest.current) return;
        setRows(data.items);
        setUnread(data.unread);
        setFailed(false);
      } catch (error) {
        if (ticket !== latest.current) return;
        console.error('Correio:', error);
        setFailed(true);
      }
    },
    [box],
  );

  const sync = useCallback(
    async (quiet = false) => {
      setSyncing(true);
      try {
        const result = await syncMail();
        if (!result.ok) {
          if (result.error === 'no_key') setSetup('no_key');
          else if (result.error?.startsWith('resend_')) setSetup(result.error);
          else if (!quiet) toast.error(c.loadFail);
        } else {
          setSetup(null);
          if (!quiet || (result.added ?? 0) > 0) toast(c.synced(result.added ?? 0));
        }
      } catch (error) {
        console.error('Correio (Resend):', error);
        if (!quiet) toast.error(c.loadFail);
      } finally {
        setSyncing(false);
        await load();
      }
    },
    [c, load],
  );

  // ao abrir: o que está guardado já, e busca o que chegou
  useEffect(() => {
    if (!canUse) return;
    void load(box);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUse, box]);
  useEffect(() => {
    if (canUse) void sync(true);
    // só ao abrir a tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUse]);

  const open = useCallback(
    async (id: string) => {
      setOpenId(id);
      setMessage(null);
      setAsHtml(false);
      setImages(false);
      setDraft('');
      // no celular a lista some e a mensagem ocupa a tela: começa do topo dela
      if (window.matchMedia('(max-width: 767px)').matches) requestAnimationFrame(() => readerRef.current?.scrollIntoView({ block: 'start' }));
      try {
        const m = await fetchMail(id);
        setMessage(m);
        setRows((prev) => prev?.map((r) => (r.id === id ? { ...r, read: true } : r)) ?? prev);
        setUnread((n) => (m.direction === 'in' && !rows?.find((r) => r.id === id)?.read ? Math.max(0, n - 1) : n));
      } catch (error) {
        console.error('Correio (abrir):', error);
        toast.error(c.loadFail);
        setOpenId(null);
      }
    },
    [c, rows],
  );

  const change = async (patch: { archived?: boolean; read?: boolean }) => {
    if (!message) return;
    try {
      await setMail(message.id, patch);
      if (patch.archived !== undefined || patch.read === false) {
        setOpenId(null);
        setMessage(null);
      }
      await load();
    } catch (error) {
      console.error('Correio (mudar):', error);
      toast.error(c.loadFail);
    }
  };

  const replyTo = useMemo(() => (message ? (message.direction === 'out' ? message.to_addrs : message.reply_to.length ? message.reply_to : [message.from_addr]) : []), [message]);

  const send = async (payload: { to: string[]; subject: string; text: string; replyOf?: string | null }) => {
    if (sending) return false;
    setSending(true);
    try {
      const result = await sendMail(payload);
      if (!result.ok) {
        if (result.error === 'no_key') setSetup('no_key');
        toast.error(result.error === 'bad_to' ? c.badTo : result.error?.startsWith('resend_') ? c.resendFail(result.error.replace(/^resend_\d+: /, '')) : c.sendFail);
        return false;
      }
      toast.success(c.sent);
      await load();
      return true;
    } catch (error) {
      console.error('Correio (enviar):', error);
      toast.error(c.sendFail);
      return false;
    } finally {
      setSending(false);
    }
  };

  const sendReply = async () => {
    if (!message || !draft.trim()) return;
    const ok = await send({ to: replyTo, subject: message.subject, text: draft.trim(), replyOf: message.id });
    if (ok) {
      setDraft('');
      void open(message.id);
    }
  };

  const sendNew = async () => {
    const to = fresh.to
      .split(/[,;\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!to.length || !fresh.subject.trim() || !fresh.text.trim()) return;
    const ok = await send({ to, subject: fresh.subject.trim(), text: fresh.text.trim() });
    if (ok) {
      setComposing(false);
      setFresh({ to: '', subject: '', text: '' });
    }
  };

  const download = async (attachmentId: string) => {
    if (!message) return;
    try {
      const result = await mailAttachment(message.id, attachmentId);
      if (result.ok && result.url) window.open(result.url, '_blank', 'noopener');
      else toast.error(c.loadFail);
    } catch (error) {
      console.error('Correio (anexo):', error);
      toast.error(c.loadFail);
    }
  };

  const button = `inline-flex items-center gap-1.5 h-10 min-h-0 px-3 rounded-full text-xs font-semibold disabled:opacity-40 ${FOCUS_RING}`;
  const field = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none';
  const fieldStyle = { background: VELVET, color: PAPER, border: '1px solid rgba(243,234,211,0.12)' };

  if (!canUse) {
    return (
      <DirectorPage title={c.title} lead={c.lead}>
        <DirectorMfaCard lang={lang} need={2} className="mt-6" style={PANEL} />
      </DirectorPage>
    );
  }

  const listPane = (
    <section aria-label={c.boxes[box]} className={`${openId ? 'hidden md:block' : ''} min-w-0`}>
      {failed ? (
        <div className="rounded-2xl p-4 text-sm" style={PANEL}>
          <p style={{ color: PAPER }}>{c.loadFail}</p>
          <button type="button" onClick={() => load()} className={`${button} mt-3`} style={{ background: BRASS, color: NIGHT }}>
            {c.retry}
          </button>
        </div>
      ) : rows === null ? (
        <div className="grid place-items-center h-40">
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: MIST }} aria-label="…" />
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl p-4 text-sm" style={{ ...PANEL, color: MIST }} data-empty>
          {c.empty[box]}
        </p>
      ) : (
        <ul className="grid gap-1.5" data-mail-list>
          {rows.map((row) => {
            const active = row.id === openId;
            const bold = row.direction === 'in' && !row.read;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => open(row.id)}
                  aria-current={active || undefined}
                  data-mail={row.id}
                  className={`w-full text-left rounded-xl p-3 grid grid-cols-[minmax(0,1fr)] gap-0.5 ${FOCUS_RING}`}
                  style={{ ...PANEL, borderColor: active ? 'rgba(245,196,81,0.5)' : PANEL.border as string }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {bold && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: BRASS }} aria-hidden />}
                    <span className={`truncate text-sm ${bold ? 'font-semibold' : ''}`} style={{ color: PAPER }}>
                      {row.direction === 'out' ? `${c.to}: ${row.to_addrs.join(', ')}` : who(row)}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] tabular-nums" style={{ color: MIST }}>
                      {shortDate(row.at, lang)}
                    </span>
                  </span>
                  <span className={`truncate text-sm ${bold ? 'font-semibold' : ''}`} style={{ color: PAPER }}>
                    {row.subject || '—'}
                  </span>
                  <span className="flex items-center gap-1.5 min-w-0 text-xs" style={{ color: MIST }}>
                    {row.attachments > 0 && <Paperclip className="w-3 h-3 shrink-0" aria-hidden />}
                    {row.replied && <Undo2 className="w-3 h-3 shrink-0" aria-label={c.replied} />}
                    <span className="truncate">{row.snippet}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const reader = openId ? (
    <article ref={readerRef} className="min-w-0 rounded-2xl p-4 sm:p-5 scroll-mt-20" style={PANEL} aria-busy={!message} data-mail-open={openId}>
      <button type="button" onClick={() => setOpenId(null)} className={`md:hidden inline-flex items-center gap-1.5 min-h-[40px] text-sm ${FOCUS_RING}`} style={{ color: MIST }}>
        <ArrowLeft className="w-4 h-4" aria-hidden />
        {c.back}
      </button>
      {!message ? (
        <div className="grid place-items-center h-40">
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: MIST }} aria-label="…" />
        </div>
      ) : (
        <>
          <h2 className="text-lg font-semibold leading-snug break-words" style={{ color: PAPER }}>
            {message.subject || '—'}
          </h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs" style={{ color: MIST }}>
            <dt>{c.from}</dt>
            <dd className="min-w-0 break-words" style={{ color: PAPER }}>
              {message.direction === 'out' ? `support@cineoracle.com (${c.me})` : message.from_name ? `${message.from_name} <${message.from_addr}>` : message.from_addr}
            </dd>
            <dt>{c.to}</dt>
            <dd className="min-w-0 break-words">{message.to_addrs.join(', ')}</dd>
            {message.cc_addrs.length > 0 && (
              <>
                <dt>{c.cc}</dt>
                <dd className="min-w-0 break-words">{message.cc_addrs.join(', ')}</dd>
              </>
            )}
            <dt className="sr-only">Data</dt>
            <dd className="col-span-2">{longDate(message.at, lang)}</dd>
          </dl>

          <div className="mt-3 flex flex-wrap gap-2">
            {message.direction === 'in' && (
              <button type="button" onClick={() => replyRef.current?.focus()} className={button} style={{ background: BRASS, color: NIGHT }}>
                <Undo2 className="w-3.5 h-3.5" aria-hidden />
                {c.reply}
              </button>
            )}
            <button type="button" onClick={() => change({ archived: !message.archived })} className={button} style={{ background: VELVET, color: PAPER }}>
              <Archive className="w-3.5 h-3.5" aria-hidden />
              {message.archived ? c.unarchive : c.archive}
            </button>
            {message.direction === 'in' && (
              <button type="button" onClick={() => change({ read: false })} className={button} style={{ background: VELVET, color: PAPER }}>
                <Mail className="w-3.5 h-3.5" aria-hidden />
                {c.unread}
              </button>
            )}
            {message.html_body && (
              <button type="button" onClick={() => setAsHtml((v) => !v)} className={button} style={{ background: VELVET, color: PAPER }} data-as-html={asHtml || undefined}>
                <MailOpen className="w-3.5 h-3.5" aria-hidden />
                {asHtml ? c.asText : c.asReceived}
              </button>
            )}
          </div>

          {asHtml && message.html_body ? (
            <div className="mt-4">
              {!images && (
                <p className="mb-2 text-xs flex flex-wrap items-center gap-2" style={{ color: MIST }}>
                  {c.imagesNote}
                  <button type="button" onClick={() => setImages(true)} className="underline" style={{ color: PAPER }}>
                    {c.images}
                  </button>
                </p>
              )}
              <iframe
                title={message.subject || 'e-mail'}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                srcDoc={htmlDoc(message.html_body, images)}
                className="w-full h-[60vh] rounded-xl bg-white"
              />
            </div>
          ) : (
            <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap break-words" style={{ color: PAPER }} data-mail-text>
              {message.text_body?.trim() || c.noText}
            </p>
          )}

          {message.attachments.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold" style={{ color: MIST }}>
                {c.attachments}
              </h3>
              <ul className="mt-1.5 flex flex-wrap gap-2">
                {message.attachments.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => download(a.id)} className={button} style={{ background: VELVET, color: PAPER }}>
                      <Paperclip className="w-3.5 h-3.5" aria-hidden />
                      {a.filename || c.download}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {message.thread.length > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-semibold" style={{ color: MIST }}>
                {c.thread}
              </h3>
              <ul className="mt-1.5 grid gap-1.5">
                {message.thread.map((t) => (
                  <li key={t.id}>
                    <details className="rounded-xl p-3" style={{ background: 'rgba(243,234,211,0.04)' }}>
                      <summary className="cursor-pointer text-xs flex flex-wrap gap-x-2" style={{ color: MIST }}>
                        <span style={{ color: PAPER }}>{t.direction === 'out' ? `support@ (${c.me})` : who(t)}</span>
                        <span>{longDate(t.at, lang)}</span>
                      </summary>
                      <p className="mt-2 text-sm whitespace-pre-wrap break-words" style={{ color: PAPER }}>
                        {t.text_body?.trim() || t.snippet}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {message.direction === 'in' && (
            <div className="mt-5">
              <label className="block text-xs font-semibold" style={{ color: MIST }} htmlFor="mail-reply">
                {c.writeReply} · {c.to}: {replyTo.join(', ')}
              </label>
              <textarea
                id="mail-reply"
                ref={replyRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 20000))}
                placeholder={c.replyPh}
                rows={6}
                className={`${field} mt-1.5 resize-y`}
                style={fieldStyle}
              />
              <button type="button" onClick={sendReply} disabled={sending || !draft.trim()} className={`${button} mt-2`} style={{ background: BRASS, color: NIGHT }} data-send-reply>
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Send className="w-3.5 h-3.5" aria-hidden />}
                {sending ? c.sending : c.send}
              </button>
            </div>
          )}
        </>
      )}
    </article>
  ) : (
    <p className="hidden md:grid place-items-center rounded-2xl h-40 text-sm" style={{ ...PANEL, color: MIST }}>
      {c.pick}
    </p>
  );

  return (
    <DirectorPage title={c.title} lead={c.lead}>
      {/* as caixas e as ações */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={c.title} className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-full p-1" style={PANEL}>
          {BOXES.map((b) => (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={!transmissions && box === b}
              onClick={() => {
                setTransmissions(false);
                if (box === b) return;
                setBox(b);
                setRows(null);
                setOpenId(null);
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 h-9 min-h-0 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-semibold ${FOCUS_RING}`}
              style={!transmissions && box === b ? { background: BRASS, color: NIGHT } : { color: PAPER }}
              data-box={b}
            >
              {b === 'in' && <Inbox className="hidden sm:block w-3.5 h-3.5" aria-hidden />}
              {c.boxes[b]}
              {b === 'in' && unread > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] grid place-items-center" style={{ background: !transmissions && box === b ? NIGHT : BRASS, color: !transmissions && box === b ? BRASS : NIGHT }}>
                  {unread}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={transmissions}
            onClick={() => setTransmissions(true)}
            className={`shrink-0 inline-flex items-center gap-1.5 h-9 min-h-0 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-semibold ${FOCUS_RING}`}
            style={transmissions ? { background: BRASS, color: NIGHT } : { color: PAPER }}
            data-box="transmissions"
          >
            <Radio className="hidden sm:block w-3.5 h-3.5" aria-hidden />
            {c.transmissions}
          </button>
        </div>
        {!transmissions && (
          <>
            <button type="button" onClick={() => sync(false)} disabled={syncing} className={`${button} ml-auto`} style={{ background: VELVET, color: PAPER }} data-sync>
              <RotateCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden />
              {c.refresh}
            </button>
            <button type="button" onClick={() => setComposing((v) => !v)} className={button} style={{ background: BRASS, color: NIGHT }} data-compose>
              <PenLine className="w-3.5 h-3.5" aria-hidden />
              {c.compose}
            </button>
          </>
        )}
      </div>

      {transmissions && <TransmissionsPanel lang={lang} />}

      {/* o Resend ainda não está ligado, ou recusou */}
      {!transmissions && setup && (
        <section className="mt-4 rounded-2xl p-4 sm:p-5 text-sm" style={{ ...PANEL, borderColor: 'rgba(245,196,81,0.35)' }} data-setup={setup}>
          {setup === 'no_key' ? (
            <>
              <h2 className="font-semibold" style={{ color: PAPER }}>
                {c.noKeyTitle}
              </h2>
              <ol className="mt-2 grid gap-1.5 list-decimal pl-5" style={{ color: MIST }}>
                {c.noKey.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </>
          ) : (
            <p style={{ color: PAPER }}>{c.resendFail(setup.replace(/^resend_\d+: /, ''))}</p>
          )}
        </section>
      )}

      {/* mensagem nova */}
      {!transmissions && composing && (
        <section className="mt-4 rounded-2xl p-4 sm:p-5 grid gap-2" style={PANEL} aria-label={c.newTitle} data-compose-form>
          <h2 className="text-sm font-semibold" style={{ color: PAPER }}>
            {c.newTitle}
          </h2>
          <input value={fresh.to} onChange={(e) => setFresh({ ...fresh, to: e.target.value })} placeholder={c.toPh} aria-label={c.to} type="email" multiple autoCapitalize="none" className={field} style={fieldStyle} />
          <input value={fresh.subject} onChange={(e) => setFresh({ ...fresh, subject: e.target.value.slice(0, 300) })} placeholder={c.subjectPh} aria-label={c.subject} className={field} style={fieldStyle} />
          <textarea value={fresh.text} onChange={(e) => setFresh({ ...fresh, text: e.target.value.slice(0, 20000) })} placeholder={c.bodyPh} aria-label={c.bodyPh} rows={7} className={`${field} resize-y`} style={fieldStyle} />
          <div className="flex gap-2">
            <button type="button" onClick={sendNew} disabled={sending || !fresh.to.trim() || !fresh.subject.trim() || !fresh.text.trim()} className={button} style={{ background: BRASS, color: NIGHT }}>
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Send className="w-3.5 h-3.5" aria-hidden />}
              {sending ? c.sending : c.send}
            </button>
            <button type="button" onClick={() => setComposing(false)} className={button} style={{ background: VELVET, color: PAPER }}>
              {c.cancel}
            </button>
          </div>
        </section>
      )}

      {!transmissions && (
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] items-start">
          {listPane}
          {reader}
        </div>
      )}
    </DirectorPage>
  );
}
