import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { AuthShell, AuthHeading } from '../components/AuthUI';
import { MIST, PAPER, VELVET, FOCUS_RING } from '../lib/oracleTheme';

// /auth/confirmar (02/12/2026): confirma o e-mail com o token_hash do Supabase
// ({{ .TokenHash }}) e verifyOtp, no próprio cineoracle.com. Vantagens: o link
// é do site (no Android, o app instalado pode abrir o endereço do próprio
// site) e leitores de e-mail que "abrem" links sozinhos não gastam a
// confirmação. AINDA NÃO USADO pelo modelo do e-mail (supabase/templates/):
// um aparelho com uma versão do site anterior a esta rota manda o endereço
// para a home e a confirmação se perde; o {{ .ConfirmationURL }} confirma no
// Supabase e funciona com qualquer versão. Trocar quando as versões antigas
// tiverem saído de circulação.
//
// No iPhone o link sempre abre no navegador (o app da tela de início não
// divide o login com ele): quem criou a conta no app volta para lá e entra
// sozinho, ou digita o código do e-mail (ver Auth.tsx, CODE_COPY).

const COPY = {
  pt: {
    checking: 'Confirmando o seu e-mail…',
    okTitle: 'E-mail confirmado',
    okLead: 'Tudo certo. Os oráculos estão esperando.',
    go: 'Começar',
    appHint: 'Criou a conta no app da tela de início? Volte para ele: ele entra sozinho.',
    failTitle: 'Esse link não vale mais',
    failLead: 'Ele já foi usado ou venceu. Se a conta já está confirmada, é só entrar.',
    signIn: 'Entrar',
  },
  en: {
    checking: 'Confirming your e-mail…',
    okTitle: 'E-mail confirmed',
    okLead: 'All set. The oracles are waiting.',
    go: 'Start',
    appHint: 'Created the account in the home screen app? Go back to it: it signs in by itself.',
    failTitle: 'This link no longer works',
    failLead: 'It was already used or has expired. If the account is confirmed, just sign in.',
    signIn: 'Sign in',
  },
};

const TYPES: EmailOtpType[] = ['email', 'signup', 'invite', 'magiclink', 'recovery', 'email_change'];

export default function ConfirmEmail() {
  const { i18n } = useTranslation();
  const c = COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshSession } = useAuth();
  const [state, setState] = useState<'checking' | 'ok' | 'fail'>('checking');
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const tokenHash = params.get('token_hash') || '';
    const raw = (params.get('type') || 'email') as EmailOtpType;
    const type = TYPES.includes(raw) ? raw : 'email';
    // tira o token do endereço (histórico, captura de tela)
    window.history.replaceState(null, '', '/auth/confirmar');
    if (!tokenHash) {
      setState('fail');
      return;
    }
    supabase.auth
      .verifyOtp({ token_hash: tokenHash, type })
      .then(async ({ error }) => {
        if (error) throw error;
        await refreshSession();
        setState('ok');
      })
      .catch((error) => {
        console.error('Confirmar o e-mail:', error);
        setState('fail');
      });
  }, [params, refreshSession]);

  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const button = `inline-flex items-center justify-center w-full h-12 rounded-xl text-base font-semibold ${FOCUS_RING}`;

  return (
    <AuthShell>
      {state === 'checking' && (
        <p className="flex items-center gap-3 text-base" style={{ color: MIST }} aria-live="polite">
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
          {c.checking}
        </p>
      )}
      {state === 'ok' && (
        <div data-confirmed>
          <span className="w-14 h-14 rounded-2xl grid place-items-center ring-1 ring-emerald-300/30 mb-6 text-emerald-200" style={{ background: VELVET }}>
            <CheckCircle2 className="w-7 h-7" aria-hidden />
          </span>
          <AuthHeading title={c.okTitle} subtitle={c.okLead} />
          <button type="button" onClick={() => navigate('/', { replace: true })} className={`${button} mt-8 text-white bg-gradient-to-r from-violet-600 to-fuchsia-600`}>
            {c.go}
          </button>
          {ios && !standalone && (
            <p className="mt-4 text-sm leading-relaxed" style={{ color: MIST }}>
              {c.appHint}
            </p>
          )}
        </div>
      )}
      {state === 'fail' && (
        <div data-confirm-failed>
          <span className="w-14 h-14 rounded-2xl grid place-items-center ring-1 ring-amber-300/30 mb-6 text-amber-200" style={{ background: VELVET }}>
            <MailWarning className="w-7 h-7" aria-hidden />
          </span>
          <AuthHeading title={c.failTitle} subtitle={c.failLead} />
          <button
            type="button"
            onClick={() => navigate(user ? '/' : '/auth', { replace: true })}
            className={`${button} mt-8 ring-1 ring-white/15 hover:bg-white/5`}
            style={{ color: PAPER }}
          >
            {user ? c.go : c.signIn}
          </button>
        </div>
      )}
    </AuthShell>
  );
}
