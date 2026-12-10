// A gaveta de denúncia (10/12/2026; claude/denunciar-e-bloquear.md).
// Escolher o motivo, contar mais (opcional) e enviar. Depois do envio, para
// conteúdo de uma pessoa, oferece bloquear a pessoa ali mesmo.
import { useState } from 'react';
import { Check, Flag, Loader2, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import OracleSheet from '../OracleSheet';
import { PAPER, MIST } from '../../lib/oracleTheme';
import { blockUser, reportContent, type ReportReason, type ReportTarget } from '../../lib/safety';
import { REASONS_BY_KIND, useSafetyCopy } from './safetyCopy';

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300';
const ghostButton = `inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-sm font-medium border border-white/15 hover:border-white/35 hover:bg-white/5 transition disabled:opacity-50 ${focusRing}`;
const primaryButton = `inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-rose-600 to-fuchsia-600 hover:brightness-110 transition disabled:opacity-50 ${focusRing}`;

interface ReportSheetProps {
  open: boolean;
  onClose: () => void;
  target: ReportTarget;
}

export default function ReportSheet({ open, onClose, target }: ReportSheetProps) {
  const c = useSafetyCopy();
  const reasons = REASONS_BY_KIND[target.kind];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<null | 'new' | 'duplicate'>(null);
  const [blocking, setBlocking] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const canBlock = target.kind !== 'ai_text' && !!target.targetUserId && !!target.username;

  const send = async () => {
    if (!reason || sending) return;
    setSending(true);
    const result = await reportContent(target, reason, details);
    setSending(false);
    if (!result.ok) {
      toast.error(result.error === 'rate_limited' ? c.limit : c.error);
      return;
    }
    setSent(result.duplicate ? 'duplicate' : 'new');
  };

  const block = async () => {
    if (!target.targetUserId || blocking) return;
    setBlocking(true);
    const ok = await blockUser(target.targetUserId);
    setBlocking(false);
    if (!ok) {
      toast.error(c.blockError);
      return;
    }
    setBlocked(true);
    toast.success(c.blockDone(target.username ?? ''));
  };

  const footer = sent ? (
    <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
      {canBlock && !blocked && (
        <button type="button" onClick={block} disabled={blocking} className={ghostButton} style={{ color: PAPER }}>
          {blocking ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ShieldOff className="w-4 h-4 text-rose-300" aria-hidden />}
          {c.block} @{target.username}
        </button>
      )}
      <button type="button" onClick={onClose} className={ghostButton} style={{ color: PAPER }}>
        {c.close}
      </button>
    </div>
  ) : (
    <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
      <button type="button" onClick={onClose} className={ghostButton} style={{ color: PAPER }}>
        {c.cancel}
      </button>
      <button type="button" onClick={send} disabled={!reason || sending} className={primaryButton}>
        {sending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Flag className="w-4 h-4" aria-hidden />}
        {sending ? c.sending : c.send}
      </button>
    </div>
  );

  return (
    <OracleSheet
      open={open}
      onClose={onClose}
      title={sent ? c.sentTitle : c.sheetTitle[target.kind]}
      subtitle={sent ? undefined : target.kind === 'ai_text' ? c.aiSubtitle : c.sheetSubtitle}
      size="md"
      footer={footer}
      contentKey={sent ? 'sent' : 'form'}
      bodyClassName="px-5 sm:px-6 py-4"
    >
      {sent ? (
        <div className="flex items-start gap-3">
          <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/30">
            <Check className="w-5 h-5 text-emerald-300" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] leading-relaxed" style={{ color: PAPER }}>
              {sent === 'duplicate' ? c.duplicateBody : c.sentBody}
            </p>
            {canBlock && !blocked && (
              <p className="mt-2 text-sm" style={{ color: MIST }}>{c.blockOffer(target.username ?? '')}</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {(target.username || target.excerpt) && (
            <div className="rounded-xl px-3.5 py-3 bg-white/[0.04] ring-1 ring-white/10">
              {target.username && (
                <p className="text-xs font-semibold" style={{ color: MIST }}>{c.whoLabel(target.username)}</p>
              )}
              {target.excerpt && (
                <p className="mt-1 text-sm leading-relaxed line-clamp-3" style={{ color: PAPER }}>“{target.excerpt}”</p>
              )}
            </div>
          )}

          <fieldset>
            <legend className="text-sm font-semibold mb-2" style={{ color: PAPER }}>{c.reasonLabel}</legend>
            <div className="grid gap-1.5" role="radiogroup">
              {reasons.map((value) => {
                const selected = reason === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setReason(value)}
                    className={`flex items-center gap-3 min-h-[44px] px-3.5 rounded-lg text-left text-sm transition ring-1 ${
                      selected ? 'bg-rose-500/15 ring-rose-300/50' : 'bg-white/[0.03] ring-white/10 hover:ring-white/25'
                    } ${focusRing}`}
                    style={{ color: PAPER }}
                  >
                    <span
                      className={`grid place-items-center w-4 h-4 shrink-0 rounded-full ring-2 ${selected ? 'ring-rose-300' : 'ring-white/30'}`}
                      aria-hidden
                    >
                      {selected && <span className="w-2 h-2 rounded-full bg-rose-300" />}
                    </span>
                    {c.reasons[value]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="block">
            <span className="text-sm font-semibold" style={{ color: PAPER }}>{c.detailsLabel}</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, 500))}
              rows={3}
              maxLength={500}
              placeholder={c.detailsPlaceholder}
              className={`mt-2 w-full rounded-lg bg-white/[0.04] ring-1 ring-white/10 px-3.5 py-2.5 text-sm resize-none placeholder:text-white/35 ${focusRing}`}
              style={{ color: PAPER }}
            />
            <span className="mt-1 block text-right text-xs tabular-nums" style={{ color: MIST }}>{details.length}/500</span>
          </label>
        </div>
      )}
    </OracleSheet>
  );
}
