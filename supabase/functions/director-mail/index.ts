// O Correio da Conta Diretor (01/12/2026): busca no Resend o que chegou ao
// support@cineoracle.com e manda as respostas.
//
// Pedido do Bruno (01/12/2026, 19h06): "Adicione uma central de e-mails na
// conta diretor, referente ao support@cineoracle.com [...] Primeiramente algo
// apenas para ler e responder, futuramente podemos fazer e-mail de campanhas,
// propagandas, recomendações mensais, etc".
//
// Quem pode: só a Conta Diretor. Pela porta de sempre esta função não usa a
// chave de serviço do banco: ela fala com o banco com o token de quem chamou, e
// todas as funções director_mail_* conferem is_director(2) (migração
// 20261201230000). A exceção é a agenda das Transmissões (abaixo), que chega
// do próprio banco. A única coisa secreta aqui é a chave do Resend.
//
// Segredos (Supabase → Edge Functions → Secrets), postos pelo Bruno:
//   resend          a chave do Resend (já estava lá desde 27/11/2025; o Bruno,
//                   02/12/2026: "A chave está como 'resend' nos secrets").
//                   RESEND_API_KEY também vale, e vem primeiro se existir.
//   MAIL_FROM       opcional; padrão "CineOracle <support@cineoracle.com>"
//
// Ações (POST, corpo JSON):
//   { action: 'sync' }                                   busca o que chegou de novo
//   { action: 'send', to: string[], subject, text, replyOf?: uuid }
//   { action: 'attachment', id: uuid, attachmentId }     o endereço temporário de um anexo
//
// Transmissões dos Oráculos (03/12/2026; a carta do CineOracle para todas as
// contas, migração 20261203130000). O e-mail pronto vem do banco (a tela monta
// e salva antes); aqui ele só é entregue ao Resend:
//   { action: 'transmission_test', id, to? }   um teste pelo envio comum (/emails),
//                                              para o e-mail do Diretor (ou to)
//   { action: 'transmission_send', id, at? }   para todos, pelo Resend Broadcasts:
//                                              põe as contas novas no segmento
//                                              "Transmissões dos Oráculos", tira as
//                                              que saíram, cria o broadcast e manda
//                                              (ou agenda para at, ISO 8601)
//   { action: 'transmission_cancel', id }      cancela o agendamento (volta a rascunho)
//   { action: 'transmission_status', id }      pergunta ao Resend se o agendado já saiu
// O Broadcasts não gasta a cota de e-mails comuns (100 por dia no plano grátis,
// a mesma da confirmação de cadastro) e cuida do link de sair da lista
// ({{{RESEND_UNSUBSCRIBE_URL}}}): quem sai não recebe mais. Mandar para todos e
// agendar pedem o código recente do app (nível 3): o banco confere antes de a
// função falar com o Resend (director_transmission_can_send).
//   TRANSMISSION_FROM  opcional; padrão "Oráculos do CineOracle <oraculos@cineoracle.com>"
//                      (responder cai no support@)
//
// A agenda das Transmissões (04/12/2026, migração 20261204210000). O Bruno:
// "faça uma agendamento automatico pelo proprio cineoracle, que na data
// prevista faz o envio para o resend, isso possibilita alem de um prazo
// infinito para criar transmissoes, uma mabeabilidade para editar a
// transmissão até o dia do envio" (o Resend só agenda até 30 dias). Agendar
// agora só anota a hora no banco (director_transmission_schedule); a cada
// minuto o banco (director.transmission_tick, pg_cron "transmissoes-agenda")
// chama esta função como as outras rotinas: a chave pública no Authorization e
// a chave interna do cofre em x-internal-key (conferida por
// check_internal_key). Por essa porta só passa { action: 'transmission_dispatch' }:
//   1. traz para cá as que o Resend tinha agendado (o jeito antigo): cancela
//      lá, o banco esquece o broadcast, e a hora fica a mesma;
//   2. manda na hora as vencidas (o banco as marca antes: nada sai duas vezes).
// Nessa porta o banco é acessado com a chave de serviço (variável de ambiente
// da função, nunca no repositório), e só pelas funções que a aceitam
// (director.is_service).
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const RESEND = 'https://api.resend.com';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Db = ReturnType<typeof createClient>;
type Raw = Record<string, unknown>;

// "Ana Souza <ana@exemplo.com>" → nome e endereço
function splitAddress(value: unknown): { addr: string; name: string | null } {
  const text = String(value ?? '').trim();
  const m = text.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { addr: m[2].trim(), name: m[1].trim() || null };
  return { addr: text, name: null };
}
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map((v) => String(v)) : value ? [String(value)] : []);
const header = (headers: unknown, name: string): string => {
  if (!headers || typeof headers !== 'object') return '';
  const hit = Object.entries(headers as Raw).find(([k]) => k.toLowerCase() === name);
  return hit ? String(hit[1] ?? '') : '';
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

async function resend(key: string, path: string, init: RequestInit = {}): Promise<Raw> {
  const res = await fetch(`${RESEND}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const body = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) {
    const message = String(body.message ?? body.name ?? res.statusText);
    throw new Error(`resend_${res.status}: ${message}`);
  }
  return body;
}

// O que chegou: as páginas da lista até achar o que já está guardado.
async function sync(db: Db, key: string) {
  const fresh: Raw[] = [];
  let after: string | null = null;
  for (let page = 0; page < 4; page += 1) {
    const listed = await resend(key, `/emails/receiving?limit=50${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    const items = (Array.isArray(listed.data) ? listed.data : []) as Raw[];
    if (!items.length) break;
    const ids = items.map((item) => String(item.id));
    const { data: known, error } = await db.rpc('director_mail_known', { p_ids: ids });
    if (error) throw error;
    const seen = new Set((known as string[] | null) ?? []);
    items.filter((item) => !seen.has(String(item.id))).forEach((item) => fresh.push(item));
    if (seen.size > 0 || !listed.has_more) break;
    after = ids[ids.length - 1];
  }

  let added = 0;
  // do mais antigo para o mais novo (a conversa se monta na ordem)
  const batch: Raw[] = [];
  for (const item of fresh.reverse()) {
    const full = await resend(key, `/emails/receiving/${encodeURIComponent(String(item.id))}`);
    const from = splitAddress(full.from ?? item.from);
    batch.push({
      resend_id: String(full.id ?? item.id),
      message_id: String(full.message_id ?? header(full.headers, 'message-id') ?? ''),
      in_reply_to: header(full.headers, 'in-reply-to'),
      from_addr: from.addr,
      from_name: from.name,
      to: list(full.to ?? item.to),
      cc: list(full.cc),
      reply_to: list(full.reply_to),
      subject: String(full.subject ?? item.subject ?? ''),
      text: typeof full.text === 'string' ? full.text : null,
      html: typeof full.html === 'string' ? full.html : null,
      attachments: (Array.isArray(full.attachments) ? full.attachments : []).map((a: Raw) => ({
        id: a.id,
        filename: a.filename,
        content_type: a.content_type,
        size: a.size ?? null,
      })),
      at: String(full.created_at ?? item.created_at ?? new Date().toISOString()),
    });
    if (batch.length >= 10) {
      const { data, error } = await db.rpc('director_mail_ingest', { p_items: batch.splice(0) });
      if (error) throw error;
      added += Number(data) || 0;
    }
  }
  if (batch.length) {
    const { data, error } = await db.rpc('director_mail_ingest', { p_items: batch });
    if (error) throw error;
    added += Number(data) || 0;
  }
  return { ok: true, added };
}

async function send(db: Db, key: string, body: Raw) {
  const to = list(body.to).map((t) => t.trim()).filter(Boolean);
  const text = String(body.text ?? '').trim();
  let subject = String(body.subject ?? '').trim();
  if (!to.length || to.length > 10 || !to.every((t) => EMAIL.test(t))) return { ok: false, error: 'bad_to' };
  if (!text || text.length > 20000) return { ok: false, error: 'bad_text' };
  if (subject.length > 300) return { ok: false, error: 'bad_subject' };

  const headers: Record<string, string> = {};
  const replyOf = typeof body.replyOf === 'string' ? body.replyOf : null;
  if (replyOf) {
    const { data: original, error } = await db.rpc('director_mail_get', { p_id: replyOf });
    if (error) throw error;
    const o = original as Raw;
    if (o?.message_id) {
      headers['In-Reply-To'] = String(o.message_id);
      headers['References'] = String(o.message_id);
    }
    if (!subject) subject = String(o?.subject ?? '');
    if (subject && !/^re:/i.test(subject)) subject = `Re: ${subject}`;
  }
  if (!subject) return { ok: false, error: 'bad_subject' };

  const from = Deno.env.get('MAIL_FROM') || 'CineOracle <support@cineoracle.com>';
  const sender = splitAddress(from);
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1b1430;white-space:pre-wrap">${escapeHtml(text)}</div>`;
  const sent = await resend(key, '/emails', {
    method: 'POST',
    body: JSON.stringify({ from, to, subject, text, html, reply_to: sender.addr, headers }),
  });
  const { data: id, error } = await db.rpc('director_mail_sent', {
    p_item: { reply_of: replyOf, resend_id: sent.id ?? null, to, subject, text, html, from_addr: sender.addr, from_name: sender.name },
  });
  if (error) throw error;
  return { ok: true, id };
}

async function attachment(db: Db, key: string, body: Raw) {
  const { data: message, error } = await db.rpc('director_mail_get', { p_id: String(body.id ?? '') });
  if (error) throw error;
  const m = message as Raw;
  const att = String(body.attachmentId ?? '');
  if (!m?.resend_id || !att) return { ok: false, error: 'not_found' };
  const got = await resend(key, `/emails/receiving/${encodeURIComponent(String(m.resend_id))}/attachments/${encodeURIComponent(att)}`);
  return { ok: true, url: got.download_url ?? null, filename: got.filename ?? null };
}

// ------------------------------------------------------------ transmissões

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// o Resend aceita 10 pedidos por segundo por conta: um a cada 120 ms, com folga
const PACE_MS = 120;
const UNSUBSCRIBE = '{{{RESEND_UNSUBSCRIBE_URL}}}';
const SEGMENT_NAME = 'Transmissões dos Oráculos';

async function transmission(db: Db, id: string): Promise<Raw> {
  const { data, error } = await db.rpc('director_transmission_get', { p_id: id });
  if (error) throw error;
  return (data ?? {}) as Raw;
}

async function mark(db: Db, id: string, patch: Raw): Promise<Raw> {
  const { data, error } = await db.rpc('director_transmission_mark', { p_id: id, p_patch: patch });
  if (error) throw error;
  return (data ?? {}) as Raw;
}

const fromAddress = () => Deno.env.get('TRANSMISSION_FROM') || 'Oráculos do CineOracle <oraculos@cineoracle.com>';

async function transmissionTest(db: Db, key: string, body: Raw, token: string) {
  const t = await transmission(db, String(body.id ?? ''));
  if (!t.html_body || !t.subject) return { ok: false, error: 'incomplete' };
  let to = typeof body.to === 'string' ? body.to.trim() : '';
  if (!to) {
    // sem sessão guardada aqui: o e-mail do Diretor vem do token de quem chamou
    const { data } = await db.auth.getUser(token);
    to = data.user?.email ?? '';
  }
  if (!EMAIL.test(to)) return { ok: false, error: 'bad_to' };
  // no teste, o link de sair leva ao site (o de verdade só existe no broadcast)
  const html = String(t.html_body).split(UNSUBSCRIBE).join('https://cineoracle.com');
  const text = String(t.text_body ?? '').split(UNSUBSCRIBE).join('https://cineoracle.com');
  const sent = await resend(key, '/emails', {
    method: 'POST',
    body: JSON.stringify({ from: fromAddress(), to: [to], subject: `[Teste] ${t.subject}`, html, text, reply_to: 'support@cineoracle.com' }),
  });
  return { ok: true, to, resendId: sent.id ?? null };
}

// As contas no Resend: as novas entram no segmento; as que deixaram de
// receber (apagadas, bloqueadas) saem. Quem saiu da lista pelo link continua
// fora: aqui nunca se mexe no "unsubscribed" de um contato que já existe.
async function syncAudience(db: Db, key: string): Promise<{ segment: string; people: number; added: number; removed: number }> {
  const { data, error } = await db.rpc('director_transmission_people');
  if (error) throw error;
  const d = (data ?? {}) as { people?: Raw[]; known?: Raw[]; segment?: string | null };
  const people = (d.people ?? []).map((p) => ({ user_id: String(p.user_id), email: String(p.email).toLowerCase(), username: p.username ? String(p.username) : '' }));
  const known = new Map((d.known ?? []).map((k) => [String(k.user_id), String(k.email).toLowerCase()]));

  let segment = Deno.env.get('TRANSMISSION_SEGMENT_ID') || d.segment || '';
  if (!segment) {
    const made = await resend(key, '/segments', { method: 'POST', body: JSON.stringify({ name: SEGMENT_NAME }) });
    segment = String(made.id ?? '');
    if (!segment) throw new Error('resend_500: segmento sem id');
    const { error: saveError } = await db.rpc('director_mail_setting', { p_key: 'transmission_segment', p_value: segment });
    if (saveError) throw saveError;
  }

  const added: Raw[] = [];
  const fresh = people.filter((p) => known.get(p.user_id) !== p.email);
  for (const p of fresh) {
    try {
      await resend(key, '/contacts', {
        method: 'POST',
        body: JSON.stringify({ email: p.email, first_name: p.username || undefined, segments: [{ id: segment }] }),
      });
    } catch (err) {
      // já existe no Resend (de antes, ou o e-mail trocou de conta): só põe no segmento
      const message = err instanceof Error ? err.message : String(err);
      if (!/resend_(409|422)|exist/i.test(message)) throw err;
      await resend(key, `/contacts/${encodeURIComponent(p.email)}/segments/${encodeURIComponent(segment)}`, { method: 'POST' });
    }
    added.push({ user_id: p.user_id, email: p.email });
    await sleep(PACE_MS);
    // de 10 em 10, o banco anota (se a função cair no meio, a próxima continua daí)
    if (added.length % 10 === 0) {
      const { error: noteError } = await db.rpc('director_transmission_synced', { p_added: added.slice(-10), p_removed: [] });
      if (noteError) throw noteError;
    }
  }
  const pending = added.slice(added.length - (added.length % 10));

  const current = new Set(people.map((p) => p.user_id));
  const removed: string[] = [];
  for (const [userId, email] of known) {
    if (current.has(userId)) continue;
    try {
      await resend(key, `/contacts/${encodeURIComponent(email)}`, { method: 'DELETE' });
    } catch (err) {
      console.error('director-mail (tirar contato):', err instanceof Error ? err.message : err);
    }
    removed.push(userId);
    await sleep(PACE_MS);
  }
  if (pending.length || removed.length) {
    const { error: noteError } = await db.rpc('director_transmission_synced', { p_added: pending, p_removed: removed });
    if (noteError) throw noteError;
  }
  return { segment, people: people.length, added: added.length, removed: removed.length };
}

async function transmissionSend(db: Db, key: string, body: Raw) {
  const id = String(body.id ?? '');
  const { data: gate, error: gateError } = await db.rpc('director_transmission_can_send', { p_id: id });
  if (gateError) throw gateError;
  if (!(gate as Raw)?.ok) return gate as Raw;

  let at: string | null = null;
  if (typeof body.at === 'string' && body.at) {
    const when = new Date(body.at);
    if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) return { ok: false, error: 'bad_time' };
    at = when.toISOString();
  }

  const t = await transmission(db, id);
  const audience = await syncAudience(db, key);
  try {
    const made = await resend(key, '/broadcasts', {
      method: 'POST',
      body: JSON.stringify({
        segment_id: audience.segment,
        from: fromAddress(),
        reply_to: 'support@cineoracle.com',
        subject: t.subject,
        html: t.html_body,
        text: t.text_body ?? undefined,
        name: `Transmissão #${String(t.number).padStart(2, '0')}`,
        send: true,
        ...(at ? { scheduled_at: at } : {}),
      }),
    });
    const row = await mark(db, id, {
      status: at ? 'scheduled' : 'sent',
      resend_broadcast_id: made.id ?? null,
      scheduled_for: at,
      recipients: audience.people,
    });
    return { ok: true, status: row.status, recipients: audience.people, added: audience.added, removed: audience.removed };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await mark(db, id, { status: 'failed', error: message }).catch(() => undefined);
    throw err;
  }
}

async function transmissionCancel(db: Db, key: string, body: Raw) {
  const id = String(body.id ?? '');
  const t = await transmission(db, id);
  if (t.status !== 'scheduled' || !t.resend_broadcast_id) return { ok: false, error: 'not_scheduled' };
  await resend(key, `/broadcasts/${encodeURIComponent(String(t.resend_broadcast_id))}/cancel`, { method: 'POST' });
  const row = await mark(db, id, { status: 'draft' });
  return { ok: true, status: row.status };
}

async function transmissionStatus(db: Db, key: string, body: Raw) {
  const id = String(body.id ?? '');
  const t = await transmission(db, id);
  if (!t.resend_broadcast_id) return { ok: true, status: t.status };
  const got = await resend(key, `/broadcasts/${encodeURIComponent(String(t.resend_broadcast_id))}`);
  const remote = String(got.status ?? '');
  if (t.status === 'scheduled' && (remote === 'sent' || remote === 'queued')) {
    const row = await mark(db, id, { status: 'sent', sent_at: got.sent_at ?? null });
    return { ok: true, status: row.status, remote };
  }
  return { ok: true, status: t.status, remote };
}

// ------------------------------------------------------------ a agenda

async function transmissionDispatch(admin: Db, key: string) {
  const adopted: number[] = [];
  const sent: number[] = [];
  const failed: number[] = [];

  // 1. as que o Resend tinha agendado: cancela lá e fica a hora daqui
  const { data: legacy, error: legacyError } = await admin.rpc('director_transmission_adopt_claim');
  if (legacyError) throw legacyError;
  for (const a of (legacy ?? []) as Raw[]) {
    const broadcast = String(a.broadcast ?? '');
    try {
      await resend(key, `/broadcasts/${encodeURIComponent(broadcast)}/cancel`, { method: 'POST' });
      const { error } = await admin.rpc('director_transmission_adopted', { p_id: a.id, p_broadcast: broadcast });
      if (error) throw error;
      // o rascunho que sobrou no Resend não serve mais
      await resend(key, `/broadcasts/${encodeURIComponent(broadcast)}`, { method: 'DELETE' }).catch(() => undefined);
      adopted.push(Number(a.number));
    } catch (err) {
      // tenta de novo daqui a 30 minutos (o banco anota a tentativa)
      console.error(`director-mail (trazer a #${a.number}):`, err instanceof Error ? err.message : err);
    }
    await sleep(PACE_MS);
  }

  // 2. as que chegaram na hora
  const { data: due, error: dueError } = await admin.rpc('director_transmission_dispatch_claim');
  if (dueError) throw dueError;
  let audience: Awaited<ReturnType<typeof syncAudience>> | null = null;
  for (const t of (due ?? []) as Raw[]) {
    let broadcast: string | null = null;
    let recipients = 0;
    try {
      audience = audience ?? (await syncAudience(admin, key));
      recipients = audience.people;
      const made = await resend(key, '/broadcasts', {
        method: 'POST',
        body: JSON.stringify({
          segment_id: audience.segment,
          from: fromAddress(),
          reply_to: 'support@cineoracle.com',
          subject: t.subject,
          html: t.html_body,
          text: t.text_body ?? undefined,
          name: `Transmissão #${String(t.number).padStart(2, '0')}`,
          send: true,
        }),
      });
      broadcast = String(made.id ?? '');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await admin.rpc('director_transmission_dispatched', { p_id: t.id, p_result: { ok: false, error: message } });
      failed.push(Number(t.number));
      continue;
    }
    // saiu: se o banco não anotar, a agenda a marca em 20 minutos para conferir no Resend
    const { error } = await admin.rpc('director_transmission_dispatched', { p_id: t.id, p_result: { ok: true, broadcast, recipients } });
    if (error) console.error(`director-mail (anotar a #${t.number}):`, error.message);
    sent.push(Number(t.number));
    await sleep(PACE_MS);
  }
  return { ok: true, adopted, sent, failed };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors, status: 204 });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  try {
    // a porta da agenda (o banco chama a cada minuto, com a chave interna do cofre)
    const internalKey = req.headers.get('x-internal-key');
    if (internalKey) {
      const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: valid } = await admin.rpc('check_internal_key', { p_key: internalKey });
      if (valid !== true) return json({ ok: false, error: 'unauthorized' }, 401);
      const routineKey = Deno.env.get('RESEND_API_KEY') || Deno.env.get('resend');
      if (!routineKey) return json({ ok: false, error: 'no_key' });
      const routine = ((await req.json().catch(() => ({}))) ?? {}) as Raw;
      if (routine.action !== 'transmission_dispatch') return json({ ok: false, error: 'action' }, 400);
      return json(await transmissionDispatch(admin, routineKey));
    }

    const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // a porta: só a Conta Diretor passa (a função do banco confere a sessão)
    const { error: gate } = await db.rpc('director_mail_known', { p_ids: [] });
    if (gate) return json({ ok: false, error: 'not_director' }, 403);

    const key = Deno.env.get('RESEND_API_KEY') || Deno.env.get('resend');
    if (!key) return json({ ok: false, error: 'no_key' });

    const body = ((await req.json().catch(() => ({}))) ?? {}) as Raw;
    if (body.action === 'sync') return json(await sync(db, key));
    if (body.action === 'send') return json(await send(db, key, body));
    if (body.action === 'attachment') return json(await attachment(db, key, body));
    if (body.action === 'transmission_test') return json(await transmissionTest(db, key, body, (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')));
    if (body.action === 'transmission_send') return json(await transmissionSend(db, key, body));
    if (body.action === 'transmission_cancel') return json(await transmissionCancel(db, key, body));
    if (body.action === 'transmission_status') return json(await transmissionStatus(db, key, body));
    return json({ ok: false, error: 'action' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error);
    console.error('director-mail:', message);
    // o erro do Resend vai inteiro para a tela do Diretor (ex.: domínio sem
    // recebimento); os do banco que a tela sabe explicar também
    if (/^(not_director|need_recent_code|locked|not_found|incomplete|too_long|bad_[a-z_]+)$/.test(message)) return json({ ok: false, error: message }, 200);
    return json({ ok: false, error: message.startsWith('resend_') ? message : 'failed' }, 200);
  }
});
