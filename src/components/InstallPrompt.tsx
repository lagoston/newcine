import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// O botão "Instalar o app" (site no navegador; o app Android não mostra).
//
// 02/12/2026 — pedido do Bruno: "ao invés de dar instruções de como 'baixar'
// o app pwa, de alguma maneira pulasse as etapas de clicar em compartilhar e
// adicionar a tela de início". Onde o navegador deixa (Chrome/Edge no
// Android: o evento beforeinstallprompt), o toque já abre direto a janela
// "Instalar" do sistema, sem passo nenhum. No iPhone não existe esse atalho:
// o Safari não deixa um site abrir o "Adicionar à Tela de Início" (nem o
// beforeinstallprompt, nem o navigator.install novo). O que dá para fazer é
// encurtar o caminho: em vez do alert() em inglês, uma gaveta curta com os
// três toques e os mesmos desenhos dos botões do Safari (InstallGuideSheet,
// baixada só quando alguém toca). Dentro de um app (Instagram, Gmail…) nem o
// Safari aparece: a gaveta pede para abrir no Safari e copia o link.
const InstallGuideSheet = lazy(() => import('./InstallGuideSheet'));

const LABEL = { pt: 'Instalar o app', en: 'Install the app' };

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export default function InstallPrompt() {
  const { i18n } = useTranslation();
  const [showPrompt, setShowPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<InstallEvent | null>(null);
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as InstallEvent);
      setShowPrompt(true);
    };
    const installed = () => {
      setShowPrompt(false);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installed);
    if (isIOS()) setShowPrompt(true);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) {
      if (isIOS()) setGuide(true);
      return;
    }
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setShowPrompt(false);
    } catch (error) {
      console.error('Error installing PWA:', error);
    } finally {
      // o evento só vale uma vez; o navegador manda outro se ainda der
      setDeferredPrompt(null);
      if (!isIOS()) setShowPrompt(false);
    }
  };

  if (!showPrompt) return null;

  return (
    <>
      <div className="co-install-prompt fixed bottom-4 right-4 z-50">
        <button
          type="button"
          onClick={handleInstall}
          data-install-app
          className="flex items-center gap-2 h-11 px-4 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 shadow-lg shadow-black/40 ring-1 ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Download className="w-4 h-4" aria-hidden />
          <span>{LABEL[i18n.language?.startsWith('pt') ? 'pt' : 'en']}</span>
        </button>
      </div>
      {guide && (
        <Suspense fallback={null}>
          <InstallGuideSheet onClose={() => setGuide(false)} />
        </Suspense>
      )}
    </>
  );
}
