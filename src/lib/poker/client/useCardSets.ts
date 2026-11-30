/**
 * Os conjuntos de cartas dos oráculos na Coleção do Pôster Poker (30/11/2026):
 * quais a pessoa pode usar, o que falta para os outros e a troca.
 *
 * A regra é a de sempre e mora no banco (cosmetic_requirements +
 * set_user_cosmetic, que confere antes de gravar): Verão e Bloody Mary pedem
 * Premium e a tag (🤿 Trailblazer, 🩸 Bloody Mary). A tela só espelha a regra para
 * mostrar o cadeado e o progresso; quem decide é o servidor.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth';
import { useDirector } from '../../../contexts/DirectorContext';
import { supabase } from '../../supabase';
import { patchMyProfile } from '../../data';
import { PROGRESSION_TAGS } from '../../tags';
import { fetchMyTagProgress } from '../../tagProgress';
import { CARD_SETS, cardSetOf, type CardSet, type CardSetId } from './cardSets';

export interface CardSetState {
  set: CardSet;
  /** em uso agora */
  active: boolean;
  /** pode usar */
  unlocked: boolean;
  /** falta o Premium */
  needsPremium: boolean;
  /** a tag que libera (null no clássico) e o progresso nela */
  tag: { emoji: string; name: string; have: number; need: number; met: boolean } | null;
}

export interface UseCardSets {
  states: CardSetState[];
  /** o progresso das tags ainda está chegando (os cadeados podem mudar) */
  loading: boolean;
  saving: CardSetId | null;
  /** troca o conjunto; devolve se gravou */
  apply: (id: CardSetId) => Promise<boolean>;
}

export function useCardSets(cardStyle: string, onChange: (style: string) => void): UseCardSets {
  const { session, isPremium } = useAuth();
  const { isDirector } = useDirector();
  const uid = session?.user?.id ?? null;
  const [progress, setProgress] = useState<Record<string, number> | null>(null);
  const [saving, setSaving] = useState<CardSetId | null>(null);

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    fetchMyTagProgress(uid)
      .then((p) => alive && setProgress(p.basic ?? {}))
      .catch(() => alive && setProgress({}));
    return () => {
      alive = false;
    };
  }, [uid]);

  const current = cardSetOf(cardStyle);
  const states = useMemo<CardSetState[]>(
    () =>
      CARD_SETS.map((set) => {
        const def = set.tag ? PROGRESSION_TAGS.find((tag) => tag.name === set.tag) : null;
        const have = set.tag ? progress?.[set.tag] ?? 0 : 0;
        const need = def?.minMovies ?? 0;
        const tag = set.tag ? { emoji: def?.emoji ?? '', name: set.tag, have: Math.min(have, need || have), need, met: isDirector || have >= need } : null;
        const needsPremium = set.premium && !isPremium && !isDirector;
        return { set, active: set.id === current, unlocked: !needsPremium && (!tag || tag.met), needsPremium, tag };
      }),
    [progress, isPremium, isDirector, current],
  );

  const apply = useCallback(
    async (id: CardSetId): Promise<boolean> => {
      const set = CARD_SETS.find((item) => item.id === id);
      if (!uid || !set || saving) return false;
      setSaving(id);
      try {
        const { data, error } = await supabase
          .rpc('set_user_cosmetic', { p_user_id: uid, p_category: 'card', p_cosmetic_id: set.style })
          .single();
        if (error || !(data as { success?: boolean } | null)?.success) return false;
        // o resto do site (home, Acervo, contrato da Cobra) lê o perfil guardado
        patchMyProfile({ card_style: set.style });
        onChange(set.style);
        return true;
      } catch {
        return false;
      } finally {
        setSaving(null);
      }
    },
    [uid, saving, onChange],
  );

  return { states, loading: progress === null, saving, apply };
}
