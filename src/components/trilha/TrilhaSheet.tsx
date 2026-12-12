import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OracleSheet from '../OracleSheet';
import { useAuth } from '../../lib/auth';
import { overlays } from '../../overlays';
import { PopcornError, popcornChanged } from '../../lib/popcorn';
import { fetchTrail, type TrailState } from '../../lib/trilha';
import { Bait, Chip } from '../popcorn/art';
import { Clock, useSecond } from '../popcorn/ui';
import { fill, trailCopy } from './copy';
import { CanoeArt, Die } from './art';
import { TBtn, type TrailTabProps } from './ui';
import MapTab from './MapTab';
import PartyTab from './PartyTab';
import AlbumTab from './AlbumTab';
import '../../styles/pixelSheet.css';
// a Cobra, as fichas e a isca são desenhos da Pipoqueira (as classes pop-pixel e pop-actor)
import '../../styles/popcorn.css';
import '../../styles/trilha.css';

// O modal da Trilha do Brejo (12/12/2026): o jogo do pântano.
//
// Pedido do Bruno (11/12/2026, 22h49, com o documento "Projeto: o jogo do
// pântano"): "Implante esse modal com maestria [...] se encontrar obstaculos
// na lógica do game ou tiver ideias [...] de melhorias e lapidações pode
// alterar a vontade. Estilo habbo de sempre com uma pegada Dark Fantasy
// Frutiger Aero".
//
// Três abas, na mesma casca de pixel dos outros jogos e com pele própria (o
// pântano de noite e os painéis de vidro molhado de styles/trilha.css):
//   • Mapa: as 30 casas, o dado e a jogada em cena (o único espetáculo);
//   • Grupo: o líder (a mariposa da pessoa), os dois companheiros e os itens;
//   • Álbum: os personagens, os inimigos, as armadilhas, os itens e as marcas.
//
// Todas as regras e todos os sorteios são do banco (lib/trilha.ts). Este
// arquivo é a casca: carrega o estado, guarda a aba e a barra do topo (os
// dados guardados com o relógio do próximo, as fichas e a isca).
//
// 11/12/2026, 22h55 (Bruno: "a economia do jogo, bem como itens, devem estar
// atrelados diretamente a banca da cobra assim como itens de pesca"): a canoa,
// o dado avulso e os itens comuns são da Banca da Cobra. Daqui se vai até lá
// (goShop fecha este modal e abre aquele).

export type TrailTab = 'map' | 'party' | 'album';
const TABS: TrailTab[] = ['map', 'party', 'album'];

const TrilhaSheet: React.FC<{ open: boolean; onClose: () => void; initialTab?: TrailTab }> = ({ open, onClose, initialTab }) => {
  const { i18n } = useTranslation();
  const isPt = !!i18n.language?.startsWith('pt');
  const c = trailCopy(i18n.language);
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const [state, setState] = useState<TrailState | null>(null);
  const [problem, setProblem] = useState<'failed' | 'no_canoe' | null>(null);
  const [tab, setTab] = useState<TrailTab>(initialTab ?? 'map');
  // a diferença entre o relógio do banco e o do aparelho
  const skew = useRef(0);
  // o que mudou e o estúdio (ou o saldo de fichas) precisa saber ao fechar
  const dirty = useRef({ any: false, chips: false });

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const stamp = useRef('');
  const take = useCallback((next: TrailState) => {
    // só uma resposta nova do banco acerta o relógio
    if (next.now !== stamp.current) {
      stamp.current = next.now;
      skew.current = Date.parse(next.now) - Date.now();
    }
    setState(next);
  }, []);
  const touch = useCallback<TrailTabProps['touch']>((chips) => {
    dirty.current.any = true;
    if (chips) dirty.current.chips = true;
  }, []);
  const apply = useCallback<TrailTabProps['apply']>(
    (next, changed) => {
      take(next);
      touch(changed?.chips);
    },
    [take, touch],
  );
  const reload = useCallback(() => {
    setProblem(null);
    fetchTrail()
      .then(take)
      .catch((error) => {
        if (error instanceof PopcornError && error.code === 'closed') {
          // o jogo não está aberto para esta pessoa: o modal sai
          onCloseRef.current();
          return;
        }
        if (error instanceof PopcornError && error.code === 'no_canoe') {
          setProblem('no_canoe');
          return;
        }
        console.error('Trilha:', error);
        setProblem('failed');
      });
  }, [take]);
  const clock = useCallback(() => Date.now() + skew.current, []);

  useEffect(() => {
    if (open) reload();
  }, [open, reload]);
  // ao fechar: o estúdio e o saldo de fichas se redesenham com o que mudou
  useEffect(() => {
    if (open || !dirty.current.any) return;
    const chips = dirty.current.chips;
    dirty.current = { any: false, chips: false };
    popcornChanged(chips);
  }, [open]);

  const goShop = useCallback(() => {
    onClose();
    overlays.open('popcorn', { tab: 'shop' });
  }, [onClose]);

  // o relógio do próximo dado: quando ele zera, o banco já tem o dado novo
  const nextAt = state?.dice_next_at ? Date.parse(state.dice_next_at) : null;
  useSecond(open && nextAt !== null);
  const left = nextAt !== null ? nextAt - clock() : null;
  const due = left !== null && left <= 0;
  useEffect(() => {
    if (!due || !open) return undefined;
    const timer = window.setTimeout(reload, 1200);
    return () => window.clearTimeout(timer);
  }, [due, open, reload]);

  const props: TrailTabProps | null = state && userId ? { c, isPt, state, userId, clock, apply, touch, goShop } : null;

  return (
    <OracleSheet open={open} onClose={onClose} title={c.title} size="lg" skin="pixel" bodyClassName="tr-root" contentKey={tab}>
      <div className="tr-top">
        <div className="tr-tabs" role="tablist" aria-label={c.title}>
          {TABS.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`tr-tab ${tab === id ? 'is-on' : ''}`} onClick={() => setTab(id)}>
              {c.tabs[id]}
            </button>
          ))}
        </div>
        {state ? (
          <div className="tr-purse" aria-live="polite">
            <span className="tr-purse-dice" role="img" aria-label={fill(c.dice, { n: state.dice, cap: state.dice_cap })}>
              {Array.from({ length: Math.max(state.dice_cap, state.dice) }, (_, i) => (
                <Die key={i} face={5} scale={1} className={i < state.dice ? '' : 'tr-die-empty'} />
              ))}
            </span>
            {left !== null ? (
              <span className="tr-purse-clock">
                <Clock ms={left} />
              </span>
            ) : null}
            <span className="tr-purse-chips">
              {(['common', 'special', 'legend'] as const).map((kind) => (
                <span key={kind} title={c.chip[kind]}>
                  <Chip kind={kind} /> <b>{state.chips[kind]}</b> <span className="sr-only">{c.chip[kind]}</span>
                </span>
              ))}
              <span title={c.bait}>
                <Bait /> <b>{state.bait}</b> <span className="sr-only">{c.bait}</span>
              </span>
            </span>
          </div>
        ) : null}
      </div>

      {props ? (
        <div className="tr-tabpanel" role="tabpanel" key={tab}>
          {tab === 'map' ? <MapTab {...props} /> : tab === 'party' ? <PartyTab {...props} /> : <AlbumTab {...props} />}
        </div>
      ) : problem === 'no_canoe' ? (
        <div className="tr-empty">
          <CanoeArt scale={3} />
          <p>{c.noCanoe.text}</p>
          <TBtn tone="aqua" onClick={goShop}>
            {c.noCanoe.go}
          </TBtn>
        </div>
      ) : problem === 'failed' ? (
        <div className="tr-empty">
          <p>{c.failed}</p>
          <TBtn tone="aqua" onClick={reload}>
            {c.retry}
          </TBtn>
        </div>
      ) : (
        <div className="tr-empty" role="status">
          <CanoeArt lit scale={3} className="tr-loading" />
          <p>{c.loading}</p>
        </div>
      )}
    </OracleSheet>
  );
};

export default TrilhaSheet;
