import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { PAPER } from '../../lib/oracleTheme';
import '../../styles/acervo.css';
import { LayerStackContext, type LayerEntry, type LayerStackApi } from './layerStack';

// A sala da Biblioteca dos Oráculos (o Acervo), 09/11/2026. Veio de
// oracleTable/MesaLayer.tsx (05/11), que servia a Mesa e o Acervo; a Mesa de
// três cartas saiu e ficou só o Acervo.
//
// 30/11/2026: deixou de ser uma camada de tela cheia. Pedido do Bruno: "Faça
// que ao acessar os oráculos não suma a barra de navegação tanto no mobile
// quanto desktop." Até aqui ela ia num portal no <body>, presa à tela (z 9980),
// com rolagem própria, e por isso cobria a barra de cima e a de baixo; quem
// entrava só saía pela seta. Agora é uma página como as outras: fica dentro do
// <main>, quem rola é a janela, e as duas barras do site continuam no lugar.
// O mundo próprio (o feltro, a luz de cima) continua: é um fundo preso à
// janela, atrás do conteúdo e das barras. Saíram junto a trava de rolagem, o
// `inert` no resto do site e o Esc que saía da página (a seta de sair também:
// as barras já levam para qualquer lugar).
//
// A pilha de camadas (layerStack.ts) continua montada aqui: o perfil do
// oráculo e o painel das ocasiões se registram nela; o Esc e o voltar do
// aparelho fecham UMA por vez. Sem nenhuma aberta, o Esc não faz nada e o
// voltar do aparelho sai da rota normalmente.

// O feltro: elipse violeta de baixo para cima e um cone de luz de cima em
// PAPER a 8% (gradientes parados; nada de backdrop-filter, que custa caro no
// WebView do APK).
const ACERVO_FELT = 'radial-gradient(ellipse 120% 60% at 50% 100%, #241A44, #1C1433 40%, #120D22 78%)';

interface AcervoLayerProps {
  children: React.ReactNode;
  // Nome da região para leitor de tela ("Biblioteca dos Oráculos").
  label: string;
}

const AcervoLayer: React.FC<AcervoLayerProps> = ({ children, label }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const layers = useRef<LayerEntry[]>([]);
  // Com um diálogo aberto por cima, o Acervo fica inert (e volta quando o último fecha).
  const syncInert = useCallback(() => {
    const el = layerRef.current;
    if (!el) return;
    if (layers.current.some((l) => l.modal)) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }, []);
  // Quantos popstate vamos ignorar: quando uma camada fecha pela interface
  // (X, Esc, toque fora), chamamos history.back() para tirar a entrada dela
  // do histórico, e o popstate que vem disso não pode fechar outra camada.
  const skipPops = useRef(0);

  const push = useCallback(
    (entry: LayerEntry) => {
      layers.current = [...layers.current, entry];
      if (entry.modal) syncInert();
      let pushedHistory = false;
      if (entry.history !== false && typeof window !== 'undefined') {
        // Copia o state do roteador (idx/key/usr) para o React Router não achar
        // que a rota mudou; só acrescenta a marca da camada.
        const prev = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.pushState({ ...prev, acervoLayer: entry.id }, '');
        pushedHistory = true;
      }
      let removed = false;
      return () => {
        if (removed) return;
        removed = true;
        const wasTop = layers.current[layers.current.length - 1]?.id === entry.id;
        layers.current = layers.current.filter((l) => l.id !== entry.id);
        if (entry.modal) syncInert();
        // Fechou pela interface e a entrada dela ainda está no topo do
        // histórico: volta uma posição, sem deixar o popstate fechar mais nada.
        if (pushedHistory && wasTop && (window.history.state as { acervoLayer?: string } | null)?.acervoLayer === entry.id) {
          skipPops.current += 1;
          window.history.back();
        }
      };
    },
    [syncInert]
  );

  const api = useMemo<LayerStackApi>(
    () => ({
      push,
      depth: () => layers.current.length,
    }),
    [push]
  );

  // Esc: fecha a camada de cima; sem camada, não faz nada. Fase de captura,
  // para decidir antes dos ouvintes das gavetas (que estão na fase de bolha).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const top = layers.current[layers.current.length - 1];
      if (!top || top.ownEscape) return; // a própria camada fecha no Esc dela
      e.preventDefault();
      top.close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // O voltar do aparelho (popstate): fecha a camada de cima. A entrada dela
  // já saiu do histórico (foi o próprio voltar que tirou).
  useEffect(() => {
    const onPop = () => {
      if (skipPops.current > 0) {
        skipPops.current -= 1;
        return;
      }
      const top = layers.current[layers.current.length - 1];
      if (!top || top.history === false) return;
      // Tira da pilha antes de fechar, para o removedor não dar outro back().
      layers.current = layers.current.slice(0, -1);
      syncInert();
      top.close();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [syncInert]);

  return (
    <LayerStackContext.Provider value={api}>
      <div ref={layerRef} className="ac-room relative" style={{ color: PAPER }} role="region" aria-label={label}>
        {/* O feltro, preso à janela: fica atrás do conteúdo (que vem depois
            dele) e das barras do site (que têm z próprio). Parado: o cone de
            luz de cima (PAPER a 8%) e o grão não rolam com a página. */}
        <div aria-hidden className="fixed inset-0 pointer-events-none" style={{ background: ACERVO_FELT }}>
          <div className="ac-light absolute inset-x-0 top-0 h-[70%]" />
          <div className="ac-grain absolute inset-0" />
        </div>
        <div className="relative">{children}</div>
      </div>
    </LayerStackContext.Provider>
  );
};

export default AcervoLayer;
