import { supabase } from '../supabase';
import type { GuideState } from './types';

// O que o Guia dos Oráculos guarda (01/12/2026).
//
// No banco (guide_progress, via get_guide_state e guide_mark): o que a pessoa
// já ouviu, se desligou e se formou. Vale no site e no app.
// No aparelho, duas chaves:
//   • cineoracle:guide-end:<id> = 'done' | 'off': o porteiro do App.tsx lê só
//     isto, sem pedir nada ao banco. Quem já se formou, desligou ou é veterano
//     nunca mais baixa o guia neste aparelho;
//   • cineoracle:guide:<id>: o espelho do que já foi ouvido (para decidir na
//     hora, antes da resposta do banco) e duas contas pequenas: quantas vezes a
//     pessoa chegou à home e quantas dicas seguidas ela ignorou.

export const GUIDE_EVENT = 'cineoracle:guide';
const endKey = (userId: string) => `cineoracle:guide-end:${userId}`;
const mirrorKey = (userId: string) => `cineoracle:guide:${userId}`;

export interface GuideMirror {
  seen: string[];
  homes: number;
  ignored: number;
}

export function readMirror(userId: string): GuideMirror {
  try {
    const raw = JSON.parse(window.localStorage.getItem(mirrorKey(userId)) || '{}');
    return {
      seen: Array.isArray(raw.seen) ? raw.seen.filter((k: unknown) => typeof k === 'string') : [],
      homes: Number(raw.homes) || 0,
      ignored: Number(raw.ignored) || 0,
    };
  } catch {
    return { seen: [], homes: 0, ignored: 0 };
  }
}

export function writeMirror(userId: string, mirror: GuideMirror): void {
  try {
    window.localStorage.setItem(mirrorKey(userId), JSON.stringify(mirror));
  } catch {
    // sem armazenamento (aba anônima): o banco continua sabendo
  }
}

// Fecha (ou reabre, com null) o guia neste aparelho e avisa o porteiro.
export function setGuideEnd(userId: string, end: 'done' | 'off' | null): void {
  try {
    if (end) window.localStorage.setItem(endKey(userId), end);
    else window.localStorage.removeItem(endKey(userId));
  } catch {
    // idem
  }
  window.dispatchEvent(new Event(GUIDE_EVENT));
}

export function readGuideEnd(userId: string): string | null {
  try {
    return window.localStorage.getItem(endKey(userId));
  } catch {
    return null;
  }
}

const parse = (raw: unknown): GuideState | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return {
    rated: Number(r.rated) || 0,
    watch: Number(r.watch) || 0,
    shelf: Number(r.shelf) || 0,
    moods: Number(r.moods) || 0,
    persona: r.persona === true,
    createdAt: typeof r.created_at === 'string' ? r.created_at : null,
    seen: Array.isArray(r.seen) ? (r.seen as unknown[]).filter((k): k is string => typeof k === 'string') : [],
    off: r.off === true,
    done: r.done === true,
    firstAt: typeof r.first_at === 'string' ? r.first_at : null,
  };
};

export async function fetchGuideState(): Promise<GuideState | null> {
  const { data, error } = await supabase.rpc('get_guide_state');
  if (error) throw error;
  return parse(data);
}

export async function markGuide(keys: string[], options: { off?: boolean; done?: boolean; reset?: boolean } = {}): Promise<GuideState | null> {
  const { data, error } = await supabase.rpc('guide_mark', {
    p_keys: keys,
    p_off: options.off ?? null,
    p_done: options.done ?? null,
    p_reset: options.reset ?? false,
  });
  if (error) throw error;
  return parse(data);
}
