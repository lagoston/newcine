// Denúncias (10/12/2026; claude/denunciar-e-bloquear.md): a fila de
// moderação. O que as pessoas denunciaram (perfil, resenha, comentário,
// sussurro, texto do Oráculo), com o trecho guardado na hora, quem denunciou e
// quantas denúncias a conta já tem. Arquivar, marcar como resolvida ou tirar o
// conteúdo do ar. Pede o código do app autenticador (nível 2), como o Correio.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, CheckCircle2, Loader2, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import DirectorPage from '../components/director/DirectorPage';
import DirectorMfaCard from '../components/director/DirectorMfaCard';
import { PANEL, BRASS, useDirectorLang } from '../lib/directorUi';
import { useDirector } from '../contexts/DirectorContext';
import { supabase } from '../lib/supabase';
import { PAPER, MIST, FOCUS_RING } from '../lib/oracleTheme';

interface ReportRow {
  id: number;
  kind: 'user' | 'review' | 'whisper' | 'story_comment' | 'ai_text';
  reason: string;
  details: string | null;
  excerpt: string | null;
  target_ref: string | null;
  status: 'open' | 'dismissed' | 'actioned';
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
  reporter: { id: string; username: string } | null;
  target: { id: string; username: string; avatar_url: string | null } | null;
  target_reports: number;
}

const COPY = {
  pt: {
    title: 'Denúncias',
    lead: 'O que as pessoas denunciaram. O trecho é o que estava escrito na hora da denúncia. "Tirar do ar" apaga a resenha ou o sussurro, retira o comentário, ou, num perfil, apaga a bio e troca a foto por um avatar padrão.',
    open: 'Abertas',
    all: 'Todas',
    reload: 'Atualizar',
    empty: 'Nenhuma denúncia aqui.',
    by: 'denunciado por',
    reports: (n: number) => (n === 1 ? '1 denúncia contra esta conta' : `${n} denúncias contra esta conta`),
    dismiss: 'Arquivar',
    resolve: 'Resolvida',
    remove: 'Tirar do ar',
    confirmRemove: 'Tirar do ar? Não tem desfazer.',
    done: 'Feito.',
    error: 'Não deu certo.',
    status: { open: 'aberta', dismissed: 'arquivada', actioned: 'resolvida' },
    kinds: { user: 'Perfil', review: 'Resenha', whisper: 'Sussurro', story_comment: 'Comentário', ai_text: 'Texto do Oráculo' },
    reasons: {
      spam: 'spam', harassment: 'assédio', hate: 'ódio', sexual: 'sexual', violence: 'violência',
      minor_safety: 'menor em risco', impersonation: 'falsidade', misinformation: 'informação falsa', other: 'outro',
    } as Record<string, string>,
  },
  en: {
    title: 'Reports',
    lead: 'What people reported. The excerpt is what was written when the report was made. "Take down" deletes the review or whisper, removes the comment or, on a profile, clears the bio and resets the photo to a default avatar.',
    open: 'Open',
    all: 'All',
    reload: 'Refresh',
    empty: 'No reports here.',
    by: 'reported by',
    reports: (n: number) => (n === 1 ? '1 report against this account' : `${n} reports against this account`),
    dismiss: 'Dismiss',
    resolve: 'Resolved',
    remove: 'Take down',
    confirmRemove: 'Take it down? There is no undo.',
    done: 'Done.',
    error: 'That didn’t work.',
    status: { open: 'open', dismissed: 'dismissed', actioned: 'resolved' },
    kinds: { user: 'Profile', review: 'Review', whisper: 'Whisper', story_comment: 'Comment', ai_text: 'Oracle text' },
    reasons: {
      spam: 'spam', harassment: 'harassment', hate: 'hate', sexual: 'sexual', violence: 'violence',
      minor_safety: 'minor at risk', impersonation: 'impersonation', misinformation: 'misinformation', other: 'other',
    } as Record<string, string>,
  },
};

export default function DirectorReports() {
  const director = useDirector();
  const lang = useDirectorLang();
  const c = COPY[lang];
  const canUse = director.isDirector && director.mfa;
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase.rpc('director_reports_list', { p_status: filter, p_limit: 150 });
    if (error) {
      toast.error(c.error);
      setRows([]);
      return;
    }
    setRows((Array.isArray(data) ? data : []) as ReportRow[]);
  }, [filter, c.error]);

  useEffect(() => {
    if (canUse) load();
  }, [canUse, load]);

  const resolve = async (row: ReportRow, status: 'dismissed' | 'actioned', remove = false) => {
    setBusy(row.id);
    const { error } = await supabase.rpc('director_report_resolve', { p_id: row.id, p_status: status, p_note: null, p_remove: remove });
    setBusy(null);
    setConfirmId(null);
    if (error) {
      toast.error(c.error);
      return;
    }
    toast.success(c.done);
    load();
  };

  if (!canUse) {
    return (
      <DirectorPage title={c.title} lead={c.lead}>
        <DirectorMfaCard lang={lang} need={2} className="mt-6" style={PANEL} />
      </DirectorPage>
    );
  }

  const chip = `inline-flex items-center gap-1.5 h-10 min-h-0 px-3.5 rounded-full text-xs font-semibold disabled:opacity-40 ${FOCUS_RING}`;
  const dateFmt = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <DirectorPage title={c.title} lead={c.lead}>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {(['open', 'all'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={chip}
            style={{ color: filter === value ? '#1A1408' : PAPER, background: filter === value ? BRASS : 'rgba(255,255,255,0.06)' }}
          >
            {value === 'open' ? c.open : c.all}
          </button>
        ))}
        <button type="button" onClick={load} className={`${chip} ml-auto`} style={{ color: PAPER, background: 'rgba(255,255,255,0.06)' }}>
          <RotateCw className="w-3.5 h-3.5" aria-hidden />
          {c.reload}
        </button>
      </div>

      {rows === null ? (
        <div className="mt-10 grid place-items-center">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: MIST }} aria-hidden />
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-8 text-sm" style={{ color: MIST }}>{c.empty}</p>
      ) : (
        <ul className="mt-5 space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-2xl p-4 sm:p-5" style={PANEL}>
              <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: MIST }}>
                <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: 'rgba(245,196,81,0.15)', color: BRASS }}>
                  {c.kinds[row.kind]}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-200 font-semibold">{c.reasons[row.reason] ?? row.reason}</span>
                <span>{dateFmt.format(new Date(row.created_at))}</span>
                <span>· {c.status[row.status]}</span>
              </div>

              <p className="mt-3 text-sm" style={{ color: PAPER }}>
                {row.target ? (
                  <Link to={`/profile/${encodeURIComponent(row.target.username)}`} className={`inline min-h-0 min-w-0 font-semibold underline underline-offset-2 ${FOCUS_RING}`}>
                    @{row.target.username}
                  </Link>
                ) : (
                  <span className="font-semibold">{row.kind === 'ai_text' ? 'Oráculo' : '—'}</span>
                )}
                {row.reporter && (
                  <span style={{ color: MIST }}> · {c.by} @{row.reporter.username}</span>
                )}
              </p>
              {row.target && row.target_reports > 1 && (
                <p className="mt-1 text-xs text-amber-200">{c.reports(row.target_reports)}</p>
              )}

              {row.excerpt && (
                <blockquote className="mt-3 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line break-words bg-white/[0.04] ring-1 ring-white/10" style={{ color: PAPER }}>
                  {row.excerpt}
                </blockquote>
              )}
              {row.details && (
                <p className="mt-2 text-sm italic" style={{ color: MIST }}>“{row.details}”</p>
              )}

              {row.status === 'open' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => resolve(row, 'dismissed')} disabled={busy === row.id} className={chip} style={{ color: PAPER, background: 'rgba(255,255,255,0.06)' }}>
                    <Archive className="w-3.5 h-3.5" aria-hidden />
                    {c.dismiss}
                  </button>
                  <button type="button" onClick={() => resolve(row, 'actioned')} disabled={busy === row.id} className={chip} style={{ color: PAPER, background: 'rgba(255,255,255,0.06)' }}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden />
                    {c.resolve}
                  </button>
                  {row.kind !== 'ai_text' && (
                    confirmId === row.id ? (
                      <button type="button" onClick={() => resolve(row, 'actioned', true)} disabled={busy === row.id} className={chip} style={{ color: '#fff', background: 'rgba(225,29,72,0.8)' }}>
                        {busy === row.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Trash2 className="w-3.5 h-3.5" aria-hidden />}
                        {c.confirmRemove}
                      </button>
                    ) : (
                      <button type="button" onClick={() => setConfirmId(row.id)} disabled={busy === row.id} className={chip} style={{ color: '#FDA4AF', background: 'rgba(225,29,72,0.12)' }}>
                        <Trash2 className="w-3.5 h-3.5" aria-hidden />
                        {c.remove}
                      </button>
                    )
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </DirectorPage>
  );
}
