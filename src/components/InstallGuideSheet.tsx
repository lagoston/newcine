import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Copy, Menu, MoreHorizontal, PlusSquare, Share } from 'lucide-react';
import { MIST, NIGHT, PAPER, PIXEL, VELVET, FOCUS_RING } from '../lib/oracleTheme';

// A gaveta "Instalar no iPhone" (02/12/2026; ver InstallPrompt.tsx para o
// porquê). Só existe no iPhone/iPad: o Safari não deixa um site abrir o
// "Adicionar à Tela de Início", então mostramos os três toques com os mesmos
// desenhos dos botões do Safari. A partir do Safari 26 o Compartilhar fica
// dentro do ⋯ ao lado do endereço; antes, estava direto na barra. (O Safari 26
// congela o "iPhone OS 18_6" no user agent: a versão certa vem do "Version/".)
//
// 07/12/2026, o Bruno (iPhone): "no site mostra um símbolo de 3 pontinhos, mas
// na realidade, o símbolo para se clicar no lado da URL são 3 linhas". É o
// Safari 27 (iOS 27, setembro de 2026): o ⋯ saiu da barra compacta e o
// Compartilhar foi para o menu da página, as três linhas à esquerda do
// endereço; na folha de compartilhar, o "Adicionar à Tela de Início" pode estar
// atrás do "Ver mais" (a bolinha com a seta para baixo). Sem "Version/" no user
// agent, vale o Safari mais novo.
//
// Dentro de outro app (Instagram, Facebook, app do Google…) não há Safari nem
// "Adicionar à Tela de Início": a gaveta pede para abrir no Safari e copia o
// link.

const COPY = {
  pt: {
    title: (d: string) => `Instalar no ${d}`,
    lead: 'O iPhone não deixa um site se instalar sozinho, mas é rápido no Safari:',
    leadIpad: 'O iPad não deixa um site se instalar sozinho, mas é rápido no Safari:',
    stepMore: ['Toque em', 'e depois em', 'Compartilhar'],
    stepMenu: ['Toque nas três linhas', 'à esquerda do endereço e depois em', 'Compartilhar'],
    stepShare: ['Toque em', 'Compartilhar'],
    stepAdd: ['Role e toque em', 'Adicionar à Tela de Início'],
    stepAddMore: ['Toque em', 'Ver mais (se aparecer) e depois em', 'Adicionar à Tela de Início'],
    stepDone: ['Toque em', 'Adicionar'],
    shareShown: 'O botão Compartilhar está à mostra na sua barra? Toque nele direto.',
    foot: 'Não aparece essa opção? Abra cineoracle.com direto no Safari.',
    ok: 'Entendi',
    appTitle: 'Abra no Safari',
    appLead: 'Dentro de outro app não dá para instalar. Copie o link e cole no Safari.',
    copy: 'Copiar link',
    copied: 'Link copiado',
    close: 'Fechar',
  },
  en: {
    title: (d: string) => `Install on ${d}`,
    lead: "The iPhone doesn't let a site install itself, but it's quick in Safari:",
    leadIpad: "The iPad doesn't let a site install itself, but it's quick in Safari:",
    stepMore: ['Tap', 'then', 'Share'],
    stepMenu: ['Tap the three lines', 'left of the address, then', 'Share'],
    stepShare: ['Tap', 'Share'],
    stepAdd: ['Scroll and tap', 'Add to Home Screen'],
    stepAddMore: ['Tap', 'View More (if it shows up), then', 'Add to Home Screen'],
    stepDone: ['Tap', 'Add'],
    shareShown: 'Is the Share button showing in your bar? Tap it directly.',
    foot: "Don't see that option? Open cineoracle.com directly in Safari.",
    ok: 'Got it',
    appTitle: 'Open in Safari',
    appLead: "You can't install from inside another app. Copy the link and paste it in Safari.",
    copy: 'Copy link',
    copied: 'Link copied',
    close: 'Close',
  },
};

function readDevice() {
  const ua = navigator.userAgent;
  const ipad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // apps que abrem links por dentro: sem "Safari/" no user agent, ou com a marca do app
  const inApp = !/Safari\//.test(ua) || /FBAN|FBAV|Instagram|GSA\/|Line\/|TikTok|musical_ly|Twitter|LinkedInApp|Snapchat/.test(ua);
  const version = Number((ua.match(/Version\/(\d+)/) || [])[1] || 99);
  // até o 18: Compartilhar na barra; 26: dentro do ⋯; 27 em diante: no menu das três linhas
  const safari: 'old' | 'dots' | 'lines' = version < 26 ? 'old' : version < 27 ? 'dots' : 'lines';
  return { ipad, inApp, safari };
}

// os botões do Safari, do jeito que aparecem na barra
const Glyph: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => (
  <span
    role="img"
    aria-label={label}
    className="inline-grid place-items-center w-8 h-8 rounded-full align-middle mx-1 ring-1 ring-white/15 text-sky-300"
    style={{ background: 'rgba(255,255,255,0.07)' }}
  >
    {children}
  </span>
);

export default function InstallGuideSheet({ onClose }: { onClose: () => void }) {
  const { i18n } = useTranslation();
  const c = COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];
  const reduceMotion = useReducedMotion();
  const [{ ipad, inApp, safari }] = useState(readDevice);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copyLink = async () => {
    const link = `${window.location.origin}/`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // sem acesso à área de transferência: o endereço fica à vista para copiar à mão
      window.prompt(c.copy, link);
    }
  };

  const steps: React.ReactNode[] = [
    safari === 'old' ? (
      <>
        {c.stepShare[0]} <Glyph label={c.stepShare[1]}><Share className="w-4 h-4" aria-hidden /></Glyph> <b style={{ color: PAPER }}>{c.stepShare[1]}</b>
      </>
    ) : safari === 'dots' ? (
      <>
        {c.stepMore[0]} <Glyph label="⋯"><MoreHorizontal className="w-4 h-4" aria-hidden /></Glyph> {c.stepMore[1]}{' '}
        <Glyph label={c.stepMore[2]}><Share className="w-4 h-4" aria-hidden /></Glyph> <b style={{ color: PAPER }}>{c.stepMore[2]}</b>
      </>
    ) : (
      <>
        {c.stepMenu[0]} <Glyph label="≡"><Menu className="w-4 h-4" aria-hidden /></Glyph> {c.stepMenu[1]}{' '}
        <Glyph label={c.stepMenu[2]}><Share className="w-4 h-4" aria-hidden /></Glyph> <b style={{ color: PAPER }}>{c.stepMenu[2]}</b>
      </>
    ),
    safari === 'lines' ? (
      <>
        {c.stepAddMore[0]} <Glyph label="⌄"><ChevronDown className="w-4 h-4" aria-hidden /></Glyph> {c.stepAddMore[1]}{' '}
        <Glyph label={c.stepAddMore[2]}><PlusSquare className="w-4 h-4" aria-hidden /></Glyph> <b style={{ color: PAPER }}>{c.stepAddMore[2]}</b>
      </>
    ) : (
      <>
        {c.stepAdd[0]} <Glyph label={c.stepAdd[1]}><PlusSquare className="w-4 h-4" aria-hidden /></Glyph> <b style={{ color: PAPER }}>{c.stepAdd[1]}</b>
      </>
    ),
    <>
      {c.stepDone[0]} <b style={{ color: PAPER }}>{c.stepDone[1]}</b>
    </>,
  ];

  const button = `w-full h-12 rounded-xl text-base font-semibold ${FOCUS_RING}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="install-guide-title" data-install-guide>
      <motion.div
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        aria-hidden
      />
      <motion.div
        className="relative w-full max-w-md rounded-t-3xl px-6 pt-6 ring-1 ring-white/10"
        style={{ background: `linear-gradient(180deg, ${VELVET}, ${NIGHT})`, paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        initial={reduceMotion ? false : { y: '100%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-white/20" aria-hidden />
        {inApp ? (
          <>
            <h2 id="install-guide-title" className="text-2xl font-semibold" style={{ ...PIXEL, color: PAPER }}>
              {c.appTitle}
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MIST }}>
              {c.appLead}
            </p>
            <button type="button" onClick={copyLink} className={`${button} mt-6 inline-flex items-center justify-center gap-2 text-white bg-gradient-to-r from-violet-600 to-fuchsia-600`} data-install-copy>
              {copied ? <Check className="w-5 h-5" aria-hidden /> : <Copy className="w-5 h-5" aria-hidden />}
              <span aria-live="polite">{copied ? c.copied : c.copy}</span>
            </button>
            <button ref={closeRef} type="button" onClick={onClose} className={`${button} mt-2 hover:bg-white/5`} style={{ color: MIST }}>
              {c.close}
            </button>
          </>
        ) : (
          <>
            <h2 id="install-guide-title" className="text-2xl font-semibold" style={{ ...PIXEL, color: PAPER }}>
              {c.title(ipad ? 'iPad' : 'iPhone')}
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MIST }}>
              {ipad ? c.leadIpad : c.lead}
            </p>
            <ol className="mt-5 space-y-3">
              {steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-[15px] leading-8" style={{ color: MIST }}>
                  <span className="shrink-0 w-7 h-7 mt-0.5 rounded-full grid place-items-center text-sm font-bold" style={{ ...PIXEL, background: PAPER, color: NIGHT }} aria-hidden>
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-[13px] leading-relaxed" style={{ color: MIST, opacity: 0.8 }}>
              {safari === 'old' ? c.foot : `${c.shareShown} ${c.foot}`}
            </p>
            <button ref={closeRef} type="button" onClick={onClose} className={`${button} mt-5 text-white bg-gradient-to-r from-violet-600 to-fuchsia-600`}>
              {c.ok}
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
}
