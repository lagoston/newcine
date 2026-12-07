import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { AuthHeading, AuthField, AuthError, AuthSubmit, AuthTextButton } from './AuthUI';
import { VELVET, PAPER, MIST } from '../lib/oracleTheme';
import { supabase } from '../lib/supabase';

// Entrar com um código no e-mail, sem senha (06/12/2026). Pedido do Bruno,
// junto com a porta dos reels: "como a pessoa vai entrar depois no CineOracle
// se ela não criou senha?". Quem criou a conta pela porta (só e-mail + código)
// abre a conta em qualquer aparelho do mesmo jeito: e-mail → código de 6
// dígitos → dentro. Também serve para quem esqueceu a senha e só quer entrar.
//
// Não cria conta: shouldCreateUser: false. O e-mail que chega é o modelo
// "Magic Link" do Supabase, que precisa ter o {{ .Token }} (o modelo novo está
// em supabase/templates/link-magico.html; sem ele chega só um link).
// Textos aqui e não no pt.json, como os do resto da tela de entrar.
const COPY = {
  pt: {
    open: 'Entrar com um código no e-mail (sem senha)',
    back: 'Entrar com a senha',
    title: 'Entrar com código',
    lead: 'Digite o e-mail da sua conta. Chega um código de 6 dígitos, sem precisar de senha.',
    email: 'E-mail da conta',
    emailPlaceholder: 'voce@email.com',
    send: 'Mandar o código',
    sending: 'Mandando…',
    sentTo: (email: string) => `Mandamos um código para ${email}. Pode levar um minuto; se não aparecer, olhe o spam.`,
    code: 'Código do e-mail',
    enter: 'Entrar',
    entering: 'Entrando…',
    change: 'Trocar o e-mail',
    resend: 'Mandar de novo',
    resendIn: (s: number) => `Mandar de novo em ${s} s`,
    badEmail: 'Esse e-mail não parece certo.',
    noAccount: 'Não achamos uma conta com esse e-mail. Confira o endereço ou crie uma conta.',
    wrongCode: 'Esse código não confere ou já venceu. Confira o e-mail mais recente ou peça outro.',
    tooMany: 'Muitos pedidos agora. Espere um minuto e tente de novo.',
    generic: 'Algo deu errado. Tente de novo em instantes.',
  },
  en: {
    open: 'Sign in with a code by e-mail (no password)',
    back: 'Sign in with password',
    title: 'Sign in with a code',
    lead: "Type your account's e-mail. You'll get a 6-digit code, no password needed.",
    email: 'Account e-mail',
    emailPlaceholder: 'you@email.com',
    send: 'Send me the code',
    sending: 'Sending…',
    sentTo: (email: string) => `We sent a code to ${email}. It can take a minute; if it doesn't show up, check spam.`,
    code: 'Code from the e-mail',
    enter: 'Sign in',
    entering: 'Signing in…',
    change: 'Change e-mail',
    resend: 'Send again',
    resendIn: (s: number) => `Send again in ${s} s`,
    badEmail: "That e-mail doesn't look right.",
    noAccount: "We couldn't find an account with that e-mail. Check it or create an account.",
    wrongCode: "That code doesn't match or has expired. Check the latest e-mail or ask for another one.",
    tooMany: 'Too many requests right now. Wait a minute and try again.',
    generic: 'Something went wrong. Try again in a moment.',
  },
};

export type CodeSignInCopy = typeof COPY.pt;
export const codeSignInCopy = (language?: string): CodeSignInCopy => (language?.startsWith('pt') ? COPY.pt : COPY.en);

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const RESEND_SECONDS = 60;

export default function AuthCodeSignIn({
  language,
  initialEmail = '',
  onBack,
  onSignedIn,
}: {
  language?: string;
  initialEmail?: string;
  onBack: () => void;
  onSignedIn: () => Promise<void> | void;
}) {
  const copy = codeSignInCopy(language);
  const [email, setEmail] = useState(initialEmail.includes('@') ? initialEmail.trim() : '');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
  }, [step]);

  // O Supabase responde em inglês; aqui vira a frase da tela.
  const explain = (err: unknown): string => {
    const e = err as { message?: string; status?: number; code?: string } | null;
    const m = (e?.message || '').toLowerCase();
    if (e?.code === 'otp_disabled' || m.includes('signups not allowed') || m.includes('user not found')) return copy.noAccount;
    if (e?.status === 429 || m.includes('rate limit') || m.includes('too many') || m.includes('for security purposes')) return copy.tooMany;
    if (m.includes('expired') || m.includes('invalid') || m.includes('token')) return copy.wrongCode;
    return copy.generic;
  };

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || cooldown > 0) return;
    const address = email.trim().toLowerCase();
    if (!isValidEmail(address)) {
      setError(copy.badEmail);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/` },
      });
      if (otpError) throw otpError;
      setEmail(address);
      setStep('code');
      setCode('');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      console.error('Entrar com código (mandar):', err);
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = code.replace(/\D/g, '');
    if (busy || token.length < 6) return;
    setBusy(true);
    setError('');
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (verifyError) throw verifyError;
      await onSignedIn();
    } catch (err) {
      console.error('Entrar com código (conferir):', err);
      const message = explain(err);
      setError(message === copy.noAccount || message === copy.generic ? copy.wrongCode : message);
      setBusy(false);
    }
  };

  return (
    <div data-code-signin>
      <AuthTextButton onClick={onBack} disabled={busy} className="inline-flex items-center gap-1.5">
        <ArrowLeft className="w-4 h-4" aria-hidden />
        {copy.back}
      </AuthTextButton>

      <div className="mt-7">
        <AuthHeading title={copy.title} subtitle={step === 'email' ? copy.lead : copy.sentTo(email)} />
      </div>

      {step === 'email' ? (
        <form className="mt-7 space-y-5" onSubmit={sendCode} noValidate>
          <AuthField
            id="code-signin-email"
            type="email"
            inputMode="email"
            label={copy.email}
            icon={Mail}
            value={email}
            onChange={setEmail}
            placeholder={copy.emailPlaceholder}
            autoComplete="email"
            disabled={busy}
            autoFocus
          />
          {error && <AuthError message={error} />}
          <AuthSubmit label={copy.send} loadingLabel={copy.sending} loading={busy} />
        </form>
      ) : (
        <form className="mt-7" onSubmit={verify} noValidate>
          <label htmlFor="code-signin-token" className="block text-sm font-medium mb-2" style={{ color: MIST }}>
            {copy.code}
          </label>
          <div className="flex gap-2">
            <input
              id="code-signin-token"
              ref={codeRef}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 14))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 -]*"
              placeholder="000000"
              size={6}
              disabled={busy}
              className="w-0 min-w-0 flex-1 h-12 rounded-xl px-4 text-xl tracking-[0.3em] tabular-nums outline-none ring-1 ring-white/15 focus:ring-fuchsia-300"
              style={{ background: VELVET, color: PAPER }}
            />
            <button
              type="submit"
              disabled={busy || code.replace(/\D/g, '').length < 6}
              className="shrink-0 h-12 px-5 rounded-xl text-base font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 disabled:opacity-50 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
            >
              {busy ? copy.entering : copy.enter}
            </button>
          </div>
          {error && <div className="mt-4"><AuthError message={error} /></div>}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <AuthTextButton
              onClick={() => {
                setStep('email');
                setError('');
              }}
              disabled={busy}
              style={{ color: MIST }}
            >
              {copy.change}
            </AuthTextButton>
            <AuthTextButton onClick={() => void sendCode()} disabled={busy || cooldown > 0} style={{ color: PAPER }}>
              {cooldown > 0 ? copy.resendIn(cooldown) : copy.resend}
            </AuthTextButton>
          </div>
        </form>
      )}
    </div>
  );
}
