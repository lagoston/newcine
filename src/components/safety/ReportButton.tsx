// O botão "Denunciar" (10/12/2026; claude/denunciar-e-bloquear.md).
// Pequeno de propósito: a gaveta (ReportSheet) só é baixada quando alguém toca.
// Não aparece para visitante nem no próprio conteúdo.
import { lazy, Suspense, useState } from 'react';
import { Flag } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import type { ReportTarget } from '../../lib/safety';
import { useSafetyCopy } from './safetyCopy';

const ReportSheet = lazy(() => import('./ReportSheet'));

interface ReportButtonProps {
  target: ReportTarget;
  // 'icon': só a bandeirinha (cartões e listas); 'text': bandeira + "Denunciar"
  variant?: 'icon' | 'text';
  className?: string;
  label?: string;
}

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300';

export default function ReportButton({ target, variant = 'icon', className, label }: ReportButtonProps) {
  const { session } = useAuth();
  const c = useSafetyCopy();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const me = session?.user?.id;
  if (!me || (target.targetUserId && target.targetUserId === me)) return null;

  const text = label ?? c.report;
  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setMounted(true);
          setOpen(true);
        }}
        aria-label={variant === 'icon' ? c.reportAria : undefined}
        title={variant === 'icon' ? text : undefined}
        className={
          className ??
          (variant === 'icon'
            ? `inline-grid place-items-center w-9 h-9 rounded-full text-white/45 hover:text-rose-200 hover:bg-white/10 transition ${focusRing}`
            : `inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-white/70 border border-white/15 hover:border-rose-300/50 hover:text-rose-100 transition ${focusRing}`)
        }
      >
        <Flag className="w-4 h-4" aria-hidden />
        {variant === 'text' && <span>{text}</span>}
      </button>
      {mounted && (
        <Suspense fallback={null}>
          <ReportSheet open={open} onClose={() => setOpen(false)} target={target} />
        </Suspense>
      )}
    </>
  );
}
