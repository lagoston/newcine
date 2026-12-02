// O Correio da Conta Diretor (01/12/2026): busca no Resend o que chegou ao
// support@cineoracle.com e manda as respostas.
//
// Pedido do Bruno (01/12/2026, 19h06): "Adicione uma central de e-mails na
// conta diretor, referente ao support@cineoracle.com [...] Primeiramente algo
// apenas para ler e responder, futuramente podemos fazer e-mail de campanhas,
// propagandas, recomendações mensais, etc".
//
// Quem pode: só a Conta Diretor. Esta função não usa a chave de serviço do
// banco: ela fala com o banco com o token de quem chamou, e todas as funções
// director_mail_* conferem is_director(2) (migração 20261201230000). A única
// coisa secreta aqui é a chave do Resend.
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors, status: 204 });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  try {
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
    return json({ ok: false, error: 'action' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('director-mail:', message);
    // o erro do Resend vai inteiro para a tela do Diretor (ex.: domínio sem recebimento)
    return json({ ok: false, error: message.startsWith('resend_') ? message : 'failed' }, 200);
  }
});
