import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Loader2, Mail, KeyRound } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { emit } from '../../lib/bus';
import { markRevealSeen } from '../../lib/personaReveal';
import { markGuide } from '../../lib/guide/state';
import {
  cardKey,
  cardTitle,
  clearDoorProgress,
  markDoorStep,
  saveDoorRatings,
  sendDoorCode,
  verifyDoorCode,
  type DoorAccount,
  type DoorCard,
  type DoorRating,
} from '../../lib/reelDoor';
import type { UserPersona } from '../../lib/persona';
import { personaText } from '../../lib/persona';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL, VELVET, ratingTone } from '../../lib/oracleTheme';
import type { DoorCopy } from './copy';

// Guardar o personagem: só o e-mail e um código de 6 dígitos (sem senha, sem
// nome de usuário: o banco cria a conta com um nome que dá para trocar no
// Perfil). Quem já está logado guarda com um toque. Depois de guardar: o
// palpite do oráculo para a obra do reel, a senha opcional (para entrar em
// outros aparelhos) e a entrada no site.
//
// Por que código e não link: no iPhone o link do e-mail abre no Safari, que
// não divide a sessão com o navegador de dentro do Instagram, onde a pessoa
// avaliou (claude/conta-e-e-mails.md). O botão do e-mail continua funcionando:
// ele volta para a porta com as notas no endereço (?n=), e a página guarda.
//
// 08/12/2026: e-mail de quem já tem conta não cria nada. A porta reconhece a
// conta (sendDoorCode), diz isso na tela, manda o código para entrar e, depois,
// "Bem-vindo de volta": só os títulos que não estavam na biblioteca entram
// (as notas antigas ficam como estavam) e a Persona continua sendo a da
// biblioteca inteira, não a deste baralho.

type Step = 'email' | 'code' | 'done';

interface DoorSaveProps {
  slug: string;
  ref_: string | null;
  // o endereço de volta do botão do e-mail (a porta, com as notas em ?n=)
  returnPath: string;
  title: DoorCard | null;
  ratings: DoorRating[];
  persona: UserPersona;
  userId: string | null;
  language: string;
  copy: DoorCopy;
  // guardar sozinho ao abrir (quem voltou logado pelo botão do e-mail)
  autoSave?: boolean;
  onShare?: () => void;
  // 08/12/2026: a porta tem convite de campanha (cineoracle.com/quero): quantas
  // fichas especiais a conta nova ganha (o banco credita ao confirmar o
  // e-mail, que o código de 6 dígitos já confirma)
  invitePerk?: number | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const errorText = (error: unknown, copy: DoorCopy, phase: 'send' | 'verify'): string => {
  const e = error as { status?: number; code?: string; message?: string } | null;
  const message = (e?.message || '').toLowerCase();
  if (e?.status === 429 || message.includes('rate limit') || message.includes('security purposes') || e?.code === 'over_email_send_rate_limit') return copy.tooMany;
  if (phase === 'verify' && (message.includes('expired') || message.includes('invalid') || e?.code === 'otp_expired')) return copy.wrongCode;
  return copy.genericError;
};

// Conta criada agora há pouco (pela própria porta)? 30 minutos dão folga para
// quem volta pelo botão do e-mail.
const isNewAccount = async (): Promise<boolean> => {
  const { data } = await supabase.auth.getSession();
  const born = Date.parse(data.session?.user?.created_at ?? '');
  return Number.isFinite(born) && Date.now() - born < 30 * 60_000;
};

const DoorSave: React.FC<DoorSaveProps> = ({ slug, ref_, returnPath, title, ratings, persona, userId, language, copy, autoSave = false, onShare, invitePerk = null }) => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [guess, setGuess] = useState<number | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordState, setPasswordState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  // de quem é o e-mail (sabido ao mandar o código) e, no fim, se a conta já
  // existia e quantos títulos entraram
  const [account, setAccount] = useState<DoorAccount | null>(null);
  const [result, setResult] = useState<{ existing: boolean; added: number } | null>(null);
  const autoRan = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const character = persona.persona ? personaText(persona.persona, language).character : '';
  const ratedTitle = title ? ratings.find((r) => cardKey(r) === cardKey(title)) : undefined;

  // guarda as notas na conta (nova ou antiga) e fecha o ciclo
  const finish = async (uid: string) => {
    const added = await saveDoorRatings(uid, ratings);
    const fresh = await isNewAccount();
    // conta nova (06/12/2026): os oráculos recebem a pessoa na home. A chave
    // vai antes do aviso das notas; sem ela, o guia veria 10 notas e a Persona
    // e fecharia como veterano. Conta antiga continua como estava.
    if (fresh) await markGuide(['porta']).catch(() => null);
    emit('library:bulk', {});
    // a revelação da Home é a do personagem deste baralho só para conta nova
    if (fresh && persona.code) markRevealSeen(uid, persona.code, persona.persona?.tmdbId ?? null);
    setResult({ existing: !fresh, added });
    markDoorStep(slug, 'saved', ref_);
    clearDoorProgress(slug);
    setStep('done');
    // o palpite para a obra do reel, se a pessoa não a avaliou no baralho
    if (title && !ratedTitle) {
      try {
        const { data } = await supabase.rpc('get_title_prediction', { p_id: title.tmdbId, p_media_type: title.mediaType });
        const answer = (data ?? {}) as { status?: string; predictedRating?: unknown };
        if (answer.status === 'ok' && typeof answer.predictedRating === 'number') setGuess(Math.round(answer.predictedRating));
      } catch {
        // sem palpite agora: a linha não aparece
      }
    }
  };

  const saveLoggedIn = async () => {
    if (!userId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await finish(userId);
    } catch (e) {
      setError(errorText(e, copy, 'verify'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (autoSave && userId && !autoRan.current && step !== 'done') {
      autoRan.current = true;
      void saveLoggedIn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, userId]);

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      setError(copy.badEmail);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const kind = await sendDoorCode(clean, slug, ref_, returnPath, language);
      setAccount(kind);
      setEmail(clean);
      setStep('code');
      setCooldown(60);
    } catch (e) {
      setError(errorText(e, copy, 'send'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const token = code.replace(/\D/g, '');
    if (token.length !== 6) {
      setError(copy.badCode);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await verifyDoorCode(email, token);
      await finish(session.user.id);
    } catch (e) {
      setError(errorText(e, copy, 'verify'));
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 6) {
      setPasswordState('error');
      return;
    }
    setPasswordState('saving');
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPasswordState(updateError ? 'error' : 'saved');
  };

  const panel = 'mt-5 w-full rounded-2xl p-5 text-left';
  const panelStyle: React.CSSProperties = { background: VELVET, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' };
  const input = `mt-1.5 w-full h-12 rounded-xl px-4 text-[17px] outline-none ${FOCUS_RING}`;
  const inputStyle: React.CSSProperties = { background: '#120D22', color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)' };
  const primary = `mt-3 w-full h-12 rounded-xl inline-flex items-center justify-center gap-2 text-[16px] font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 disabled:opacity-60 ${FOCUS_RING}`;
  const link = `text-sm underline underline-offset-4 disabled:opacity-50 ${FOCUS_RING}`;

  if (step === 'done') {
    const titleName = title ? cardTitle(title, language) : '';
    return (
      <div className={panel} style={panelStyle} aria-live="polite">
        <p className="flex items-start gap-2 text-[19px] leading-snug" style={{ ...PIXEL, color: PAPER }}>
          <Check className="mt-0.5 w-5 h-5 shrink-0 text-emerald-300" aria-hidden />
          {result?.existing ? copy.welcomeBack : copy.savedTitle(character)}
        </p>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: MIST }}>
          {result?.existing ? copy.welcomeBackLead(result.added) : copy.savedLead}
        </p>
        {!result?.existing && invitePerk ? (
          <p className="mt-3 rounded-xl px-3 py-2.5 text-sm leading-snug" style={{ color: PAPER, background: 'rgba(244,196,84,0.12)', boxShadow: 'inset 0 0 0 1px rgba(244,196,84,0.45)' }}>
            {copy.invitePerkDone(invitePerk)}
          </p>
        ) : null}

        {title && guess !== null && (
          <div className="mt-4 rounded-xl p-4" style={{ background: PAPER, color: INK }}>
            <p className="text-sm font-semibold">{copy.guessTitle(titleName)}</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="text-4xl leading-none" style={{ ...PIXEL, color: '#6D28D9' }}>
                {guess}
              </span>
              <span className="text-sm">{copy.guessOf}</span>
            </p>
            <p className="mt-1.5 text-xs">{copy.guessNote}</p>
          </div>
        )}
        {title && ratedTitle && (
          <p className="mt-4 text-sm" style={{ color: ratingTone(ratedTitle.rating).color }}>
            {copy.ratedIt(titleName, ratedTitle.rating)}
          </p>
        )}

        <div className="mt-4" hidden={!!result?.existing}>
          {!showPassword ? (
            <button type="button" className={link} style={{ color: MIST }} onClick={() => setShowPassword(true)}>
              {copy.passwordToggle}
            </button>
          ) : passwordState === 'saved' ? (
            <p className="text-sm text-emerald-300">{copy.passwordSaved}</p>
          ) : (
            <form onSubmit={savePassword}>
              <label className="block text-sm" style={{ color: MIST }}>
                {copy.passwordLabel}
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordState('idle');
                  }}
                  className={input}
                  style={inputStyle}
                />
              </label>
              {passwordState === 'error' && (
                <p className="mt-2 text-sm text-rose-300">{password.length < 6 ? copy.passwordShort : copy.genericError}</p>
              )}
              <button type="submit" disabled={passwordState === 'saving'} className={`mt-3 h-11 rounded-xl px-5 text-sm font-semibold ${FOCUS_RING}`} style={{ color: PAPER, background: 'rgba(255,255,255,0.08)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)' }}>
                {copy.passwordSave}
              </button>
            </form>
          )}
        </div>

        <button type="button" className={primary} onClick={() => navigate('/', { replace: true })}>
          {copy.enter}
        </button>
        {onShare && (
          <button type="button" className={`mt-3 w-full h-11 rounded-xl text-sm font-semibold ${FOCUS_RING}`} style={{ color: PAPER, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)' }} onClick={onShare}>
            {copy.share}
          </button>
        )}
      </div>
    );
  }

  if (userId) {
    return (
      <div className={panel} style={panelStyle}>
        <p className="text-[19px]" style={{ ...PIXEL, color: PAPER }}>
          {copy.saveTitle}
        </p>
        <button type="button" className={primary} disabled={busy} onClick={saveLoggedIn}>
          {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : null}
          {busy ? copy.confirming : copy.saveLoggedIn}
        </button>
        {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className={panel} style={panelStyle}>
      <p className="text-[19px]" style={{ ...PIXEL, color: PAPER }}>
        {step === 'code' && account === 'existing' ? copy.existingTitle : copy.saveTitle}
      </p>
      <p className="mt-2 text-sm leading-relaxed" style={{ color: MIST }}>
        {step === 'code' && account === 'existing' ? copy.existingLead : copy.saveLead}
      </p>
      {invitePerk && !(step === 'code' && account === 'existing') ? (
        <p className="mt-3 rounded-xl px-3 py-2.5 text-sm leading-snug" style={{ color: PAPER, background: 'rgba(244,196,84,0.12)', boxShadow: 'inset 0 0 0 1px rgba(244,196,84,0.45)' }}>
          {copy.invitePerk(invitePerk)}
        </p>
      ) : null}

      {step === 'email' ? (
        <form onSubmit={send} className="mt-4" noValidate>
          <label className="block text-sm" style={{ color: MIST }}>
            {copy.emailLabel}
            <span className="relative block">
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={copy.emailPlaceholder}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                className={`${input} pl-11`}
                style={inputStyle}
              />
              <Mail className="pointer-events-none absolute left-4 top-[calc(50%+3px)] -translate-y-1/2 w-5 h-5" style={{ color: MIST }} aria-hidden />
            </span>
          </label>
          <button type="submit" className={primary} disabled={busy}>
            {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : null}
            {busy ? copy.sending : copy.sendCode}
          </button>
          <p className="mt-2.5 text-xs leading-relaxed" style={{ color: MIST }}>
            {copy.legalBefore}
            <Link to={copy.legalTermsPath} className="inline min-h-0 min-w-0 underline underline-offset-2">{copy.legalTerms}</Link>
            {copy.legalAnd}
            <Link to={copy.legalPrivacyPath} className="inline min-h-0 min-w-0 underline underline-offset-2">{copy.legalPrivacy}</Link>.
          </p>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-4" noValidate>
          <p className="text-sm leading-relaxed" style={{ color: PAPER }}>
            {copy.codeSentTo(email)}
          </p>
          <label className="mt-3 block text-sm" style={{ color: MIST }}>
            {copy.codeLabel}
            <span className="relative block">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setError(null);
                }}
                className={`${input} pl-11 tracking-[0.3em] tabular-nums`}
                style={{ ...inputStyle, ...PIXEL }}
              />
              <KeyRound className="pointer-events-none absolute left-4 top-[calc(50%+3px)] -translate-y-1/2 w-5 h-5" style={{ color: MIST }} aria-hidden />
            </span>
          </label>
          <button type="submit" className={primary} disabled={busy}>
            {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : null}
            {busy ? copy.confirming : copy.confirm}
          </button>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className={link}
              style={{ color: MIST }}
              onClick={() => {
                setStep('email');
                setCode('');
                setAccount(null);
                setError(null);
              }}
            >
              {copy.changeEmail}
            </button>
            <button type="button" className={link} style={{ color: MIST }} disabled={busy || cooldown > 0} onClick={() => void send()}>
              {cooldown > 0 ? copy.resendIn(cooldown) : copy.resend}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="mt-3 text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className={`mt-4 ${link}`}
        style={{ color: MIST }}
        onClick={() => navigate('/auth', { state: { from: { pathname: `/${slug}` } } })}
      >
        {step === 'code' && account === 'existing' ? copy.existingPassword : copy.haveAccount}
      </button>
    </div>
  );
};

export default DoorSave;
