import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { on } from '../../lib/bus';
import { marks, subscribe as subscribeLayers, zOf } from '../../overlays/stack';
import { useCalm } from '../../lib/motion';
import { fetchGuideState, markGuide, readMirror, setGuideEnd, writeMirror } from '../../lib/guide/state';
import type { GuideLines, GuideState, GuideWho, TipId } from '../../lib/guide/types';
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
//   • uma dica por chegada a um lugar, no máximo 3 por visita, pelo menos 60 s
//     entre elas; as reações ao que a pessoa acabou de fazer (a primeira nota,
//     a primeira Watchlist, a gaveta fechada na dúvida) furam o intervalo;
//   • nunca com gaveta aberta (a pilha de camadas), teclado aberto, busca do
//     celular, celebração ou outro diálogo na tela; por cima do menu do título
//     só as dicas do título;
//   • rolar a página, tocar em outra coisa ou 14 s parado = ignorada; três
//     ignoradas seguidas desligam o guia (volta pelos Ajustes do Perfil);
//   • termina na formatura (a Persona nasce, a revelação de sempre fecha e os
//     três se despedem) ou em silêncio, 30 dias depois da primeira dica.
// Fica fora da pilha de camadas de propósito: lá ele travaria a rolagem e o
// voltar do Android o fecharia no lugar de voltar (nativeShell.ts).

type Kind = 'arrive' | 'react' | 'grad';
interface Shown {
  id: TipId | 'formatura' | 'bye';
  who: GuideWho;
  text: string;
  kind: Kind;
  // o que o botão principal faz ('show' = "Me mostra")
  act: 'show' | 'ok' | 'none';
  target: Element | null;
  // o alvo de novo, se ele ainda não estava na tela (o Acervo monta aos poucos)
  sel?: string;
  step?: number;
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
};
// as que têm "Me mostra" (o resto tem "Valeu")
const SHOWS = new Set<TipId>(['chegada', 'chegada-volta', 'olho', 'fora', 'humores']);
// onde o guia pode falar (fora daqui: pôquer, Diretor, curadoria, cadastro…)
const PLACES = /^\/($|library$|add-movies$|community$|profile$|oracle\/acervo$|lists$)/;
const GAP_MS = 60_000;
const REACT_GAP_MS = 8_000;
const MAX_PER_VISIT = 3;
// 02/12/2026 (o Bruno criou uma conta para testar: "nada daquele suposto
// tutorial apareceu"). O banco mostrou que as dicas apareceram, mas cada uma
// sumiu em 2 a 11 s: qualquer toque fora ou 80 px de rolagem contavam como
// "ignorada", e quem chega mexendo na tela nem chega a ler. Agora:
//   • nos primeiros GRACE_MS o balão não some com toque nem rolagem;
//   • a rolagem precisa passar de SCROLL_PX;
//   • a dica só conta como ouvida (e como ignorada) se ficou na tela pelo
//     menos READ_MS; antes disso, ela volta na próxima chegada ao lugar.
const IGNORE_MS = 20_000;
const GRACE_MS = 2_500;
const SCROLL_PX = 200;
const READ_MS = 4_000;
const LIFE_MS = 30 * 86_400_000;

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

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  // o que vale para esta visita (a página carregada)
  const visit = useRef({ count: 0, lastEnd: 0, arrivalUsed: false, later: new Set<string>(), pending: null as TipId | null, jackpotClosed: false });
  const seen = useRef(new Set<string>(readMirror(userId).seen));
  const mirror = useRef(readMirror(userId));
  const stateRef = useRef<GuideState | null>(null);
  stateRef.current = state;
  const shownRef = useRef<Shown | null>(null);
  // quando o balão da vez apareceu (a carência e o tempo de leitura)
  const shownAt = useRef(0);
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
    return () => {
      offRated();
      offWatch();
      offBulk();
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
      act: SHOWS.has(id) ? 'show' : 'ok',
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
        // por cima do menu do título a barra de baixo está coberta: sem anel
        return tip(id, 'react', id === 'duvida' || onTitle ? null : firstVisible('a[href="/library"]'));
      }
      return null;
    }

    // 2) a formatura: a Persona nasceu de quem ouviu o guia
    if (s.persona && s.firstAt && !s.done && !has('formatura') && path === '/' && !blocked(false)) {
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
      if (!has('palpite') && has('titulo') && visible(guess)) return tip('palpite', 'arrive', guess);
      return null;
    }
    if (!PLACES.test(path) || blocked(false)) return null;

    if (path === '/') {
      const studio = firstVisible('[data-guide="estudio"]');
      if (!s.persona && s.shelf >= 10 && s.moods < 3 && !has('humores')) return tip('humores', 'arrive', null);
      if (s.rated >= 3 && s.shelf === 0 && !has('fora')) return tip('fora', 'arrive', null);
      if (!s.persona && s.shelf >= 1 && !has('ovo') && studio) return tip('ovo', 'arrive', studio);
      if (s.rated === 0 && s.watch === 0 && !has('chegada') && !has('chegada-volta')) {
        // conta antiga e vazia: "de volta ao pântano"
        const born = Date.parse(s.createdAt || createdAt || '') || now;
        const id: TipId = now - born > 3 * 86_400_000 ? 'chegada-volta' : 'chegada';
        return tip(id, 'arrive', firstVisible('[data-guide="lupa"]') ?? firstVisible('[data-guide="busca"]'));
      }
      if (mirror.current.homes >= 2 && !has('olho') && !has('letras')) return tip('olho', 'arrive', firstVisible('a[href="/oracle/acervo"]'));
      if (v.jackpotClosed && !has('maquina')) return tip('maquina', 'arrive', studio);
      if ((s.rated > 0 || s.watch > 0) && !has('quarto') && studio) return tip('quarto', 'arrive', studio);
      return null;
    }
    if (path === '/oracle/acervo') {
      if (!has('letras')) return tip('letras', 'arrive', firstVisible('[data-guide="letras"]'), '[data-guide="letras"]');
      const cypher = document.querySelector('#acervo-tab-cypher[aria-selected="true"]');
      if (cypher && !has('cobra')) return tip('cobra', 'arrive', cypher);
      const fincher = document.querySelector('#acervo-tab-fincher[aria-selected="true"]');
      if (fincher && !has('raposa')) return tip('raposa', 'arrive', fincher);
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
  const measure = useCallback(() => {
    const { el, z } = topLayer();
    const floorEl = el ? el.querySelector('[data-guide-floor]') : firstVisible('[data-guide-floor]');
    const floor = floorEl && visible(floorEl) ? floorEl.getBoundingClientRect().top : window.innerHeight - 16;
    const wide = window.innerWidth >= 1024;
    const nextPlace = { bottom: Math.max(8, Math.round(window.innerHeight - floor + 6)), left: wide ? 24 : 12, z: el ? z + 2 : 46 };
    const pk = `${nextPlace.bottom}:${nextPlace.left}:${nextPlace.z}`;
    if (pk !== placeKey.current) {
      placeKey.current = pk;
      setPlace(nextPlace);
    }
    const cur = shownRef.current;
    if (cur?.sel && !(cur.target && cur.target.isConnected)) cur.target = firstVisible(cur.sel);
    const target = cur?.target;
    const rect = target && visible(target) ? target.getBoundingClientRect() : null;
    const rk = rect ? `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${Math.round(rect.height)}` : '';
    if (rk !== ringKey.current) {
      ringKey.current = rk;
      setRing(rect);
    }
  }, []);

  const show = useCallback(
    (next: Shown) => {
      shownAt.current = Date.now();
      setShown(next);
      shownRef.current = next;
      if (next.kind === 'arrive') visit.current.arrivalUsed = true;
      measure();
      window.setTimeout(() => setOpen(true), calm ? 0 : 260);
    },
    [calm, measure],
  );

  // Cada lugar vale uma dica: a página, a camada de cima (o menu de um título)
  // e, no Acervo, a aba do oráculo escolhida (a Cobra e o Raposo se apresentam
  // quando a pessoa abre a carta deles).
  const lastPlace = useRef('');
  const tryShow = useCallback(() => {
    const tab = document.querySelector('[id^="acervo-tab-"][aria-selected="true"]')?.id ?? '';
    const key = `${location.pathname}|${marks().slice(-1)[0] ?? ''}|${tab}`;
    if (key !== lastPlace.current) {
      lastPlace.current = key;
      visit.current.arrivalUsed = false;
    }
    if (shownRef.current) return;
    const next = pick();
    if (next) show(next);
  }, [location.pathname, pick, show]);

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
  const close = useCallback(
    (how: 'ok' | 'later' | 'ignored' | 'enough') => {
      const cur = shownRef.current;
      if (!cur) return;
      setOpen(false);
      const v = visit.current;
      v.lastEnd = Date.now();
      // sumiu antes de dar para ler: não conta (nem como ouvida, nem como
      // ignorada) e volta na próxima chegada a este lugar
      const unread = how === 'ignored' && Date.now() - shownAt.current < READ_MS;
      if (cur.kind !== 'grad' && cur.id !== 'bye' && !unread) v.count += cur.kind === 'arrive' ? 1 : 0;
      const finish = () => {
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
          setShown(bye);
          shownRef.current = bye;
          setOpen(true);
          window.setTimeout(() => close('ok'), 3200);
        }, calm ? 0 : 240);
        return;
      }
      if (unread) {
        window.setTimeout(finish, calm ? 0 : 220);
        return;
      }
      if (how === 'later') v.later.add(cur.id);
      else if (cur.id !== 'formatura') remember([cur.id]);
      mirror.current = { ...mirror.current, ignored: how === 'ignored' ? mirror.current.ignored + 1 : 0 };
      writeMirror(userId, mirror.current);
      if (how === 'ignored' && mirror.current.ignored >= 3) {
        // três ignoradas seguidas: o guia se recolhe (volta pelos Ajustes)
        remember([], { off: true });
        window.setTimeout(() => {
          finish();
          setGuideEnd(userId, 'off');
        }, 300);
        return;
      }
      window.setTimeout(finish, calm ? 0 : 220);
    },
    [calm, lines, remember, userId],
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
    if (cur.act !== 'show') return;
    // "Me mostra" leva a pessoa adiante: a dica do lugar seguinte (a busca leva
    // ao título) é a continuação dela e não espera o intervalo de 60 s
    visit.current.lastEnd = 0;
    if (id === 'chegada' || id === 'chegada-volta') {
      const lupa = firstVisible('[data-guide="lupa"]');
      if (lupa) lupa.click();
      else (firstVisible('[data-guide="busca"] input') ?? firstVisible('[data-guide="busca"]'))?.focus();
    } else {
      navigate('/oracle/acervo');
    }
  }, [close, graduate, navigate]);

  // ---------------------------------------------------------------- enquanto o balão está aberto
  useEffect(() => {
    if (!shown) return;
    // o anel acompanha o alvo (rolagem, teclado, a gaveta assentando)
    let raf = 0;
    const loop = () => {
      measure();
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    if (shown.kind === 'grad') return () => window.cancelAnimationFrame(raf);
    // ignorada: o tempo passou, a página rolou ou a pessoa tocou em outra coisa
    const settled = () => Date.now() - shownAt.current >= GRACE_MS;
    let baseY: number | null = null;
    const timer = window.setTimeout(() => close('ignored'), IGNORE_MS);
    const onScroll = () => {
      if (!settled()) return;
      // a rolagem conta a partir do fim da carência
      if (baseY === null) baseY = window.scrollY;
      if (Math.abs(window.scrollY - baseY) > SCROLL_PX) close('ignored');
    };
    const onDown = (e: PointerEvent) => {
      if (settled() && bubbleRef.current && !bubbleRef.current.contains(e.target as Node)) close('ignored');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [shown, close, measure]);

  // o desenho e a piscada
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !shown) return;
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

  if (!shown || !lines) return null;
  const color = { bogart: '#7BC25A', fincher: '#EE7A3E', cypher: '#E2C84A' }[shown.who];
  const last = shown.id === 'formatura' && shown.step === 2;

  return (
    <>
      {ring && (
        <div
          className={`og-ring ${open ? 'is-on' : ''} ${calm ? '' : 'is-pulse'}`}
          style={{ left: ring.left - 6, top: ring.top - 6, width: ring.width + 12, height: ring.height + 12, zIndex: place.z, ['--og-c' as string]: color }}
          aria-hidden
        />
      )}
      <div className={`og-guide ${open ? 'is-on' : ''} ${calm ? 'is-calm' : ''}`} style={{ left: place.left, bottom: place.bottom, zIndex: place.z + 1 }} role="status" aria-live="polite" aria-label={lines.ui.region}>
        <canvas ref={canvasRef} className="og-mascot" width={MASCOT_W} height={MASCOT_H} aria-hidden />
        <div ref={bubbleRef} className="og-bubble" style={{ ['--og-c' as string]: color }}>
          <p className="og-who">
            <i aria-hidden />
            {lines.names[shown.who]}
          </p>
          <p className="og-say">{shown.text}</p>
          {shown.act !== 'none' && (
            <div className="og-row">
              <button type="button" className="og-b1" onClick={primary}>
                {shown.id === 'formatura' ? (last ? lines.ui.bye : lines.ui.ok) : shown.act === 'show' ? lines.ui.show : lines.ui.ok}
              </button>
              {shown.kind !== 'grad' && (
                <>
                  <button type="button" className="og-b2" onClick={() => close('later')}>
                    {lines.ui.later}
                  </button>
                  <button type="button" className="og-b3" onClick={() => close('enough')}>
                    {lines.ui.enough}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Guide;
