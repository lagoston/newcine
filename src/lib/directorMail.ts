import { supabase } from './supabase';

// O Correio da Conta Diretor (01/12/2026): as mensagens do support@cineoracle.com.
// Ler, arquivar e marcar: funções do banco (director_mail_*, só a Conta
// Diretor). Buscar o que chegou e responder: a função de borda director-mail,
// que fala com o Resend. Ver supabase/migrations/20261201230000_correio_do_diretor.sql.

export type MailBox = 'in' | 'sent' | 'archived';

export interface MailRow {
  id: string;
  direction: 'in' | 'out';
  from_addr: string;
  from_name: string | null;
  to_addrs: string[];
  subject: string;
  snippet: string;
  at: string;
  read: boolean;
  replied: boolean;
  archived: boolean;
  thread_id: string | null;
  attachments: number;
}

export interface MailAttachment {
  id: string;
  filename: string | null;
  content_type: string | null;
  size: number | null;
}

export interface MailMessage extends Omit<MailRow, 'attachments'> {
  cc_addrs: string[];
  reply_to: string[];
  message_id: string | null;
  text_body: string | null;
  html_body: string | null;
  attachments: MailAttachment[];
  thread: (MailRow & { text_body: string | null })[];
}

export async function fetchMailList(box: MailBox, before?: string): Promise<{ items: MailRow[]; unread: number }> {
  const { data, error } = await supabase.rpc('director_mail_list', { p_box: box, p_before: before ?? null, p_limit: 40 });
  if (error) throw error;
  const d = (data ?? {}) as { items?: MailRow[]; unread?: number };
  return { items: d.items ?? [], unread: Number(d.unread) || 0 };
}

export async function fetchMail(id: string): Promise<MailMessage> {
  const { data, error } = await supabase.rpc('director_mail_get', { p_id: id });
  if (error) throw error;
  return data as MailMessage;
}

export async function setMail(id: string, change: { archived?: boolean; read?: boolean }): Promise<void> {
  const { error } = await supabase.rpc('director_mail_set', { p_id: id, p_archived: change.archived ?? null, p_read: change.read ?? null });
  if (error) throw error;
}

interface MailCall {
  ok: boolean;
  error?: string;
  added?: number;
  id?: string;
  url?: string | null;
  filename?: string | null;
}

async function call(body: Record<string, unknown>): Promise<MailCall> {
  const { data, error } = await supabase.functions.invoke('director-mail', { body });
  if (error) throw error;
  return (data ?? { ok: false, error: 'failed' }) as MailCall;
}

export const syncMail = () => call({ action: 'sync' });
export const sendMail = (message: { to: string[]; subject: string; text: string; replyOf?: string | null }) => call({ action: 'send', ...message });
export const mailAttachment = (id: string, attachmentId: string) => call({ action: 'attachment', id, attachmentId });
