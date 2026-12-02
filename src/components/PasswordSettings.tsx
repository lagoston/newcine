import React, { useId, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../lib/auth';
import { supabase, supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import { FOCUS_RING, MIST, PAPER, PIXEL, VELVET } from '../lib/oracleTheme';

// "Senha", nos Ajustes do Perfil (02/12/2026). Pedido do Bruno: "a
// possibilidade de trocar a senha pelo próprio app, na verdade não temos uma
// opção atual, apenas de maneira indireta através do 'esqueci minha senha'".
//
// Como troca:
//   1. confere a senha atual num cliente de login à parte (sem guardar
//      sessão, com outra chave de armazenamento): o login de conferência não
//      mexe na sessão desta tela nem dispara o "entrou" do app inteiro
//      (lib/auth.tsx recarregaria a abertura);
//   2. a senha nova vai por esse mesmo login recém-feito: se o projeto exigir
//      login recente para trocar senha ("Secure password change"), ele vale;
//   3. a conta sai dos outros aparelhos (signOut 'others' na sessão desta
//      tela, que fica), o que também encerra o login de conferência.
// Quem não lembra a atual recebe o link de sempre por e-mail (/reset-password).
// Textos aqui e não no pt.json (o pt.json vai na abertura do site).

const COPY = {
  pt: {
    title: 'Senha',
    lead: 'A senha que você usa para entrar no CineOracle.',
    open: 'Trocar senha',
    current: 'Senha atual',
    next: 'Senha nova',
    again: 'Repita a senha nova',
    show: 'Mostrar as senhas',
    hide: 'Esconder as senhas',
    save: 'Salvar a senha nova',
    saving: 'Salvando…',
    cancel: 'Cancelar',
    note: 'Ao trocar, a conta sai dos outros aparelhos.',
    forgot: 'Não lembra a atual? Receber um link no e-mail',
    sent: (email: string) => `Link enviado para ${email}.`,
    done: 'Senha trocada.',
    short: 'A senha nova precisa de pelo menos 6 caracteres.',
    mismatch: 'As duas senhas novas não estão iguais.',
    same: 'A senha nova é igual à atual.',
    wrong: 'A senha atual não confere.',
    weak: 'Essa senha é fraca demais. Tente uma mais longa, com letras e números.',
    rate: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.',
    generic: 'Não deu para trocar agora. Tente de novo.',
  },
  en: {
    title: 'Password',
    lead: 'The password you use to sign in to CineOracle.',
    open: 'Change password',
    current: 'Current password',
    next: 'New password',
    again: 'Repeat the new password',
    show: 'Show passwords',
    hide: 'Hide passwords',
    save: 'Save new password',
    saving: 'Saving…',
    cancel: 'Cancel',
    note: 'Changing it signs your account out of other devices.',
    forgot: "Don't remember it? Get a link by e-mail",
    sent: (email: string) => `Link sent to ${email}.`,
    done: 'Password changed.',
    short: 'The new password needs at least 6 characters.',
    mismatch: "The two new passwords don't match.",
    same: 'The new password is the same as the current one.',
    wrong: "The current password doesn't match.",
    weak: 'That password is too weak. Try a longer one, with letters and numbers.',
    rate: 'Too many tries in a row. Wait a bit and try again.',
    generic: "Couldn't change it now. Try again.",
  },
};

type AuthErr = { code?: string; message?: string; status?: number } | null;
const codeOf = (error: AuthErr) => error?.code || error?.message || '';

// um cliente de login só para esta troca (não guarda nada no aparelho)
const checkClient = () =>
  createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'cineoracle-password-check' },
  });

const PasswordSettings: React.FC = () => {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const c = COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];
  const ids = { current: useId(), next: useId(), again: useId(), error: useId() };
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const email = user?.email;
  if (!email) return null;

  const reset = () => {
    setCurrent('');
    setNext('');
    setAgain('');
    setShow(false);
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 6) return setError(c.short);
    if (next !== again) return setError(c.mismatch);
    if (next === current) return setError(c.same);
    setBusy(true);
    setError('');
    try {
      const check = checkClient();
      const login = await check.auth.signInWithPassword({ email, password: current });
      if (login.error) {
        const code = codeOf(login.error);
        setError(/invalid_credentials|invalid login/i.test(code) ? c.wrong : /rate|too many/i.test(code) ? c.rate : c.generic);
        return;
      }
      const update = await check.auth.updateUser({ password: next });
      if (update.error) {
        const code = codeOf(update.error);
        setError(/same_password|should be different/i.test(code) ? c.same : /weak_password|weak/i.test(code) ? c.weak : /rate|too many/i.test(code) ? c.rate : c.generic);
        return;
      }
      // os outros aparelhos (e o login de conferência) saem; esta tela fica
      await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined);
      toast.success(c.done);
      reset();
      setOpen(false);
    } catch (err) {
      console.error('Trocar a senha:', err);
      setError(c.generic);
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      if (err) throw err;
      setSent(true);
    } catch (err) {
      console.error('Link de nova senha:', err);
      setError(/rate|too many/i.test(codeOf(err as AuthErr)) ? c.rate : c.generic);
    } finally {
      setBusy(false);
    }
  };

  const input = `w-full h-12 px-4 rounded-xl ring-1 ring-white/15 focus:ring-2 focus:ring-fuchsia-300/70 outline-none text-[16px]`;
  const field = (id: string, label: string, value: string, set: (v: string) => void, auto: string) => (
    <div>
      <label htmlFor={id} className="block text-sm mb-1.5" style={{ color: MIST }}>
        {label}
      </label>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          if (error) setError('');
        }}
        autoComplete={auto}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? ids.error : undefined}
        className={input}
        style={{ background: VELVET, color: PAPER }}
      />
    </div>
  );

  return (
    <section data-password-settings="">
      <h3 style={{ ...PIXEL, color: PAPER }} className="text-lg leading-none">
        {c.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed" style={{ color: MIST }}>
        {c.lead}
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`mt-3 h-12 px-4 rounded-xl text-sm font-semibold ring-1 ring-white/10 hover:ring-white/25 transition inline-flex items-center gap-2 ${FOCUS_RING}`}
          style={{ background: VELVET, color: PAPER }}
          data-password-open
        >
          <KeyRound className="w-4 h-4" aria-hidden />
          {c.open}
        </button>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3" data-password-form noValidate>
          {/* o e-mail escondido: o chaveiro do celular sabe de qual conta é a senha nova */}
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
          {field(ids.current, c.current, current, setCurrent, 'current-password')}
          {field(ids.next, c.next, next, setNext, 'new-password')}
          {field(ids.again, c.again, again, setAgain, 'new-password')}
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-pressed={show}
            className={`min-h-0 inline-flex items-center gap-1.5 text-sm underline underline-offset-4 ${FOCUS_RING}`}
            style={{ color: MIST }}
          >
            {show ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
            {show ? c.hide : c.show}
          </button>
          {error && (
            <p id={ids.error} role="alert" className="rounded-xl px-3.5 py-2.5 bg-red-500/10 ring-1 ring-red-400/30 text-sm text-red-200" data-password-error>
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button type="submit" disabled={busy || !current || !next || !again} className="px-btn px-btn--primary">
              {busy ? c.saving : c.save}
            </button>
            <button
              type="button"
              onClick={() => {
                reset();
                setOpen(false);
              }}
              className="px-btn"
              style={{ color: PAPER }}
            >
              {c.cancel}
            </button>
          </div>
          <p className="text-xs leading-snug" style={{ color: MIST }}>
            {c.note}
          </p>
          {sent ? (
            <p className="text-sm" style={{ color: PAPER }} aria-live="polite" data-password-sent>
              {c.sent(email)}
            </p>
          ) : (
            <button
              type="button"
              onClick={forgot}
              disabled={busy}
              className={`min-h-0 text-sm underline underline-offset-4 text-left ${FOCUS_RING}`}
              style={{ color: MIST }}
            >
              {c.forgot}
            </button>
          )}
        </form>
      )}
    </section>
  );
};

export default PasswordSettings;
