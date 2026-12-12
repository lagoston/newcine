import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Loader2, Mail, Lock, User, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell, AuthHeading, AuthTabs, AuthField, AuthError, AuthSubmit, AuthTextButton } from '../components/AuthUI';
import { VELVET, PAPER, MIST } from '../lib/oracleTheme';
import { useTranslation } from 'react-i18next';
import { getInvitePreview, getPendingInvite, getPendingInvitePrize, INVITE_REWARD, type InvitePreview } from '../lib/invite';
import { LogoMark } from '../components/Logo';
import { supabase } from '../lib/supabase';
import AuthCodeSignIn, { codeSignInCopy } from '../components/AuthCodeSignIn';

// 02/12/2026: confirmar a conta sem sair do app. Pedido do Bruno (11h55): "Que
// o e-mail optasse por abrir a versão PWA do app 'baixado' pelo usuário ao
// invés de abrir no navegador". No iPhone nenhum link abre o app da tela de
// início (a Apple não deixa; e o app da tela de início nem divide o login com
// o Safari). Então a tela "Verifique seu e-mail" passa a aceitar o CÓDIGO do
// e-mail (o iPhone até sugere o código no teclado), e, se a pessoa confirmar
// pelo link em outro lugar, o app entra sozinho quando ela voltar para ele.
// Textos aqui e não no pt.json: o pt.json vai na abertura do site.
const CODE_COPY = {
  pt: {
    label: 'Código do e-mail',
    lead: 'Digite aqui o código que chegou no e-mail, ou toque no botão do e-mail.',
    confirm: 'Confirmar',
    confirming: 'Confirmando…',
    bad: 'Esse código não confere ou já venceu. Confira o e-mail mais recente ou peça outro.',
    back: 'Confirmou pelo link? Volte para cá e a conta abre na hora.',
  },
  en: {
    label: 'Code from the e-mail',
    lead: 'Type the code from the e-mail here, or tap the button in the e-mail.',
    confirm: 'Confirm',
    confirming: 'Confirming…',
    bad: "That code doesn't match or has expired. Check the latest e-mail or ask for another one.",
    back: 'Confirmed through the link? Come back here and you are in.',
  },
};

// Entrar com o nome de usuário (02/12/2026). Pedido do Bruno: "Vamos permitir
// login com nome de usuário a partir de agora." Um usuário que falou com o
// suporte digitava o @ do perfil no campo de e-mail. Sem "@" no meio, o que foi
// digitado é um nome: o banco (login_email_for_username) confere a senha e só
// então devolve o e-mail da conta, e o login segue pelo e-mail de sempre. Sem
// a senha certa a resposta é a mesma para nome que não existe e senha errada;
// 8 erros em 15 minutos travam o nome (o e-mail continua entrando).
const LOGIN_COPY = {
  pt: {
    label: 'E-mail ou nome de usuário',
    placeholder: 'voce@email.com ou seu_usuario',
    locked: 'Muitas tentativas com esse nome de usuário. Espere 15 minutos ou entre com o e-mail.',
    wrong: 'Nome de usuário ou senha não conferem.',
    empty: 'Digite seu e-mail (ou nome de usuário) e sua senha.',
  },
  en: {
    label: 'E-mail or username',
    placeholder: 'you@email.com or your_username',
    locked: 'Too many tries with this username. Wait 15 minutes or sign in with your e-mail.',
    wrong: "Username or password doesn't match.",
    empty: 'Enter your e-mail (or username) and your password.',
  },
};
// "DomPaulete13" ou "@DomPaulete13" (o @ só na frente) = nome de usuário
const asUsername = (value: string): string | null => {
  const v = value.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{3,20}$/.test(v) ? v : null;
};

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { 
    signIn, 
    signUp, 
    loading, 
    resendVerificationEmail, 
    resetPassword,
    user, 
    refreshSession 
  } = useAuth();
  const { t, i18n } = useTranslation();
  const codeCopy = CODE_COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];
  const loginCopy = LOGIN_COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];

  // Erros do Supabase chegam crus e em inglês ("Invalid login credentials").
  // Traduz só na hora de EXIBIR — a lógica abaixo ainda compara algumas
  // mensagens originais ('Email not verified', 'wait N seconds').
  const translateAuthError = (message?: string): string => {
    const m = (message || '').toLowerCase();
    if (!m) return t('auth.errGeneric');
    // Mensagens do Supabase E as que o lib/auth.tsx já reescreve antes de
    // chegar aqui ("Invalid email or password", "Username is already taken"...).
    if (m.includes('invalid login credentials') || m.includes('invalid email or password')) return t('auth.errInvalidCredentials');
    if (m.includes('already registered')) return t('auth.errEmailTaken');
    if (m.includes('username') && m.includes('taken')) return t('auth.errUsernameTaken');
    if (m.includes('username must be')) return t('auth.errUsernameFormat');
    if (m.includes('failed to create account')) return t('auth.errCreateAccount');
    if (m.includes('failed to sign in')) return t('auth.errGeneric');
    if (m.includes('rate limit') || m.includes('too many') || m.includes('for security purposes')) return t('auth.errRateLimit');
    if (m.includes('invalid format') || m.includes('unable to validate email')) return t('auth.errEmailInvalid');
    if (m.includes('password should be at least')) return t('auth.errPasswordLength');
    if (m.includes('failed to fetch') || m.includes('network')) return t('auth.errNetwork');
    return message as string;
  };
  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  // Authentication flow states
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot-password'>('signin');
  // Entrar com um código no e-mail, sem senha (06/12/2026; components/AuthCodeSignIn).
  // /auth?codigo=1 já abre assim.
  const [codeLogin, setCodeLogin] = useState(() => searchParams.get('codigo') === '1');
  // Convite: quem chegou pelo link de alguém vê quem convidou no cadastro.
  const [inviter, setInviter] = useState<InvitePreview | null>(null);
  useEffect(() => {
    const code = getPendingInvite();
    if (!code) return;
    let alive = true;
    getInvitePreview(code).then((preview) => alive && setInviter(preview));
    return () => {
      alive = false;
    };
  }, []);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    const saved = localStorage.getItem('rememberMe');
    return saved ? JSON.parse(saved) : true;
  });
  
  // UI states
  const [error, setError] = useState('');
  const [showVerificationMessage, setShowVerificationMessage] = useState(false);
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // State tracking refs
  const processedVerifiedParam = useRef(false);
  const resendTimeoutRef = useRef<number>();
  const pollingIntervalRef = useRef<number>();

  useEffect(() => {
    localStorage.setItem('rememberMe', JSON.stringify(rememberMe));
  }, [rememberMe]);
  
  // Check URL for verification parameters and location state
  useEffect(() => {
    const checkUrlAndState = async () => {
      try {
        // Handle location state (from redirects)
        if (location.state) {
          if (location.state.recoveryFailed) {
            console.log('Password recovery failed, showing forgot password form');
            setMode('forgot-password');
          } else if (location.state.resetSuccess) {
            toast.success(t('auth.toastPasswordUpdated'));
          }
        }

        // Check for signup mode parameter
        const signup = searchParams.get('signup');
        if (signup === 'true') {
          setMode('signup');
          // Clean URL without reloading
          window.history.replaceState({}, '', location.pathname);
        }

        // Check for verification parameter
        const verified = searchParams.get('verified');
        if (verified === 'true' && !processedVerifiedParam.current) {
          console.log('🔑 Email verification detected from URL params');
          processedVerifiedParam.current = true;

          // Clean URL without reloading
          window.history.replaceState({}, '', location.pathname);

          toast.success(t('auth.toastEmailVerified'));
          setMode('signin');
          await refreshSession();
        }
      } catch (error) {
        console.error('Error processing URL parameters:', error);
      }
    };
    
    checkUrlAndState();
  }, [searchParams, location, refreshSession]);
  
  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (resendTimeoutRef.current) {
        clearTimeout(resendTimeoutRef.current);
      }
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, []);

  // Reset verification screen when user navigates back to /auth (e.g. via Navbar "Entrar" button)
  useEffect(() => {
    setShowVerificationMessage(false);
    // Não volta pro "Entrar" quando a navegação veio de um link de
    // redefinição inválido/expirado: nesse caso o efeito acima já abriu o
    // "Esqueceu a senha?" e este reset (que roda depois) o sobrescrevia.
    if (searchParams.get('signup') !== 'true' && !(location.state as { recoveryFailed?: boolean } | null)?.recoveryFailed) {
      setMode('signin');
    }
    setCodeLogin(searchParams.get('codigo') === '1');
    setError('');
  }, [location.key, searchParams]);

  // Poll for session while on verification screen (handles same-browser tab confirmation + cross-device)
  useEffect(() => {
    if (!showVerificationMessage) {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = undefined;
      }
      return;
    }

    pollingIntervalRef.current = window.setInterval(async () => {
      await refreshSession();
    }, 4000);

    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = undefined;
      }
    };
  }, [showVerificationMessage, refreshSession]);
  
  // Confirmou pelo link em outro lugar (o Safari, o navegador do app de e-mail,
  // outro aparelho)? Com a senha ainda na memória desta tela, o app tenta entrar
  // sozinho: na volta para ele e a cada 15 s, por até 15 minutos. Enquanto o
  // e-mail não está confirmado, o Supabase recusa em silêncio ("Email not
  // confirmed"); nada é mostrado. (02/12/2026)
  useEffect(() => {
    if (!showVerificationMessage || !password || !email) return;
    const started = Date.now();
    let last = 0;
    let alive = true;
    const attempt = async () => {
      if (!alive || document.hidden || Date.now() - last < 12_000 || Date.now() - started > 15 * 60_000) return;
      last = Date.now();
      const { data } = await supabase.auth.signInWithPassword({ email: email.trim(), password }).catch(() => ({ data: null }));
      if (alive && data?.session) await refreshSession();
    };
    const onBack = () => {
      if (!document.hidden) void attempt();
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    const id = window.setInterval(attempt, 15_000);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      window.clearInterval(id);
    };
  }, [showVerificationMessage, password, email, refreshSession]);

  // O código do e-mail ({{ .Token }} no modelo "Confirm signup" do Supabase).
  const confirmByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = code.replace(/\D/g, '');
    if (token.length < 6 || codeBusy) return;
    setCodeBusy(true);
    setError('');
    try {
      const { error: otpError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (otpError) throw otpError;
      await refreshSession();
    } catch (otpError) {
      console.error('Confirmar pelo código:', otpError);
      setError(codeCopy.bad);
    } finally {
      setCodeBusy(false);
    }
  };

  // Redirect if user is already logged in
  useEffect(() => {
    if (user && location.pathname === '/auth') {
      console.log('🔑 User already logged in, redirecting from auth page');
      const destination = location.state?.from?.pathname || '/';
      navigate(destination, { replace: true });
    }
  }, [user, navigate, location]);
  
  // Handle cooldown timer for resend button
  useEffect(() => {
    if (resendCooldown > 0) {
      resendTimeoutRef.current = window.setTimeout(() => {
        setResendCooldown(prev => prev - 1);
      }, 1000);
    }
    return () => {
      if (resendTimeoutRef.current) clearTimeout(resendTimeoutRef.current);
    };
  }, [resendCooldown]);
  
  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || loading) return;
    
    setError('');
    setIsSubmitting(true);
    // o e-mail que o nome de usuário revelou (com a senha certa): a tela de
    // "Verifique seu e-mail" precisa dele se a conta ainda não foi confirmada
    let resolvedEmail: string | null = null;
    
    try {
      switch (mode) {
        case 'forgot-password':
          if (!email.trim()) {
            throw new Error(t('auth.errEmailRequired'));
          }
          if (!isValidEmail(email)) {
            throw new Error(t('auth.errEmailInvalid'));
          }
          
          await resetPassword(email);
          toast.success(t('auth.toastResetSent'));
          setMode('signin');
          break;
          
        case 'signup':
          if (!username.trim() || !email.trim() || !password.trim()) {
            throw new Error(t('auth.errAllFields'));
          }

          // Validate username format
          if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
            throw new Error(t('auth.errUsernameFormat'));
          }

          if (!isValidEmail(email)) {
            throw new Error(t('auth.errEmailInvalid'));
          }

          // Additional validation for password strength
          if (password.length < 6) {
            throw new Error(t('auth.errPasswordLength'));
          }
          
          console.log('Starting signup process...', { email, username });
          const result = await signUp(email, password, username);
          console.log('Signup result:', result);

          if (result?.error) {
            // Enhanced error handling
            console.error('Signup error details:', result.error);
            
            // Handle specific error cases
            if (result.error.message.includes('Username')) {
              throw new Error(t('auth.errUsernameTaken'));
            } else if (result.error.message.includes('Email')) {
              throw new Error(t('auth.errEmailTaken'));
            } else if (result.error.message.includes('Database error')) {
              console.error('Database error details:', result.error);
              throw new Error(t('auth.errCreateAccount'));
            } else {
              throw new Error(result.error.message || t('auth.errGeneric'));
            }
          }

          // If we get here, signup was successful
          setShowVerificationMessage(true);
          break;
          
        case 'signin':
        default:
          if (!email.trim() || !password.trim()) {
            throw new Error(loginCopy.empty);
          }

          let loginEmail = email.trim();
          const handle = asUsername(loginEmail);
          if (handle) {
            const { data: found, error: lookupError } = await supabase.rpc('login_email_for_username', { p_username: handle, p_password: password });
            if (lookupError) throw new Error(/too_many_attempts/.test(lookupError.message) ? loginCopy.locked : lookupError.message);
            if (typeof found !== 'string' || !found) throw new Error(loginCopy.wrong);
            loginEmail = found;
            resolvedEmail = found;
          }
          
          const signInResult = await signIn(loginEmail, password, {
            storeSession: rememberMe ? 'localStorage' : 'sessionStorage'
          });

          if (signInResult?.error) {
            console.error('Sign in error:', signInResult.error);
            throw new Error(signInResult.error.message || t('auth.errGeneric'));
          }

          if (signInResult?.session) {
            const destination = location.state?.from?.pathname || '/';
            navigate(destination, { replace: true });
          }
          break;
      }
    } catch (error: any) {
      console.error('Auth error:', error);
      
      // Enhanced error handling with more specific messages
      if (error.message === 'Email not verified') {
        if (resolvedEmail) setEmail(resolvedEmail);
        setShowVerificationMessage(true);
      } else if (error.message.includes('Database error')) {
        setError(t('auth.errCreateAccount'));
        console.error('Database error details:', error);
      } else {
        setError(translateAuthError(error.message));
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  
  // Handle resending verification email
  const handleResendEmail = async () => {
    if (resendCooldown > 0 || loading || !email) return;
    
    try {
      await resendVerificationEmail(email);
      setResendCooldown(20); // Supabase typically has a 20 second cooldown
      toast.success(t('auth.toastVerificationResent'));
    } catch (error: any) {
      console.error('Error resending verification email:', error);
      
      // Parse cooldown time from error message if available
      if (error.message?.includes('wait')) {
        const match = error.message.match(/wait (\d+) seconds/);
        if (match) {
          setResendCooldown(parseInt(match[1], 10));
        }
      }
      setError(translateAuthError(error.message));
    }
  };

  // Reset all form state when changing modes
  const changeMode = (newMode: 'signin' | 'signup' | 'forgot-password') => {
    setMode(newMode);
    setError('');
    // Only reset fields if not going to/from recovery to preserve email
    if (!(
      (mode === 'forgot-password' && newMode === 'signin') || 
      (mode === 'signin' && newMode === 'forgot-password')
    )) {
      setPassword('');
      if (newMode === 'signin') {
        setUsername('');
      }
    }
  };
  
  const busy = isSubmitting || loading;
  const codeSignIn = codeSignInCopy(i18n.language);

  // Tela "Verifique seu e-mail" — o ponto pulsante não é enfeite: indica
  // que a sessão está sendo verificada a cada 4s (confirmação em outra aba
  // ou outro aparelho entra sozinha).
  if (showVerificationMessage) {
    return (
      <AuthShell>
        <span className="w-14 h-14 rounded-2xl grid place-items-center ring-1 ring-violet-300/30 mb-6 text-violet-200" style={{ background: VELVET }}>
          <Mail className="w-7 h-7" aria-hidden />
        </span>
        <AuthHeading title={t('auth.checkEmailTitle')} />
        <p className="mt-4 text-base leading-relaxed" style={{ color: MIST }}>
          {t('auth.checkEmailSent')}{' '}
          <strong className="font-semibold [overflow-wrap:anywhere]" style={{ color: PAPER }}>{email}</strong>.{' '}
          {t('auth.checkEmailInbox')}
        </p>
        {/* o código do e-mail (02/12/2026) */}
        <form onSubmit={confirmByCode} className="mt-6 w-full" data-confirm-code>
          <p className="text-sm leading-relaxed" style={{ color: MIST }}>
            {codeCopy.lead}
          </p>
          <label htmlFor="confirm-code" className="sr-only">
            {codeCopy.label}
          </label>
          <div className="mt-3 flex gap-2">
            <input
              id="confirm-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 14))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 -]*"
              placeholder="000000"
              aria-label={codeCopy.label}
              size={6}
              className="w-0 min-w-0 flex-1 h-12 rounded-xl px-4 text-xl tracking-[0.3em] tabular-nums outline-none ring-1 ring-white/15 focus:ring-fuchsia-300"
              style={{ background: VELVET, color: PAPER }}
            />
            <button
              type="submit"
              disabled={codeBusy || code.replace(/\D/g, '').length < 6}
              className="shrink-0 h-12 px-5 rounded-xl text-base font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 disabled:opacity-50 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
            >
              {codeBusy ? codeCopy.confirming : codeCopy.confirm}
            </button>
          </div>
          {password && (
            <p className="mt-2 text-xs" style={{ color: MIST }}>
              {codeCopy.back}
            </p>
          )}
        </form>
        <p className="mt-6 flex items-center gap-2.5 text-sm" style={{ color: MIST }} aria-live="polite">
          <span className="relative flex w-2.5 h-2.5" aria-hidden>
            <span className="absolute inset-0 rounded-full bg-violet-400 animate-ping opacity-60" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-violet-400" />
          </span>
          {t('auth.waitingConfirmation')}
        </p>
        <div className="mt-8 flex flex-col items-start gap-4">
          <button
            type="button"
            onClick={handleResendEmail}
            disabled={loading || resendCooldown > 0}
            className="w-full h-12 rounded-xl text-base font-semibold ring-1 ring-white/15 hover:ring-white/30 hover:bg-white/5 disabled:opacity-60 disabled:cursor-not-allowed transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
            style={{ color: PAPER }}
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                {t('auth.sending')}
              </span>
            ) : resendCooldown > 0 ? (
              t('auth.resendCooldown', { seconds: resendCooldown })
            ) : (
              t('auth.resendShort')
            )}
          </button>
          <AuthTextButton
            onClick={() => {
              setShowVerificationMessage(false);
              setMode('signin');
            }}
          >
            {t('auth.alreadyConfirmed')}
          </AuthTextButton>
        </div>
        {error && <div className="mt-5"><AuthError message={error} /></div>}
      </AuthShell>
    );
  }

  if (mode === 'signin' && codeLogin) {
    return (
      <AuthShell>
        <AuthCodeSignIn
          language={i18n.language}
          initialEmail={email}
          onBack={() => {
            setCodeLogin(false);
            setError('');
          }}
          onSignedIn={async () => {
            await refreshSession();
          }}
        />
      </AuthShell>
    );
  }

  const title = mode === 'signup' ? t('auth.signUpHeading') : mode === 'forgot-password' ? t('auth.forgotPassword') : t('auth.signInHeading');
  const subtitle = mode === 'signup' ? t('auth.signUpSub') : mode === 'forgot-password' ? t('auth.resetPasswordDesc') : t('auth.signInSub');
  const submitLabel = mode === 'signup' ? t('auth.createAccountBtn') : mode === 'forgot-password' ? t('auth.sendResetLink') : t('auth.signInBtn');
  const submitLoadingLabel = mode === 'signup' ? t('auth.creatingAccount') : mode === 'forgot-password' ? t('auth.sendingResetLink') : t('auth.signingIn');

  return (
    <AuthShell>
      {mode === 'forgot-password' ? (
        <AuthTextButton onClick={() => changeMode('signin')} disabled={busy} className="inline-flex items-center gap-1.5">
          <ArrowLeft className="w-4 h-4" aria-hidden />
          {t('auth.backToSignIn')}
        </AuthTextButton>
      ) : (
        <AuthTabs value={mode} onChange={changeMode} disabled={busy} />
      )}

      <div className="mt-7">
        <AuthHeading title={title} subtitle={subtitle} />
      </div>

      {mode === 'signup' && inviter && (
        <div
          className="mt-5 flex items-center gap-3 rounded-2xl px-3.5 py-3"
          style={{ background: 'linear-gradient(135deg, rgba(75,31,122,0.55), rgba(28,42,120,0.55))', boxShadow: 'inset 0 0 0 1px rgba(244,196,84,0.45)' }}
        >
          {inviter.campaign ? (
            <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full" style={{ background: VELVET }}>
              <LogoMark className="h-6 w-auto" />
            </span>
          ) : inviter.avatar_url ? (
            <img src={inviter.avatar_url} alt="" className="w-10 h-10 shrink-0 rounded-full object-cover ring-2 ring-amber-200/60" />
          ) : (
            <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full text-sm font-bold" style={{ background: VELVET, color: PAPER }}>
              {inviter.username.slice(0, 1).toUpperCase()}
            </span>
          )}
          <p className="text-sm leading-snug" style={{ color: PAPER }}>
            {inviter.campaign
              ? t('invite.campaignBanner', { count: inviter.reward || INVITE_REWARD })
              : t(getPendingInvitePrize() === 'zima' ? 'invite.signupBannerZima' : getPendingInvitePrize() === 'robot' ? 'invite.signupBannerRobot' : 'invite.signupBanner', { name: inviter.username, count: INVITE_REWARD })}
          </p>
        </div>
      )}

      {/* noValidate: as mensagens de erro são as do app (traduzidas), não os
          balões nativos do navegador. */}
      <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
        {mode === 'signup' && (
          <AuthField
            id="username"
            label={t('auth.username')}
            icon={User}
            value={username}
            onChange={setUsername}
            placeholder={t('auth.usernamePlaceholderShort')}
            autoComplete="username"
            helper={t('auth.usernameHelp')}
            minLength={3}
            maxLength={20}
            pattern="^[a-zA-Z0-9_]+$"
            disabled={busy}
          />
        )}

        {/* Entrar: e-mail ou nome de usuário (02/12/2026); criar conta e
            "esqueci a senha" continuam só com o e-mail */}
        <AuthField
          id="email"
          type={mode === 'signin' ? 'text' : 'email'}
          inputMode="email"
          label={mode === 'signin' ? loginCopy.label : t('auth.emailAddress')}
          icon={Mail}
          value={email}
          onChange={setEmail}
          placeholder={mode === 'signin' ? loginCopy.placeholder : t('auth.emailPlaceholderShort')}
          autoComplete={mode === 'signin' ? 'username' : 'email'}
          disabled={busy}
        />

        {mode !== 'forgot-password' && (
          <AuthField
            id="password"
            type="password"
            label={t('auth.password')}
            icon={Lock}
            value={password}
            onChange={setPassword}
            placeholder={t('auth.passwordPlaceholder')}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            helper={mode === 'signup' ? t('auth.passwordHelp') : undefined}
            minLength={6}
            disabled={busy}
          />
        )}

        {mode === 'signin' && (
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="remember-me" className="inline-flex items-center gap-2.5 text-sm cursor-pointer select-none" style={{ color: MIST }}>
              <input
                id="remember-me"
                name="remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-violet-500"
              />
              {t('auth.rememberMe')}
            </label>
            <AuthTextButton onClick={() => changeMode('forgot-password')} disabled={busy}>
              {t('auth.forgotPasswordLink')}
            </AuthTextButton>
          </div>
        )}

        {error && <AuthError message={error} />}

        <AuthSubmit label={submitLabel} loadingLabel={submitLoadingLabel} loading={busy} />

        {/* 10/12/2026: o aceite dos termos e da política (a loja pede) */}
        {mode === 'signup' && <SignUpLegalNote />}
      </form>

      {/* sem senha: quem criou a conta pela porta dos reels entra assim (06/12/2026) */}
      {mode === 'signin' && (
        <div className="mt-6 text-center">
          <AuthTextButton
            onClick={() => {
              setError('');
              setCodeLogin(true);
            }}
            disabled={busy}
            style={{ color: PAPER }}
          >
            {codeSignIn.open}
          </AuthTextButton>
        </div>
      )}
    </AuthShell>
  );
}

// "Ao criar a conta…" com os links (os textos ficam aqui, curtos, para não
// pesar no idioma da casca).
function SignUpLegalNote() {
  const { i18n } = useTranslation();
  const en = (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en');
  const link = 'inline min-h-0 min-w-0 underline underline-offset-2 hover:text-[#F3EAD3]';
  return (
    <p className="mt-3 text-xs leading-relaxed text-center" style={{ color: MIST }}>
      {en ? 'By creating an account you agree to the ' : 'Ao criar a conta, você concorda com os '}
      <Link to={en ? '/terms' : '/termos'} className={link}>{en ? 'Terms of use' : 'Termos de uso'}</Link>
      {en ? ' and the ' : ' e com a '}
      <Link to={en ? '/privacy' : '/privacidade'} className={link}>{en ? 'Privacy policy' : 'Política de privacidade'}</Link>
      .
    </p>
  );
}
