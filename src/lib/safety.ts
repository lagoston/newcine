// Denunciar e bloquear (10/12/2026; claude/denunciar-e-bloquear.md).
//
// O mínimo que a Play pede para apps com conteúdo de pessoas: denunciar
// conteúdo e pessoas, bloquear pessoas e uma fila de moderação (o Diretor).
// O banco confere tudo (report_content, block_user… — migração
// 20261210190000_denunciar_e_bloquear.sql); aqui só as chamadas e uma lista
// de bloqueados guardada na sessão.

import { supabase } from './supabase';

export type ReportKind = 'user' | 'review' | 'whisper' | 'story_comment' | 'ai_text';
export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'hate'
  | 'sexual'
  | 'violence'
  | 'minor_safety'
  | 'impersonation'
  | 'misinformation'
  | 'other';

export interface ReportTarget {
  kind: ReportKind;
  // de quem é o conteúdo (o banco preenche sozinho em resenha, comentário e sussurro)
  targetUserId?: string | null;
  // id do conteúdo (resenha, comentário, sussurro) ou um rótulo (texto da IA)
  targetRef?: string | null;
  // o que a pessoa está vendo (reserva, quando o banco não tem como conferir)
  excerpt?: string | null;
  // @nome de quem escreveu, só para a tela
  username?: string | null;
}

export interface ReportResult {
  ok: boolean;
  duplicate?: boolean;
  error?: string;
}

export async function reportContent(target: ReportTarget, reason: ReportReason, details: string): Promise<ReportResult> {
  const { data, error } = await supabase.rpc('report_content', {
    p_kind: target.kind,
    p_reason: reason,
    p_target_user: target.targetUserId ?? null,
    p_target_ref: target.targetRef ?? null,
    p_excerpt: target.excerpt ? target.excerpt.slice(0, 1000) : null,
    p_details: details.trim().slice(0, 500) || null,
  });
  if (error) return { ok: false, error: error.message };
  const result = (data ?? {}) as ReportResult;
  return { ok: !!result.ok, duplicate: !!result.duplicate, error: result.error };
}

export interface BlockedUser {
  id: string;
  username: string | null;
  avatar_url: string | null;
  blocked_at: string;
}

const BLOCKS_EVENT = 'co:blocks-changed';
let blocksPromise: Promise<BlockedUser[]> | null = null;
let blocksOwner: string | null = null;

// A lista de quem `me` bloqueou (guardada até mudar ou trocar de conta).
export function getMyBlocks(me: string, force = false): Promise<BlockedUser[]> {
  if (!blocksPromise || force || blocksOwner !== me) {
    blocksOwner = me;
    blocksPromise = (async () => {
      const { data, error } = await supabase.rpc('get_my_blocks');
      if (error) {
        blocksPromise = null;
        throw error;
      }
      return (Array.isArray(data) ? data : []) as BlockedUser[];
    })();
  }
  return blocksPromise;
}

function changed() {
  blocksPromise = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BLOCKS_EVENT));
}

export function onBlocksChanged(listener: () => void): () => void {
  window.addEventListener(BLOCKS_EVENT, listener);
  return () => window.removeEventListener(BLOCKS_EVENT, listener);
}

export async function blockUser(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('block_user', { p_user: userId });
  if (error || !(data as { ok?: boolean } | null)?.ok) return false;
  changed();
  return true;
}

export async function unblockUser(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('unblock_user', { p_user: userId });
  if (error || !(data as { ok?: boolean } | null)?.ok) return false;
  changed();
  return true;
}
