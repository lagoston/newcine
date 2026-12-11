import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { notifyJackpotChipsChanged } from '../../lib/flyingChip';
import { JACKPOT_TOAST_STYLE } from '../posterJackpot/jackpotToast';
import { pxFor, spHour, type Ctx, type LiveScene } from './kit';
import { createAquarium, type AquariumScene, type FishState } from './aquarium';
import { createSwamp, type SwampScene, type SwampState } from './swamp';
import { loadAquarium } from './aquariumData';
import '../../styles/liveBanners.css';

// O palco dos banners vivos (03/12/2026): o canvas da cena, o laço de quadros,
// a conversa com o banco e os botões em cima do que se toca.
//
//   • live (o cartão do perfil): lê o estado de verdade do dono
//     (get_kit_aquarium / get_kit_swamp), relê a cada 5 minutos enquanto o
//     banner está na tela, e tocar no peixe que boia ou no sapo coroado chama o
//     banco (kit_aquarium_collect / kit_swamp_kiss). Quem chega primeiro leva.
//   • enfeite (Comunidade, Personalizar, Coleção): a mesma cena com o mesmo
//     arranjo do dono, os bichos vivos, sem banco e sem toque.
//
// Bateria (claude/otimizacao/bateria.md): 15 quadros por segundo (o movimento
// do Habbo é de poucos quadros), parado fora da tela e com a aba escondida;
// com "reduzir movimento" (ou still) desenha um quadro só.

export type LiveBannerId = 'aquarium' | 'swamp';

// 11/12/2026 (a Pipoqueira): o aquário de verdade de alguém, como o banco
// devolve (get_aquarium) ou como o modal da Pipoqueira já tem em mãos.
export interface TankFeed {
  // 11/12/2026: size = o tamanho que o peixe cresceu comendo (0 filhote, 1 adulto, 2 gigante)
  fish: { id: number | string; sp: string; hp: number; dead: boolean; size?: number }[];
  decor: string[];
  dirty: number;
  // 11/12/2026: o Zima Blue limpa este aquário (o dono trouxe um amigo)
  zima?: boolean;
  // 11/12/2026: muda a cada comida dada no modal (a cena solta os flocos)
  food?: number;
}

interface Props {
  banner: LiveBannerId;
  ownerId?: string | null;
  live?: boolean;
  still?: boolean;
  // o aquário já carregado por quem monta a cena (o modal da Pipoqueira):
  // com isto a cena não consulta o banco nem vira botão
  tank?: TankFeed | null;
}

// Os peixes do banco viram os peixes da cena. 11/12/2026 (Bruno: "os peixes
// mortos também não dão fichas"): recolher o morto só tira ele do vidro, sem
// ficha subindo (prize null); o tamanho vem do banco (sem ele, adulto).
const sizeOf = (n: number | undefined): FishState['size'] => (n === 0 || n === 2 ? n : 1);
const feedFish = (feed: TankFeed): FishState[] =>
  feed.fish.map((f) => ({
    id: String(f.id),
    species: f.sp as FishState['species'],
    gen: 1,
    status: f.dead ? 'dead' : 'alive',
    age_h: 999,
    frail: !f.dead && f.hp < 45,
    prize: null,
    size: sizeOf(f.size),
  }));

const FRAME_MS = 66;
const POLL_MS = 5 * 60 * 1000;
// altura mínima da cena (em pixels dela): nas capas baixas (a prévia do
// Personalizar) a cena fica presa embaixo e o céu é cortado
const MIN_H = 40;

const DECOR_FISH: FishState[] = [
  { species: 'clown', gen: 1, status: 'alive', age_h: 200, frail: false },
  { species: 'tang', gen: 1, status: 'alive', age_h: 200, frail: false },
];

const COPY = {
  pt: {
    clown: 'Recolher o peixe',
    tang: 'Recolher o peixe',
    prince: 'Beijar o sapo coroado',
    gotClown: 'Você recolheu o peixe: +1 ficha comum.',
    gotTang: 'Você recolheu o peixe: +1 ficha especial.',
    gotLegend: 'A coroa virou uma ficha lendária.',
    gotNothing: 'Você tirou o peixe do aquário.',
    takenFish: 'Alguém pescou antes de você.',
    takenFrog: 'Alguém chegou antes de você.',
    gone: 'O encanto passou.',
    signIn: 'Entre na sua conta para isso.',
    generic: 'Não deu agora. Tente de novo.',
    feed: 'Dar comida',
    feedHungry: 'Com fome · Dar comida',
    feedAria: 'Dar comida aos peixes deste aquário',
    fedOwn: 'Comida servida: barriga cheia por 7 dias.',
    fedOther: 'Você deu comida aos peixes. Obrigado!',
    fedAlready: 'Eles já comeram hoje.',
  },
  en: {
    clown: 'Net the fish',
    tang: 'Net the fish',
    prince: 'Kiss the crowned frog',
    gotClown: 'You netted the fish: +1 chip.',
    gotTang: 'You netted the fish: +1 special chip.',
    gotLegend: 'The crown turned into a legendary chip.',
    gotNothing: 'You took the fish out of the tank.',
    takenFish: 'Someone got there first.',
    takenFrog: 'Someone got there first.',
    gone: 'The spell has passed.',
    signIn: 'Sign in to do that.',
    generic: "Couldn't do it now. Try again.",
    feed: 'Feed',
    feedHungry: 'Hungry · Feed',
    feedAria: 'Feed the fish in this tank',
    fedOwn: 'Food served: full bellies for 7 days.',
    fedOther: 'You fed the fish. Thank you!',
    fedAlready: 'They already ate today.',
  },
};

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduce(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduce;
}

const LiveBannerStage: React.FC<Props> = ({ banner, ownerId = null, live = false, still = false, tank = null }) => {
  const { i18n } = useTranslation();
  const c = COPY[i18n.language?.startsWith('pt') ? 'pt' : 'en'];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<LiveScene | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, cw: 0, ch: 0, px: 2 });
  const buttonsRef = useRef(new Map<string, HTMLButtonElement>());
  const busyRef = useRef(false);
  const canActRef = useRef(false);
  const [targetIds, setTargetIds] = useState<string[]>([]);
  // 11/12/2026 (Bruno: "Coloque um botão de alimentar no banner do usuário.
  // Outro usuário pode alimentar os peixes dele através"): o botão aparece
  // quando quem olha tem conta, há peixe vivo e o aquário não comeu hoje
  const [feedable, setFeedable] = useState<{ hungry: number } | null>(null);
  const [feeding, setFeeding] = useState(false);
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const reduce = useReducedMotion();
  const frozen = still || reduce;
  const isLive = live && !!ownerId && !tank;
  const fed = Boolean(tank);

  const paintOnce = useCallback(() => {
    const scene = sceneRef.current;
    const ctx = canvasRef.current?.getContext('2d') as Ctx | null;
    if (!scene || !ctx) return;
    const now = performance.now();
    scene.step(16, now);
    scene.draw(ctx, now);
  }, []);

  // a posição dos botões acompanha o que se toca (sem re-render a cada quadro)
  const syncTargets = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene || !isLive) return;
    const list = scene.targets();
    const ids = list.map((t) => t.id).join(',');
    setTargetIds((prev) => (prev.join(',') === ids ? prev : list.map((t) => t.id)));
    const { px } = sizeRef.current;
    const top = sizeRef.current.h - sizeRef.current.ch * px;
    for (const t of list) {
      const btn = buttonsRef.current.get(t.id);
      if (!btn) continue;
      btn.style.left = `${Math.round(t.x * px)}px`;
      btn.style.top = `${Math.round(top + t.y * px)}px`;
      btn.style.width = `${Math.round(t.w * px)}px`;
      btn.style.height = `${Math.round(t.h * px)}px`;
    }
  }, [isLive]);

  // a cena (uma por banner e dono)
  useEffect(() => {
    const seedKey = ownerId || banner;
    if (banner === 'aquarium') {
      // `fed`: o aquário de verdade veio de quem monta a cena (vivo, sem toque de pescar)
      const scene = createAquarium({ seedKey, live: isLive || fed, ownerKey: isLive ? ownerId : null });
      if (!isLive && !fed) scene.setFish(DECOR_FISH);
      sceneRef.current = scene;
    } else {
      sceneRef.current = createSwamp({ seedKey, live: isLive });
    }
    const { cw, ch } = sizeRef.current;
    if (cw && ch) {
      sceneRef.current.resize(cw, ch);
      paintOnce();
    }
  }, [banner, ownerId, isLive, fed, paintOnce]);

  // o aquário entregue por quem monta a cena
  useEffect(() => {
    const scene = sceneRef.current;
    if (!tank || banner !== 'aquarium' || !scene) return;
    (scene as AquariumScene).setFish(feedFish(tank));
    (scene as AquariumScene).setTank({ decor: tank.decor, dirty: tank.dirty, zima: tank.zima });
    if (frozen) paintOnce();
  }, [tank, banner, ownerId, isLive, fed, frozen, paintOnce]);

  // a comida dada no modal: os flocos caem (não na primeira montagem)
  const food = tank?.food ?? 0;
  const lastFood = useRef(food);
  useEffect(() => {
    if (food === lastFood.current) return;
    lastFood.current = food;
    if (banner === 'aquarium' && !frozen) (sceneRef.current as AquariumScene | null)?.dropFood(performance.now());
  }, [food, banner, frozen]);

  // o tamanho: o canvas em pixels da cena, esticado sem suavizar
  useEffect(() => {
    const wrap = wrapRef.current;
    const cv = canvasRef.current;
    if (!wrap || !cv) return;
    const fit = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (!w || !h) return;
      const px = pxFor(h);
      const lw = Math.ceil(w / px);
      const lh = Math.max(MIN_H, Math.ceil(h / px));
      if (lw === sizeRef.current.cw && lh === sizeRef.current.ch && h === sizeRef.current.h) return;
      sizeRef.current = { w, h, cw: lw, ch: lh, px };
      cv.width = lw;
      cv.height = lh;
      cv.style.width = `${lw * px}px`;
      cv.style.height = `${lh * px}px`;
      sceneRef.current?.resize(lw, lh);
      paintOnce();
      syncTargets();
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(wrap);
    return () => ro?.disconnect();
  }, [paintOnce, syncTargets]);

  // o laço de quadros
  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const ctx = cv.getContext('2d') as Ctx;
    if (frozen) {
      paintOnce();
      syncTargets();
      return;
    }
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries.some((e) => e.isIntersecting);
          })
        : null;
    io?.observe(wrap);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) {
        last = now;
        return;
      }
      if (now - last < FRAME_MS) return;
      const dt = Math.min(200, now - last);
      last = now;
      const scene = sceneRef.current;
      if (!scene) return;
      scene.step(dt, now);
      scene.draw(ctx, now);
      syncTargets();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
    };
  }, [frozen, paintOnce, syncTargets]);

  // o estado de verdade do dono
  // (11/12/2026: o aquário vem de aquariumData.ts, a mesma cópia da moldura)
  const load = useCallback(async (fresh = false) => {
    if (!isLive || !ownerId) return;
    try {
      const reply =
        banner === 'aquarium' ? { data: await loadAquarium(ownerId, fresh), error: null } : await supabase.rpc('get_kit_swamp', { p_owner: ownerId });
      const { data, error } = reply;
      const scene = sceneRef.current;
      if (error || !scene || !data) throw error ?? new Error('sem resposta');
      const ok = !!data.ok;
      if (banner === 'aquarium') {
        // 11/12/2026: os peixes, os enfeites e a sujeira de verdade (get_aquarium);
        // antes eram os dois peixes do kit (get_kit_aquarium, que segue no banco
        // para o aplicativo antigo)
        canActRef.current = ok && !!data.can_collect;
        // quem veste o banner sem ter o aquário (data.tank falso) mostra o casal de mostruário
        const real = ok && data.tank !== false;
        (scene as AquariumScene).setFish(real ? feedFish(data as TankFeed) : DECOR_FISH);
        if (real) (scene as AquariumScene).setTank({ decor: (data.decor as string[]) ?? [], dirty: Number(data.dirty) || 0, zima: data.zima === true });
        const feedNow = real && !!data.can_feed && !data.feed_at;
        setFeedable(feedNow ? { hungry: Number(data.hungry) || 0 } : null);
      } else {
        canActRef.current = ok && !!data.can_kiss;
        const s: SwampState = ok ? { prince: !!data.prince, glint: !!data.glint, kissed: !!data.kissed } : { prince: false, glint: false, kissed: false };
        (scene as SwampScene).setSwamp(s);
      }
      if (frozen) paintOnce();
      syncTargets();
    } catch (err) {
      console.error('Banner vivo:', err);
      if (banner === 'aquarium') (sceneRef.current as AquariumScene | null)?.setFish(DECOR_FISH);
    }
  }, [banner, ownerId, isLive, frozen, paintOnce, syncTargets]);

  useEffect(() => {
    if (!isLive) return;
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, POLL_MS);
    // o pântano: na virada das 18h e das 6h o sapo pode aparecer ou sumir
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isLive, load]);

  const act = useCallback(
    async (id: string) => {
      const scene = sceneRef.current;
      if (!scene || busyRef.current) return;
      if (!canActRef.current) {
        toast(c.signIn, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
        return;
      }
      busyRef.current = true;
      const started = performance.now();
      scene.begin(id, started);
      setTargetIds([]);
      try {
        const { data, error } =
          banner === 'aquarium'
            ? await supabase.rpc('aquarium_collect', { p_owner: ownerId, p_fish: Number(id) })
            : await supabase.rpc('kit_swamp_kiss', { p_owner: ownerId });
        const ok = !error && !!data?.ok;
        // a rede chega no peixe (ou o sapo fecha os olhos) antes da resposta
        const wait = Math.max(0, 480 - (performance.now() - started));
        await new Promise((r) => setTimeout(r, wait));
        scene.finish(id, ok, performance.now());
        if (frozen) paintOnce();
        if (ok) {
          const msg = data.prize === 'legend' ? c.gotLegend : data.prize === 'special' ? c.gotTang : banner === 'aquarium' && !data.prize ? c.gotNothing : c.gotClown;
          if (banner === 'aquarium') void loadAquarium(ownerId as string, true);
          window.setTimeout(() => toast.success(msg, { style: JACKPOT_TOAST_STYLE, id: 'live-banner', duration: 4200 }), 700);
          notifyJackpotChipsChanged(typeof data.tickets === 'number' ? { tickets: data.tickets } : {});
        } else {
          const code = data?.error || '';
          const msg =
            code === 'taken'
              ? banner === 'aquarium'
                ? c.takenFish
                : c.takenFrog
              : code === 'not_now' || code === 'alive' || code === 'off'
                ? c.gone
                : code === 'closed' || code === 'not_authenticated'
                  ? c.signIn
                  : c.generic;
          toast(msg, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
        }
      } catch (err) {
        console.error('Banner vivo (toque):', err);
        scene.finish(id, false, performance.now());
        toast(c.generic, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
      } finally {
        busyRef.current = false;
        window.setTimeout(() => load(true), 2200);
      }
    },
    [banner, ownerId, c, frozen, paintOnce, load],
  );

  // dar comida pelo banner (o dono ou qualquer pessoa com conta)
  const feed = useCallback(async () => {
    if (!ownerId || feeding) return;
    if (!viewerId) {
      toast(c.signIn, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
      return;
    }
    setFeeding(true);
    try {
      const { data, error } = await supabase.rpc('aquarium_feed', { p_owner: ownerId });
      if (error) throw error;
      if (data?.ok) {
        if (!frozen) (sceneRef.current as AquariumScene | null)?.dropFood(performance.now());
        setFeedable(null);
        toast.success(viewerId === ownerId ? c.fedOwn : c.fedOther, { style: JACKPOT_TOAST_STYLE, id: 'live-banner', duration: 4200 });
      } else {
        toast(data?.error === 'full' ? c.fedAlready : data?.error === 'not_authenticated' ? c.signIn : c.generic, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
      }
    } catch (err) {
      console.error('Banner vivo (comida):', err);
      toast(c.generic, { style: JACKPOT_TOAST_STYLE, id: 'live-banner' });
    } finally {
      setFeeding(false);
      window.setTimeout(() => load(true), 1500);
    }
  }, [ownerId, feeding, viewerId, c, frozen, load]);

  // tocar na água: a onda e o susto de quem está perto
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLive || e.target !== e.currentTarget) return;
    const scene = sceneRef.current;
    const wrap = wrapRef.current;
    if (!scene || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const { px } = sizeRef.current;
    const top = sizeRef.current.h - sizeRef.current.ch * px;
    scene.tap((e.clientX - rect.left) / px, (e.clientY - rect.top - top) / px, performance.now());
    if (frozen) paintOnce();
  };

  const label = banner === 'aquarium' ? c.clown : c.prince;

  return (
    <div ref={wrapRef} className={`lb-stage ${isLive ? 'is-live' : ''}`} onPointerDown={onPointerDown} aria-hidden={isLive ? undefined : true}>
      <canvas ref={canvasRef} className="lb-canvas" aria-hidden />
      {isLive &&
        targetIds.map((id) => (
          <button
            key={id}
            type="button"
            className="lb-target"
            aria-label={label}
            ref={(el) => {
              if (el) buttonsRef.current.set(id, el);
              else buttonsRef.current.delete(id);
            }}
            onClick={() => act(id)}
          />
        ))}
      {isLive && banner === 'aquarium' && feedable && (
        <button type="button" className={`lb-feed ${feedable.hungry > 0 ? 'is-hungry' : ''}`} aria-label={c.feedAria} aria-busy={feeding || undefined} disabled={feeding} onClick={feed}>
          <span className="lb-feed-flakes" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          {feedable.hungry > 0 ? c.feedHungry : c.feed}
        </button>
      )}
    </div>
  );
};

export default LiveBannerStage;

// A luz do aquário e a noite do pântano também no resto do cartão (o espaço
// da cor do perfil), pedido do Bruno: "Se achar que esses novos banners
// interativos devem ocupar além do espaço atual do banner, também o espaço da
// 'cor' dele que envolve elemento como o nome do usuário, o faça." O aquário
// joga a luz dançante na parede (só com a luz acesa, das 8h às 22h); o pântano
// solta vaga-lumes e um fio de névoa (vaga-lumes só à noite). Tudo fraco, atrás
// do texto, sem tirar o contraste.
// A rede de luz (80 × 80 pontos, esticada 2×): três ondas que fecham no
// próprio ladrilho, e a luz mora onde elas quase se anulam.
let causticUrl: string | null = null;
function causticTile(): string {
  if (causticUrl) return causticUrl;
  try {
    const N = 80;
    const cv = document.createElement('canvas');
    cv.width = N;
    cv.height = N;
    const ctx = cv.getContext('2d') as Ctx;
    ctx.fillStyle = '#e6fbff';
    const k = (Math.PI * 2) / N;
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) {
        const v = Math.sin(k * (2 * x + y)) + Math.sin(k * (-x + 3 * y)) + Math.sin(k * (3 * x - 2 * y));
        if (Math.abs(v) < 0.17) ctx.fillRect(x, y, 1, 1);
      }
    }
    causticUrl = `url(${cv.toDataURL()})`;
  } catch {
    causticUrl = 'none';
  }
  return causticUrl;
}

export const LiveBannerAmbient: React.FC<{ banner: LiveBannerId }> = ({ banner }) => {
  const [hour, setHour] = useState(() => spHour());
  useEffect(() => {
    const t = window.setInterval(() => setHour(spHour()), 10 * 60 * 1000);
    return () => window.clearInterval(t);
  }, []);
  const lamp = hour >= 8 && hour < 22;
  const night = hour >= 18 || hour < 6;
  if (banner === 'aquarium') {
    return (
      <span aria-hidden className={`lb-ambient lb-ambient--aquarium ${lamp ? '' : 'is-off'}`} style={{ '--lb-caustic': causticTile() } as React.CSSProperties}>
        <span className="lb-caustic lb-caustic--a" />
        <span className="lb-caustic lb-caustic--b" />
      </span>
    );
  }
  return (
    <span aria-hidden className={`lb-ambient lb-ambient--swamp ${night ? 'is-night' : ''}`}>
      <span className="lb-mist" />
      {night && Array.from({ length: 7 }, (_, i) => <span key={i} className="lb-fly" style={{ '--i': i } as React.CSSProperties} />)}
    </span>
  );
};
