import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { on } from '../../lib/bus';
import { marks, subscribe as subscribeLayers, zOf } from '../../overlays/stack';
import { useCalm } from '../../lib/motion';
import { fetchGuideState, markGuide, readMirror, setGuideEnd, writeMirror } from '../../lib/guide/state';
import type { GuideLines, GuideState, GuideWho, TipId } from '../../lib/guide/types';
import type { MoodKey } from '../../lib/moods';
import { MASCOT_H, MASCOT_W, paintMascot } from './mascot';
import '../../styles/oracleGuide.css';

// O Guia dos Oráculos (01/12/2026).
//
// Pedido do Bruno (01/12/2026, 16h13): "trazer os Oráculos como guias de
// tutorial que aparecem e indicam os primeiros movimentos que o usuário deve
// tomar ao abrir a conta [...] no estilo do 'clips zoiudo' mascote do windows
// retrô que dava dicas. Não quero pressionar usuários a adicionarem filmes que
// talvez não tenham certeza da nota [...] nada massivo e continuo, algo
// progressivo conforme vão investigando e explorando." Aprovado às 19h06 ("Faça
// todos os ajustes recomendados"). Estudo, roteiro e regras:
// claude/guia-dos-oraculos.md; protótipo: o artefato "Guia dos Oráculos".
//
// Como funciona:
//   • só baixa para quem pode ouvir (o porteiro no App.tsx) e pergunta o estado
//     ao banco uma vez (get_guide_state). Veterano (10 ou mais títulos ou
//     Persona, sem nunca ter ouvido uma dica) fecha o guia neste aparelho e
//     nunca mais baixa;
//   • cada lugar tem um dono: o Sapo (home, busca, título, Adicionar,
//     Comunidade), o Raposo (prateleiras, Biblioteca), a Cobra (estúdio,
//     Persona, perfil, Jackpot). Os três só aparecem juntos na formatura;
//   • uma dica por chegada a um lugar; as reações ao que a pessoa acabou de
//     fazer (a primeira nota, a primeira Watchlist, a gaveta fechada na
//     dúvida) vêm logo depois;
//   • nunca com gaveta aberta (a pilha de camadas), teclado aberto, busca do
//     celular, celebração ou outro diálogo na tela; por cima do menu do título
//     só as dicas do título;
//   • termina na formatura (a Persona nasce, a revelação de sempre fecha e os
//     três se despedem) ou em silêncio, 30 dias depois da primeira dica.
//
// 02/12/2026, 14h01 — o Bruno testou com uma conta nova (@Isis): "apareceu o
// sapo indicando para clicar na lupa por breves segundos, e ao scrollar o site
// ele sumiu [...] O usuário precisa interagir com o tutorial para ele sumir, o
// scroll não deve aniquilá-lo. Senti falta de um pergaminho de boas vindas
// [...] ao clicar na busca o oráculo automaticamente preencher com um filme
// [...] quando um oráculo do tutorial aparecer deixar o site levemente
// escurecido ajudaria." Desde então:
//   • a dica só sai com uma resposta: o botão do balão, "Depois", "Chega de
//     dicas", o Esc (o voltar do Android vira Esc: o balão é um diálogo) ou
//     um toque no que ela aponta, que faz o que a dica pedia. Rolar, tocar
//     fora e o tempo não a tiram mais (antes: 14 s, 80 px ou um toque fora);
//   • o site escurece em volta e só o alvo fica aceso e tocável (um furo no
//     véu, clip-path); tocar no escuro sacode o balão;
//   • antes da primeira dica, o pergaminho de boas-vindas (Welcome, abaixo);
//   • "Me mostra" na chegada abre a busca e o Sapo digita "Interestelar",
//     e a dica seguinte aponta o primeiro resultado (searchDemo);
//   • 5 s entre dicas de chegada, até 8 por visita (antes: 60 s e 3: quem
//     andava pelo site não via mais nada).
//
// 02/12/2026, 15h04 — o Bruno: "Tem muito botão de resposta no tutorial
// [...] quando o próprio oráculo está indicando para o usuário clicar em algo
// [...] O ideal é adaptar para cada situação as respostas [...] ao invés de
// 'valeu', uma mãozinha animada indicando o clique [...] 'chega de dicas'
// [...] deve estar sempre presente." Três jeitos de dica (act):
//   • 'show' (só a chegada): o oráculo faz por você: "Me mostra", "Depois";
//   • 'tap': o oráculo pede um toque no alvo; a mãozinha mostra onde, e o
//     toque no alvo é a resposta. Botões: só "Depois";
//   • 'ok': para ler. Botão: "Valeu".
// "Chega de dicas" em todas. E no Acervo: a reação ao humor tocado ("Z,
// Adrenalina: boa escolha!") e "nós três", que ensina a trocar de oráculo.
//
// 06/12/2026 — quem cria a conta pela porta dos reels (cineoracle.com/esquecer)
// chega com 10 notas e a Persona, e o guia o tratava como veterano: caía na
// home sem ninguém mostrar o caminho. A porta marca a chave 'porta' (DoorSave,
// antes de as notas avisarem o guia), e então: o pergaminho na primeira home,
// o quarto, o olho na volta seguinte, o palpite na ficha de um título, e a
// formatura só depois do quarto e do olho (ou das letras do Acervo).

type Kind = 'arrive' | 'react' | 'grad' | 'welcome';
interface Shown {
  id: TipId | 'formatura' | 'bye';
  who: GuideWho;
  text: string;
  kind: Kind;
  // 'show' = "Me mostra"; 'tap' = toque no alvo (com a mãozinha); 'ok' = "Valeu"
  act: 'show' | 'ok' | 'tap' | 'none';
  // onde a mãozinha toca, se não for o próprio alvo ("nós três": o alvo são as
  // três abas, a mãozinha vai na de um dos outros dois)
  hand?: Element | null;
  handSel?: string;
  // depois de respondida, a próxima dica do lugar vem logo (a reação ao humor
  // chama "nós três")
  chain?: boolean;
  // chaves que contam como ouvidas junto com esta
  also?: string[];
  target: Element | null;
  // o alvo de novo, se ele ainda não estava na tela (o Acervo monta aos poucos)
  sel?: string;
  step?: number;
  // z próprio (a dica da busca fica acima da busca do celular, z 95)
  z?: number;
  // onde ela apareceu: trocar de página ou abrir outra camada a adia
  path?: string;
  layer?: string;
}

const WHO: Record<TipId, GuideWho> = {
  chegada: 'bogart',
  'chegada-volta': 'bogart',
  titulo: 'bogart',
  nota: 'bogart',
  watch: 'bogart',
  duvida: 'bogart',
  ovo: 'cypher',
  olho: 'bogart',
  letras: 'fincher',
  cobra: 'cypher',
  raposa: 'fincher',
  biblioteca: 'fincher',
  importar: 'bogart',
  quarto: 'cypher',
  maquina: 'cypher',
  palpite: 'bogart',
  comunidade: 'bogart',
  perfil: 'cypher',
  fora: 'fincher',
  humores: 'cypher',
  boasvindas: 'bogart',
  busca: 'bogart',
  // as duas do Acervo falam pela boca do oráculo da aba aberta
  humor: 'fincher',
  trocar: 'bogart',
};
const COLORS: Record<GuideWho, string> = { bogart: '#7BC25A', fincher: '#EE7A3E', cypher: '#E2C84A' };
// as que têm "Me mostra" (o resto tem "Valeu")
const SHOWS = new Set<TipId>(['chegada', 'chegada-volta']);
// as que pedem um toque no alvo (a mãozinha; sem "Valeu")
const TAPS = new Set<TipId>(['busca', 'titulo', 'olho', 'letras', 'trocar', 'fora', 'humores']);
const EYE = 'a[href="/oracle/acervo"]';
// o oráculo da aba aberta no Acervo
const activeOracle = (): GuideWho => {
  const id = document.querySelector('[id^="acervo-tab-"][aria-selected="true"]')?.id.replace('acervo-tab-', '');
  return id === 'fincher' || id === 'cypher' ? id : 'bogart';
};
// onde o guia pode falar (fora daqui: pôquer, Diretor, curadoria, cadastro…)
const PLACES = /^\/($|library$|add-movies$|community$|profile$|oracle\/acervo$|lists$)/;
const GAP_MS = 5_000;
const REACT_GAP_MS = 3_000;
const MAX_PER_VISIT = 8;
const LIFE_MS = 30 * 86_400_000;
// acima da barra de cima (40), da de baixo (45) e do botão de instalar (50)
const BASE_Z = 60;
// acima da busca do celular (MobileSearch: 90 e 95)
const DEMO_Z = 100;
// a linha de um resultado da busca (celular e computador)
const RESULT_SEL = '[aria-modal="true"] li.search-row > button, [data-guide="busca"] button.search-row';

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

// O véu com um furo no alvo: o clip-path também tira o furo da área de toque,
// então o alvo continua tocável e o resto não.
function veilClip(hole: DOMRect | null): string | undefined {
  if (!hole) return undefined;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const x = Math.round(hole.left - 6);
  const y = Math.round(hole.top - 6);
  const w = Math.round(hole.width + 12);
  const h = Math.round(hole.height + 12);
  if (typeof CSS !== 'undefined' && CSS.supports?.('clip-path', 'path("M0 0H1V1Z")')) {
    const r = Math.min(14, w / 2, h / 2);
    return `path(evenodd, "M0 0H${W}V${H}H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z")`;
  }
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x}px ${y}px, ${x + w}px ${y}px, ${x + w}px ${y + h}px, ${x}px ${y + h}px, ${x}px ${y}px)`;
}

const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
};
const firstVisible = (selector: string, root: ParentNode = document): HTMLElement | null =>
  (Array.from(root.querySelectorAll(selector)).find(visible) as HTMLElement | undefined) ?? null;

// o z-index que vale para um elemento (o do primeiro ancestral que tem um)
function stackZ(el: Element): number {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const z = Number.parseInt(getComputedStyle(n).zIndex, 10);
    if (!Number.isNaN(z)) return z;
  }
  return 0;
}

// a camada de cima da pilha (o elemento dela) e o z dela
function topLayer(): { el: Element | null; z: number } {
  const list = marks();
  const mark = list[list.length - 1];
  if (!mark) return { el: null, z: 0 };
  return { el: document.querySelector(`[data-layer="${mark}"]`), z: zOf(mark) ?? 0 };
}

const Guide: React.FC<{ userId: string; createdAt?: string | null }> = ({ userId, createdAt }) => {
  const { i18n } = useTranslation();
  const lang = i18n.language.startsWith('pt') ? 'pt' : 'en';
  const location = useLocation();
  const navigate = useNavigate();
  const calm = useCalm();

  const [lines, setLines] = useState<GuideLines | null>(null);
  const [state, setState] = useState<GuideState | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const [blink, setBlink] = useState(false);
  const [place, setPlace] = useState<{ bottom: number; left: number; z: number }>({ bottom: 90, left: 12, z: 46 });
  const [ring, setRing] = useState<DOMRect | null>(null);
  const [handAt, setHandAt] = useState<DOMRect | null>(null);
  const [nudging, setNudging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const firstButton = useRef<HTMLButtonElement>(null);
  // a dica que já está saindo (não fecha duas vezes)
  const closing = useRef<Shown | null>(null);
  // a demonstração da busca em andamento (uma nova cancela a anterior)
  const demoRun = useRef(0);
  const tryShowRef = useRef<() => void>(() => undefined);
  // O guia mora num nó próprio no fim do <body>, recolocado no fim a cada dica:
  // o Esc da pilha de camadas (overlays/stack.ts) deixa o diálogo que estiver
  // por último na página cuidar do próprio Esc. Assim o Esc (e o voltar do
  // Android) tira a dica e não fecha a ficha do título que está por baixo.
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(
    () => () => {
      host.current?.remove();
    },
    [],
  );
  // o que vale para esta visita (a página carregada)
  const visit = useRef({
    count: 0,
    lastEnd: 0,
    arrivalUsed: false,
    later: new Set<string>(),
    pending: null as TipId | null,
    jackpotClosed: false,
    // o humor tocado no Acervo (a reação) e se a pessoa já trocou de oráculo sozinha
    mood: null as MoodKey | null,
    acervoTab: '',
    switched: false,
  });
  const seen = useRef(new Set<string>(readMirror(userId).seen));
  const mirror = useRef(readMirror(userId));
  const stateRef = useRef<GuideState | null>(null);
  stateRef.current = state;
  const shownRef = useRef<Shown | null>(null);
  shownRef.current = shown;

  // ---------------------------------------------------------------- as falas
  useEffect(() => {
    let alive = true;
    (lang === 'pt' ? import('../../lib/guide/lines.pt') : import('../../lib/guide/lines.en')).then((m) => alive && setLines(m.default));
    return () => {
      alive = false;
    };
  }, [lang]);

  // ---------------------------------------------------------------- o estado
  const load = useCallback(async () => {
    try {
      const next = await fetchGuideState();
      if (!next) return;
      next.seen.forEach((k) => seen.current.add(k));
      setState(next);
    } catch (error) {
      // sem rede: tenta de novo na próxima nota ou troca de página
      console.warn('Guia dos Oráculos:', error);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // Decide se o guia continua vivo com o estado que chegou.
  useEffect(() => {
    if (!state) return;
    if (state.off) return setGuideEnd(userId, 'off');
    if (state.done) return setGuideEnd(userId, 'done');
    // veterano que nunca ouviu uma dica: nada de tutorial, nunca mais
    if ((state.rated >= 10 || state.persona) && !state.firstAt) return setGuideEnd(userId, 'done');
    // 30 dias depois da primeira dica, o guia sai em silêncio (menos a formatura pendente)
    if (state.firstAt && Date.now() - Date.parse(state.firstAt) > LIFE_MS && !state.persona) {
      void markGuide([], { done: true }).catch(() => undefined);
      setGuideEnd(userId, 'done');
    }
  }, [state, userId]);

  const remember = useCallback(
    (keys: string[], options: { off?: boolean; done?: boolean } = {}) => {
      keys.forEach((k) => seen.current.add(k));
      mirror.current = { ...mirror.current, seen: Array.from(seen.current) };
      writeMirror(userId, mirror.current);
      // off e done ficam como estavam aqui: quem fecha o guia é close/graduate,
      // depois da despedida (senão o porteiro o desmontaria no meio da fala)
      void markGuide(keys, options)
        .then((next) => next && setState((prev) => (prev ? { ...next, off: prev.off, done: prev.done, rated: Math.max(next.rated, prev.rated), watch: Math.max(next.watch, prev.watch) } : next)))
        .catch(() => undefined);
    },
    [userId],
  );

  // ---------------------------------------------------------------- o que a pessoa faz
  useEffect(() => {
    let reload: number | undefined;
    const later = () => {
      window.clearTimeout(reload);
      reload = window.setTimeout(() => void load(), 1500);
    };
    const offRated = on('title:rated', ({ rating }) => {
      if (rating !== null) {
        setState((prev) => (prev ? { ...prev, rated: prev.rated + 1 } : prev));
        if (!seen.current.has('nota')) visit.current.pending = 'nota';
      }
      later();
    });
    const offWatch = on('title:watchlist', ({ on: added }) => {
      if (added) {
        setState((prev) => (prev ? { ...prev, watch: prev.watch + 1 } : prev));
        if (!seen.current.has('watch') && !visit.current.pending) visit.current.pending = 'watch';
      }
      later();
    });
    const offBulk = on('library:bulk', later);
    // um humor tocado no Acervo: a reação "boa escolha" (uma vez na vida)
    const onMood = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-guide="letras"] [data-mood]');
      const mood = el?.getAttribute('data-mood') as MoodKey | null | undefined;
      if (!mood || seen.current.has('humor')) return;
      visit.current.mood = mood;
      visit.current.pending = 'humor';
    };
    document.addEventListener('click', onMood, true);
    return () => {
      offRated();
      offWatch();
      offBulk();
      document.removeEventListener('click', onMood, true);
      window.clearTimeout(reload);
    };
  }, [load]);

  // A gaveta da nota e o Jackpot: quando fecham, pode haver o que dizer.
  useEffect(() => {
    let rating = false;
    let ratingAt = 0;
    let jackpot = false;
    let before = { rated: 0, watch: 0 };
    return subscribeLayers(() => {
      const nowRating = !!document.querySelector('.rs-rail');
      if (nowRating && !rating) {
        ratingAt = Date.now();
        before = { rated: stateRef.current?.rated ?? 0, watch: stateRef.current?.watch ?? 0 };
      }
      if (!nowRating && rating) {
        // fechou sem nota nem Watchlist: a dúvida (só na primeira vez, para quem ainda não tem nada)
        window.setTimeout(() => {
          const s = stateRef.current;
          const nothing = s && s.rated === before.rated && s.watch === before.watch && s.rated === 0 && s.watch === 0;
          if (nothing && Date.now() - ratingAt > 700 && !seen.current.has('duvida') && !visit.current.pending) visit.current.pending = 'duvida';
        }, 300);
      }
      rating = nowRating;
      const nowJackpot = !!document.querySelector('.pj-sheet');
      if (!nowJackpot && jackpot) visit.current.jackpotClosed = true;
      jackpot = nowJackpot;
    });
  }, []);

  // ---------------------------------------------------------------- pode falar agora?
  const blocked = useCallback((titleOk: boolean): boolean => {
    if (document.hidden) return true;
    const vv = window.visualViewport;
    if (vv && vv.height < window.innerHeight * 0.72) return true; // teclado aberto
    if (document.querySelector('.rs-rail')) return true; // a gaveta da nota
    const { el, z } = topLayer();
    const onTitle = !!el?.querySelector('[data-guide-floor]') && !!el?.matches('[data-guide="titulo"]');
    if (el && !(titleOk && onTitle)) return true;
    // diálogos fora da pilha (busca do celular, celebração, revelações): nenhum.
    // Com o menu do título por cima, só contam os que estão acima dele (a busca
    // do celular fica suspensa por baixo do título aberto por ela).
    const modal = Array.from(document.querySelectorAll('[aria-modal="true"]')).some(
      (m) => m !== el && !el?.contains(m) && visible(m) && (!el || stackZ(m) > z),
    );
    return modal;
  }, []);

  // ---------------------------------------------------------------- a escolha
  const pick = useCallback((): Shown | null => {
    const s = stateRef.current;
    if (!s || !lines || s.off || s.done) return null;
    const v = visit.current;
    const path = location.pathname;
    const has = (k: string) => seen.current.has(k) || v.later.has(k);
    const tip = (id: TipId, kind: Kind, target: Element | null, sel?: string): Shown => ({
      id,
      who: WHO[id],
      text: lines.tips[id],
      kind,
      act: SHOWS.has(id) ? 'show' : TAPS.has(id) ? 'tap' : 'ok',
      target,
      sel,
    });
    const now = Date.now();
    const { el } = topLayer();
    const onTitle = !!el?.matches('[data-guide="titulo"]');

    // 1) as reações ao que a pessoa acabou de fazer
    if (v.pending && now - v.lastEnd > REACT_GAP_MS && (onTitle || !el)) {
      const id = v.pending;
      if (!blocked(true)) {
        v.pending = null;
        if (has(id)) return null;
        if (id === 'humor') {
          // "Z, Adrenalina: boa escolha!", pela boca de quem guarda a prateleira
          const mood = v.mood;
          if (!mood || path !== '/oracle/acervo') return null;
          return { ...tip('humor', 'react', firstVisible(`[data-guide="letras"] [data-mood="${mood}"]`)), who: activeOracle(), text: lines.humor[mood], chain: true, also: ['letras'] };
        }
        // por cima do menu do título a barra de baixo está coberta: sem anel
        return tip(id, 'react', id === 'duvida' || onTitle ? null : firstVisible('a[href="/library"]'));
      }
      return null;
    }

    // 2) a formatura: a Persona nasceu de quem ouviu o guia (quem veio pela
    //    porta já chega com ela: forma depois de conhecer o quarto e o olho)
    const door = seen.current.has('porta');
    const doorReady = !door || (has('quarto') && (has('olho') || has('letras')));
    if (s.persona && s.firstAt && !s.done && !has('formatura') && doorReady && path === '/' && !blocked(false)) {
      return { id: 'formatura', who: 'bogart', text: lines.formatura[0], kind: 'grad', act: 'ok', target: firstVisible('[data-guide="estudio"]'), step: 0 };
    }

    // 3) as dicas de chegada: uma por chegada, até 3 por visita, 60 s entre elas
    if (v.arrivalUsed || v.count >= MAX_PER_VISIT) return null;
    if (v.count > 0 && now - v.lastEnd < GAP_MS) return null;

    if (onTitle) {
      if (blocked(true) || !el) return null;
      const add = el.querySelector('[data-guide="adicionar"]');
      if (!has('titulo') && s.rated === 0 && s.watch === 0 && visible(add)) return tip('titulo', 'arrive', add);
      const guess = el.querySelector('[data-guide="palpite"]');
      if (!has('palpite') && (has('titulo') || door) && visible(guess)) return tip('palpite', 'arrive', guess);
      return null;
    }
    if (!PLACES.test(path) || blocked(false)) return null;

    if (path === '/') {
      const studio = firstVisible('[data-guide="estudio"]');
      // quem veio pela porta: o pergaminho antes de tudo (depois, o quarto)
      if (door && !has('boasvindas')) return { id: 'boasvindas', who: 'bogart', text: '', kind: 'welcome', act: 'ok', target: null };
      if (!s.persona && s.shelf >= 10 && s.moods < 3 && !has('humores')) return tip('humores', 'arrive', firstVisible(EYE));
      if (s.rated >= 3 && s.shelf === 0 && !has('fora')) return tip('fora', 'arrive', firstVisible(EYE));
      if (!s.persona && s.shelf >= 1 && !has('ovo') && studio) return tip('ovo', 'arrive', studio);
      if (s.rated === 0 && s.watch === 0 && !has('chegada') && !has('chegada-volta')) {
        // antes da primeira dica, o pergaminho de boas-vindas
        if (!has('boasvindas')) return { id: 'boasvindas', who: 'bogart', text: '', kind: 'welcome', act: 'ok', target: null };
        // conta antiga e vazia: "de volta ao pântano"
        const born = Date.parse(s.createdAt || createdAt || '') || now;
        const id: TipId = now - born > 3 * 86_400_000 ? 'chegada-volta' : 'chegada';
        return tip(id, 'arrive', firstVisible('[data-guide="lupa"]') ?? firstVisible('[data-guide="busca"]'));
      }
      if (mirror.current.homes >= 2 && !has('olho') && !has('letras')) return tip('olho', 'arrive', firstVisible(EYE));
      if (v.jackpotClosed && !has('maquina')) return tip('maquina', 'arrive', studio);
      if ((s.rated > 0 || s.watch > 0) && !has('quarto') && studio) return tip('quarto', 'arrive', studio);
      return null;
    }
    if (path === '/oracle/acervo') {
      // 1) as letras (o toque numa delas chama a reação "boa escolha")
      if (!has('letras')) return tip('letras', 'arrive', firstVisible('[data-guide="letras"]'), '[data-guide="letras"]');
      // 2) "nós três": quem está na aba diz o que guarda e pede um toque nos
      //    outros dois (a mãozinha vai no seguinte). Quem já trocou sozinho não ouve.
      const active = activeOracle();
      if (!has('trocar') && !v.switched && !v.pending) {
        const next = { bogart: 'fincher', fincher: 'cypher', cypher: 'bogart' }[active];
        const intro = { bogart: [], fincher: ['raposa'], cypher: ['cobra'] }[active];
        return {
          ...tip('trocar', 'arrive', firstVisible('[data-guide="oraculos"]'), '[data-guide="oraculos"]'),
          who: active,
          text: lines.trocar[active],
          // a mãozinha no nome (no meio da aba ela cobriria o rosto do mentor)
          hand: document.querySelector(`#acervo-tab-${next} > span`),
          handSel: `#acervo-tab-${next} > span`,
          also: intro,
        };
      }
      // 3) quem acaba de acordar se apresenta
      if (active === 'cypher' && !has('cobra')) return tip('cobra', 'arrive', document.getElementById('acervo-tab-cypher'));
      if (active === 'fincher' && !has('raposa')) return tip('raposa', 'arrive', document.getElementById('acervo-tab-fincher'));
      return null;
    }
    if (path === '/library' && !has('biblioteca')) return tip('biblioteca', 'arrive', null);
    if (path === '/add-movies' && !has('importar')) return tip('importar', 'arrive', firstVisible('[data-guide="importar"]'), '[data-guide="importar"]');
    if (path === '/community' && !has('comunidade')) return tip('comunidade', 'arrive', null);
    if (path === '/profile' && !has('perfil')) return tip('perfil', 'arrive', firstVisible('[data-guide="personalizar"]'), '[data-guide="personalizar"]');
    return null;
  }, [blocked, createdAt, lines, location.pathname]);

  // ---------------------------------------------------------------- onde o balão fica
  // Medido a cada quadro enquanto o balão está aberto, mas só redesenha quando
  // algo mudou de fato (o alvo rolou, a gaveta assentou, o teclado abriu).
  const placeKey = useRef('');
  const ringKey = useRef('');
  const handKey = useRef('');
  const measure = useCallback(() => {
    const { el, z } = topLayer();
    const floorEl = el ? el.querySelector('[data-guide-floor]') : firstVisible('[data-guide-floor]');
    const floor = floorEl && visible(floorEl) ? floorEl.getBoundingClientRect().top : window.innerHeight - 16;
    const wide = window.innerWidth >= 1024;
    const cur0 = shownRef.current;
    const nextPlace = { bottom: Math.max(8, Math.round(window.innerHeight - floor + 6)), left: wide ? 24 : 12, z: cur0?.z ?? (el ? z + 2 : BASE_Z) };
    const pk = `${nextPlace.bottom}:${nextPlace.left}:${nextPlace.z}`;
    if (pk !== placeKey.current) {
      placeKey.current = pk;
      setPlace(nextPlace);
    }
    const cur = shownRef.current;
    if (cur?.sel && !(cur.target && cur.target.isConnected)) cur.target = firstVisible(cur.sel);
    const target = cur?.target;
    const rect = target && visible(target) ? target.getBoundingClientRect() : null;
    const rk = rect ? `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${Math.round(rect.height)}:${window.innerWidth}:${window.innerHeight}` : '';
    if (rk !== ringKey.current) {
      ringKey.current = rk;
      setRing(rect);
    }
    // a mãozinha: no próprio alvo ou no que a dica disser
    if (cur?.handSel && !(cur.hand && cur.hand.isConnected)) cur.hand = firstVisible(cur.handSel);
    const handEl = cur?.act === 'tap' ? cur.hand ?? target : null;
    const hr = handEl && visible(handEl) ? handEl.getBoundingClientRect() : null;
    const hk = hr ? `${Math.round(hr.left)}:${Math.round(hr.top)}:${Math.round(hr.width)}:${Math.round(hr.height)}` : '';
    if (hk !== handKey.current) {
      handKey.current = hk;
      setHandAt(hr);
    }
  }, []);

  const show = useCallback(
    (next: Shown) => {
      next.path = window.location.pathname;
      next.layer = marks().slice(-1)[0] ?? '';
      // o alvo fora da tela (ou atrás da barra de baixo) vem para o meio
      const t = next.target;
      if (t instanceof HTMLElement) {
        const r = t.getBoundingClientRect();
        if (r.top < 64 || r.bottom > window.innerHeight - 150) t.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      }
      closing.current = null;
      if (!host.current) {
        host.current = document.createElement('div');
        host.current.setAttribute('data-oracle-guide', '');
      }
      document.body.appendChild(host.current);
      setShown(next);
      shownRef.current = next;
      if (next.kind === 'arrive' || next.kind === 'welcome') visit.current.arrivalUsed = true;
      measure();
      window.setTimeout(() => {
        setOpen(true);
        // o foco vai para o balão (teclado e leitor de tela; o voltar do Android)
        window.setTimeout(() => firstButton.current?.focus({ preventScroll: true }), calm ? 0 : 120);
      }, calm ? 0 : 260);
    },
    [calm, measure],
  );

  // Cada lugar vale uma dica: a página, a camada de cima (o menu de um título)
  // e, no Acervo, a aba do oráculo escolhida (a Cobra e o Raposo se apresentam
  // quando a pessoa abre a carta deles).
  const lastPlace = useRef('');
  const tryShow = useCallback(() => {
    const tab = document.querySelector('[id^="acervo-tab-"][aria-selected="true"]')?.id ?? '';
    // no Acervo: a aba mudou desde a chegada = a pessoa já sabe trocar de oráculo
    if (location.pathname === '/oracle/acervo' && tab) {
      if (!visit.current.acervoTab) visit.current.acervoTab = tab;
      else if (tab !== visit.current.acervoTab) visit.current.switched = true;
    }
    const key = `${location.pathname}|${marks().slice(-1)[0] ?? ''}|${tab}`;
    if (key !== lastPlace.current) {
      lastPlace.current = key;
      visit.current.arrivalUsed = false;
    }
    if (shownRef.current) return;
    const next = pick();
    if (next) show(next);
  }, [location.pathname, pick, show]);
  tryShowRef.current = tryShow;

  // ---------------------------------------------------------------- chegadas e pulsos
  useEffect(() => {
    if (location.pathname === '/') {
      mirror.current = { ...mirror.current, homes: mirror.current.homes + 1 };
      writeMirror(userId, mirror.current);
    }
    // a tela assenta antes (as imagens, a primeira rolagem)
    const id = window.setTimeout(tryShow, 1400);
    return () => window.clearTimeout(id);
    // tryShow muda com o estado; a chegada é só a troca de página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, userId]);

  useEffect(() => {
    // um pulso leve: a pilha mudou, a aba voltou, chegou uma reação, a aba do
    // Acervo trocou. Só existe enquanto o guia está vivo (novatos).
    const id = window.setInterval(tryShow, 1500);
    // abrir o menu de um título, ou fechá-lo e voltar à página, é chegar a
    // outro lugar (tryShow percebe pela chave do lugar)
    const offLayers = subscribeLayers(() => window.setTimeout(tryShow, 600));
    return () => {
      window.clearInterval(id);
      offLayers();
    };
  }, [tryShow]);

  // ---------------------------------------------------------------- fechar
  // 'ok' = respondeu (fica marcada como ouvida); 'later' = "Depois", o Esc ou a
  // página trocou (volta na próxima visita); 'enough' = "Chega de dicas".
  const close = useCallback(
    (how: 'ok' | 'later' | 'enough') => {
      const cur = shownRef.current;
      if (!cur || closing.current === cur) return;
      closing.current = cur;
      setOpen(false);
      const v = visit.current;
      v.lastEnd = Date.now();
      if (cur.kind === 'arrive') v.count += 1;
      const finish = () => {
        if (shownRef.current !== cur) return;
        setShown(null);
        shownRef.current = null;
        ringKey.current = '';
        setRing(null);
      };
      if (cur.id === 'bye') {
        window.setTimeout(() => {
          finish();
          setGuideEnd(userId, 'off');
        }, calm ? 0 : 220);
        return;
      }
      if (how === 'enough') {
        remember([cur.id], { off: true });
        // a despedida de quem estava falando, e o guia sai
        window.setTimeout(() => {
          if (!lines) return finish();
          const bye: Shown = { id: 'bye', who: cur.who, text: lines.bye[cur.who], kind: 'grad', act: 'none', target: null };
          closing.current = null;
          setShown(bye);
          shownRef.current = bye;
          setRing(null);
          setOpen(true);
          window.setTimeout(() => close('ok'), 3200);
        }, calm ? 0 : 240);
        return;
      }
      if (how === 'later') v.later.add(cur.id);
      else if (cur.id !== 'formatura') remember([cur.id, ...(cur.also ?? [])]);
      if (how === 'ok' && cur.chain) {
        // a próxima dica do lugar é a continuação desta
        v.arrivalUsed = false;
        v.lastEnd = 0;
      }
      window.setTimeout(finish, calm ? 0 : 220);
    },
    [calm, lines, remember, userId],
  );

  // ---------------------------------------------------------------- a busca demonstrada
  // "Me mostra" (ou um toque na lupa) na chegada: a busca abre, o Sapo digita o
  // título letra por letra, e a dica seguinte aponta o primeiro resultado.
  // Para no meio se a pessoa digitar outra coisa ou fechar a busca.
  const searchDemo = useCallback(
    async (opening: boolean) => {
      if (!lines) return;
      const run = ++demoRun.current;
      const lupa = firstVisible('[data-guide="lupa"]');
      if (!opening) {
        if (lupa) lupa.click();
        else (firstVisible('[data-guide="busca"] input') as HTMLInputElement | null)?.focus();
      }
      let input: HTMLInputElement | null = null;
      for (let i = 0; i < 40 && !input; i += 1) {
        await sleep(100);
        input = (firstVisible('[aria-modal="true"] input[inputmode="search"]') ?? firstVisible('[data-guide="busca"] input')) as HTMLInputElement | null;
      }
      if (!input || run !== demoRun.current) return;
      await sleep(calm ? 0 : 500);
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (!setValue) return;
      const word = lines.demo;
      for (let i = 1; i <= word.length; i += 1) {
        if (run !== demoRun.current || !input.isConnected) return;
        if (input.value !== word.slice(0, i - 1)) return;
        setValue.call(input, word.slice(0, i));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(calm ? 0 : 95);
      }
      // no celular o teclado fecha, para os resultados aparecerem inteiros
      if (lupa) input.blur();
      let row: HTMLElement | null = null;
      for (let i = 0; i < 60 && !row; i += 1) {
        await sleep(150);
        if (run !== demoRun.current || !input.isConnected) return;
        row = firstVisible(RESULT_SEL);
      }
      if (!row || shownRef.current || seen.current.has('busca')) return;
      await sleep(calm ? 0 : 400);
      if (run !== demoRun.current || shownRef.current) return;
      show({ id: 'busca', who: 'bogart', text: lines.tips.busca, kind: 'react', act: 'tap', target: firstVisible(RESULT_SEL) ?? row, sel: RESULT_SEL, z: DEMO_Z });
    },
    [calm, lines, show],
  );

  // a formatura: três balões seguidos
  const graduate = useCallback(() => {
    const cur = shownRef.current;
    if (!cur || !lines) return;
    const step = (cur.step ?? 0) + 1;
    if (step >= 3) {
      remember(['formatura'], { done: true });
      setOpen(false);
      window.setTimeout(() => {
        setShown(null);
        setGuideEnd(userId, 'done');
      }, 260);
      return;
    }
    const who: GuideWho = step === 1 ? 'fincher' : 'cypher';
    setOpen(false);
    window.setTimeout(() => {
      const next: Shown = { ...cur, who, text: lines.formatura[step], step, target: null };
      setShown(next);
      shownRef.current = next;
      setRing(null);
      setOpen(true);
    }, calm ? 0 : 420);
  }, [calm, lines, remember, userId]);

  const primary = useCallback(() => {
    const cur = shownRef.current;
    if (!cur) return;
    if (cur.id === 'formatura') return graduate();
    const id = cur.id;
    close('ok');
    if (cur.kind === 'welcome') {
      // o pergaminho se enrola e o Sapo chega em seguida
      visit.current.lastEnd = 0;
      visit.current.arrivalUsed = false;
      window.setTimeout(() => tryShowRef.current(), calm ? 60 : 480);
      return;
    }
    if (cur.act !== 'show') return;
    // "Me mostra" leva a pessoa adiante: a dica do lugar seguinte (a busca leva
    // ao título) é a continuação dela e não espera o intervalo
    visit.current.lastEnd = 0;
    if (id === 'chegada' || id === 'chegada-volta') void searchDemo(false);
    else navigate('/oracle/acervo');
  }, [calm, close, graduate, navigate, searchDemo]);

  // um toque no escuro: o balão sacode (a dica espera uma resposta)
  const nudge = useCallback(() => {
    setNudging(true);
    window.setTimeout(() => setNudging(false), 450);
  }, []);

  // ---------------------------------------------------------------- enquanto o balão está aberto
  useEffect(() => {
    if (!shown) return;
    // o anel e o furo acompanham o alvo (a rolagem para o meio, o teclado, a gaveta assentando)
    let raf = 0;
    const loop = () => {
      measure();
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    if (shown.act === 'none') return () => window.cancelAnimationFrame(raf);
    // Esc (e o voltar do Android, que vira Esc) = "Depois", e só a dica sai
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || shownRef.current !== shown) return;
      e.stopPropagation();
      close('later');
    };
    // um toque no alvo faz o que a dica pedia
    const onClick = (e: MouseEvent) => {
      const cur = shownRef.current;
      if (cur !== shown || cur.kind === 'grad' || cur.kind === 'welcome' || closing.current === cur) return;
      if (!cur.target || !cur.target.contains(e.target as Node)) return;
      close('ok');
      visit.current.lastEnd = 0;
      if (cur.id === 'chegada' || cur.id === 'chegada-volta') void searchDemo(!!firstVisible('[data-guide="lupa"]'));
    };
    // outra camada por cima (sem ser pelo alvo): a dica volta depois
    const offLayers = subscribeLayers(() => {
      if (shownRef.current !== shown || closing.current === shown) return;
      if ((marks().slice(-1)[0] ?? '') !== (shown.layer ?? '')) close('later');
    });
    // rolar a página por trás: o véu segura (a roda e o dedo)
    const veil = veilRef.current;
    const stop = (e: Event) => e.preventDefault();
    veil?.addEventListener('wheel', stop, { passive: false });
    veil?.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('click', onClick, true);
      offLayers();
      veil?.removeEventListener('wheel', stop);
      veil?.removeEventListener('touchmove', stop);
    };
  }, [shown, close, measure, searchDemo]);

  // trocar de página com a dica aberta (o voltar, um link): ela volta depois
  useEffect(() => {
    const cur = shownRef.current;
    if (cur && cur.path && cur.path !== location.pathname && cur.act !== 'none' && cur.kind !== 'grad') close('later');
  }, [location.pathname, close]);

  // o desenho e a piscada
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !shown || shown.kind === 'welcome') return;
    const r = ring;
    const box = canvasRef.current!.getBoundingClientRect();
    const look: [number, number] = r
      ? [Math.sign(Math.round((r.left + r.width / 2 - (box.left + box.width / 2)) / 120)), r.top + r.height / 2 < box.top ? -1 : r.top > box.bottom ? 1 : 0]
      : [1, 0];
    paintMascot(ctx, shown.who, look, blink);
  }, [shown, ring, blink]);
  useEffect(() => {
    if (!open || calm) return;
    const id = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 140);
    }, 3300);
    return () => window.clearInterval(id);
  }, [open, calm]);

  if (!shown || !lines || !host.current) return null;
  const color = COLORS[shown.who];
  const last = shown.id === 'formatura' && shown.step === 2;
  // o véu: em toda dica que espera resposta (não na despedida, que sai sozinha);
  // o furo só onde há um alvo para tocar
  const veiled = shown.act !== 'none';
  const hole = shown.kind === 'arrive' || shown.kind === 'react' ? ring : null;
  const clip = veilClip(hole);

  return createPortal(
    <>
      {veiled && (
        <div
          ref={veilRef}
          className={`og-veil ${open ? 'is-on' : ''}`}
          style={{ zIndex: place.z, clipPath: clip, WebkitClipPath: clip }}
          onPointerDown={nudge}
          aria-hidden
          data-guide-veil
        />
      )}
      {shown.kind === 'welcome' ? (
        <Welcome lines={lines} z={place.z + 2} open={open} calm={calm} nudging={nudging} startRef={firstButton} onStart={primary} onSkip={() => close('enough')} />
      ) : (
        <>
          {shown.act === 'tap' && handAt && <TapHand at={handAt} z={place.z + 1} open={open} calm={calm} />}
          {ring && (
            <div
              className={`og-ring ${open ? 'is-on' : ''} ${calm ? '' : 'is-pulse'}`}
              style={{ left: ring.left - 6, top: ring.top - 6, width: ring.width + 12, height: ring.height + 12, zIndex: place.z + 1, ['--og-c' as string]: color }}
              aria-hidden
            />
          )}
          <div
            className={`og-guide ${open ? 'is-on' : ''} ${calm ? 'is-calm' : ''}`}
            style={{ left: place.left, bottom: place.bottom, zIndex: place.z + 2 }}
            {...(veiled ? { role: 'dialog', 'aria-modal': true, 'aria-label': lines.ui.region } : { role: 'status', 'aria-live': 'polite' as const, 'aria-label': lines.ui.region })}
            data-guide-tip={shown.id}
          >
            <canvas ref={canvasRef} className="og-mascot" width={MASCOT_W} height={MASCOT_H} aria-hidden />
            <div className={`og-bubble ${nudging ? 'is-nudge' : ''}`} style={{ ['--og-c' as string]: color }}>
              <p className="og-who">
                <i aria-hidden />
                {lines.names[shown.who]}
              </p>
              <p className="og-say">{shown.text}</p>
              {shown.act !== 'none' && (
                <div className="og-row">
                  {/* 'tap': a resposta é o toque no alvo (a mãozinha); sobra o "Depois" */}
                  {shown.act !== 'tap' && (
                    <button ref={firstButton} type="button" className="og-b1" onClick={primary}>
                      {shown.id === 'formatura' ? (last ? lines.ui.bye : lines.ui.ok) : shown.act === 'show' ? lines.ui.show : lines.ui.ok}
                    </button>
                  )}
                  {(shown.act === 'show' || shown.act === 'tap') && (
                    <button ref={shown.act === 'tap' ? firstButton : undefined} type="button" className="og-b2" onClick={() => close('later')}>
                      {lines.ui.later}
                    </button>
                  )}
                  {shown.kind !== 'grad' && (
                    <button type="button" className="og-b3" onClick={() => close('enough')}>
                      {lines.ui.enough}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>,
    host.current,
  );
};

// ---------------------------------------------------------------- a mãozinha
// 02/12/2026 (Bruno: "uma mãozinha animada indicando o clique"): a mão de
// pixel do cursor antigo, com a ponta do dedo no meio do alvo, batendo de leve.
// Alvo colado no pé da tela (a lupa da barra de baixo): a mão vem de cima,
// de cabeça para baixo. Com "reduzir movimento", parada.
const HAND_ROWS = [
  '....KK.....',
  '...KWWK....',
  '...KWWK....',
  '...KWWK....',
  '...KWWKKK..',
  '...KWWKWWKK',
  '.KKKWWWWWWK',
  'KWWKWWWWWWK',
  'KWWWWWWWWWK',
  '.KWWWWWWWWK',
  '..KWWWWWWWK',
  '...KWWWWWK.',
  '...KWWWWWK.',
  '...KKKKKKK.',
];
const HAND_SCALE = 3;
const HAND_W = HAND_ROWS[0].length * HAND_SCALE;
const HAND_H = HAND_ROWS.length * HAND_SCALE;
const HAND_TIP_X = 4.5 * HAND_SCALE;
const TapHand: React.FC<{ at: DOMRect; z: number; open: boolean; calm: boolean }> = ({ at, z, open, calm }) => {
  const cx = at.left + at.width / 2;
  const cy = at.top + at.height / 2;
  const flip = cy + HAND_H > window.innerHeight - 8;
  return (
    <div
      className={`og-hand ${open ? 'is-on' : ''} ${calm ? '' : 'is-tapping'} ${flip ? 'is-flip' : ''}`}
      style={{ left: cx - HAND_TIP_X, top: flip ? cy - HAND_H + 4 : cy - 4, width: HAND_W, height: HAND_H, zIndex: z }}
      aria-hidden
      data-guide-hand
    >
      <i className="og-hand-ripple" style={{ left: HAND_TIP_X - 14, top: flip ? HAND_H - 14 : -14 }} />
      <svg width={HAND_W} height={HAND_H} viewBox={`0 0 ${HAND_ROWS[0].length} ${HAND_ROWS.length}`} shapeRendering="crispEdges">
        {HAND_ROWS.flatMap((row, y) =>
          row.split('').map((c, x) => (c === '.' ? null : <rect key={`${x}:${y}`} x={x} y={y} width={1} height={1} fill={c === 'K' ? '#2B1A4A' : '#F3EAD3'} />)),
        )}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------- o pergaminho de boas-vindas
// 02/12/2026, pedido do Bruno: "Senti falta de um pergaminho de boas vindas com
// uma breve apresentação". Aparece uma vez, na home, antes da primeira dica:
// os três oráculos em pé no papel, o que o site faz em uma frase e o que cada
// um ensina. O papel se desenrola entre as duas varas (o único movimento; com
// "reduzir movimento" ele já aparece aberto). "Começar" chama o Sapo; "Pular
// as dicas" desliga o guia (volta pelos Ajustes do Perfil).
const TRIO: GuideWho[] = ['bogart', 'fincher', 'cypher'];
const TRIO_LOOK: [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
];

const Welcome: React.FC<{
  lines: GuideLines;
  z: number;
  open: boolean;
  calm: boolean;
  nudging: boolean;
  startRef: React.RefObject<HTMLButtonElement>;
  onStart: () => void;
  onSkip: () => void;
}> = ({ lines, z, open, calm, nudging, startRef, onStart, onSkip }) => {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    canvases.current.forEach((cv, i) => {
      const ctx = cv?.getContext('2d');
      if (ctx) paintMascot(ctx, TRIO[i], TRIO_LOOK[i], false);
    });
  }, []);
  return (
    <div className="og-welcome" style={{ zIndex: z }} role="dialog" aria-modal="true" aria-labelledby="og-welcome-title" data-guide-tip="boasvindas">
      <div className={`og-scroll ${open ? 'is-on' : ''} ${calm ? 'is-calm' : ''} ${nudging ? 'is-nudge' : ''}`}>
        <i className="og-rod" aria-hidden />
        <div className="og-unroll">
          <div className="og-paper">
            <div className="og-trio" aria-hidden>
              {TRIO.map((who, i) => (
                <canvas
                  key={who}
                  ref={(el) => {
                    canvases.current[i] = el;
                  }}
                  width={MASCOT_W}
                  height={MASCOT_H}
                />
              ))}
            </div>
            <h2 id="og-welcome-title">{lines.welcome.title}</h2>
            <p className="og-lead">{lines.welcome.lead}</p>
            <ul className="og-roles">
              {TRIO.map((who) => (
                <li key={who} style={{ ['--og-c' as string]: COLORS[who] }}>
                  <b>
                    <i aria-hidden />
                    {lines.names[who]}
                  </b>
                  <span>{lines.welcome.roles[who]}</span>
                </li>
              ))}
            </ul>
            <button ref={startRef} type="button" className="og-b1 og-start" onClick={onStart}>
              {lines.welcome.start}
            </button>
            <button type="button" className="og-b3 og-skip" onClick={onSkip}>
              {lines.welcome.skip}
            </button>
          </div>
        </div>
        <i className="og-rod" aria-hidden />
      </div>
    </div>
  );
};

export default Guide;
