import React, { useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { PathId, RegionId, TrailState, TrailTile } from '../../lib/trilha';
import { ENEMIES, REGIONS, TRAPS } from './catalog';
import { fill, type TrailCopy } from './copy';
import { CharArt, RegionBanner, TileIcon } from './art';
import LeaderArt from './LeaderArt';
import { powerText } from './ui';

// O mapa das 30 casas (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// Três faixas, uma por região (Margem, Brejo Fundo, Ilha da Névoa). Em cada
// uma a trilha serpenteia: as casas comuns vão da esquerda para a direita até
// a bifurcação; os dois caminhos voltam lado a lado da direita para a esquerda
// (a em cima, b embaixo); e as casas depois deles (o acampamento, o chefe)
// seguem de novo para a direita. Tudo sai de `state.tiles`: o aplicativo não
// sabe o mapa de cor.
//
// O grupo é uma peça só (o líder e até dois companheiros atrás) que mora
// dentro da casa onde está. Quando a casa muda, o framer-motion desliza a peça
// de uma para a outra (layoutId); com "reduzir movimento" ela só aparece.

// A linha que descreve uma casa: "Casa 7 · Baú", "Casa 17 · Salamandra Ladra, força 7".
export function tileLine(tile: TrailTile, hidden: boolean, state: TrailState, c: TrailCopy, isPt: boolean): string {
  const head = fill(c.map.tile, { n: tile.n });
  if (hidden) return `${head} · ${c.map.kind.hidden}`;
  const k = c.map.kind;
  const foe = (id: keyof typeof ENEMIES) => `${isPt ? ENEMIES[id].pt : ENEMIES[id].en}, ${powerText(c, state.enemies[id])}`;
  let what: string;
  if (tile.kind === 'enemy' && tile.what && tile.what in ENEMIES) what = foe(tile.what as keyof typeof ENEMIES);
  else if (tile.kind === 'boss') what = foe('boss');
  else if (tile.kind === 'flood') what = state.weather.rain ? foe('flood') : k.floodDry;
  else if (tile.kind === 'trap' && tile.what && tile.what in TRAPS) {
    const trap = TRAPS[tile.what as keyof typeof TRAPS];
    what = `${isPt ? trap.pt : trap.en}: ${isPt ? trap.doPt : trap.doEn}`;
  } else if (tile.kind === 'chest' || tile.kind === 'meet' || tile.kind === 'fork' || tile.kind === 'camp') what = k[tile.kind];
  else what = k.trail;
  return `${head} · ${what}`;
}

// as casas que a neblina nunca esconde: o grupo sempre para nelas, então todo mundo sabe onde ficam
const LANDMARK = new Set(['fork', 'camp', 'boss']);

interface Props {
  c: TrailCopy;
  isPt: boolean;
  state: TrailState;
  userId: string;
  // onde o grupo aparece (durante a jogada ele anda antes de o estado novo entrar)
  pos: number;
  // a peça está andando (não pisca nem bate asa parada)
  walking: boolean;
  picked: number | null;
  onPick: (n: number | null) => void;
}

const regionOf = (n: number): RegionId => (n <= 10 ? 1 : n <= 20 ? 2 : 3);

const Party: React.FC<Pick<Props, 'state' | 'userId' | 'walking'> & { reduced: boolean }> = ({ state, userId, walking, reduced }) => {
  const ref = useRef<HTMLSpanElement>(null);
  // A tela rola sozinha até o grupo. A peça nasce de novo em cada casa (ela
  // mora dentro da casa), então isto roda ao abrir e a cada casa andada, e não
  // a cada segundo do relógio (o que brigaria com o dedo de quem rola o mapa).
  // Ao abrir, o grupo vai para o meio da tela. Andando, a tela só se mexe se
  // ele for sair de vista (a folga do CSS, scroll-margin, desconta a barra do
  // topo e a mesa de jogo): rolar a cada passo faria o mapa tremer.
  const walkingRef = useRef(walking);
  walkingRef.current = walking;
  useEffect(() => {
    ref.current?.scrollIntoView({ block: walkingRef.current ? 'nearest' : 'center', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced]);
  return (
    <motion.span ref={ref} className={`tr-party ${walking ? 'is-walking' : ''}`} layoutId={reduced ? undefined : 'tr-party'} transition={{ type: 'tween', duration: 0.2, ease: 'linear' }} aria-hidden>
      {state.party.slice(0, 2).map((id, i) => (
        <CharArt key={id} id={id} scale={1} still className={`tr-party-mate tr-party-mate--${i}`} />
      ))}
      <LeaderArt leader={state.leader} userId={userId} scale={2} className="tr-party-leader" />
    </motion.span>
  );
};

const TrailMap: React.FC<Props> = ({ c, isPt, state, userId, pos, walking, picked, onPick }) => {
  const reduced = !!useReducedMotion();
  const regions = useMemo(() => {
    const out: { id: RegionId; lead: TrailTile[]; a: TrailTile[]; b: TrailTile[]; tail: TrailTile[] }[] = [];
    ([1, 2, 3] as RegionId[]).forEach((id) => {
      const mine = state.tiles.filter((t) => regionOf(t.n) === id).sort((x, y) => x.n - y.n);
      const forkAt = mine.find((t) => t.kind === 'fork')?.n ?? 0;
      out.push({
        id,
        lead: mine.filter((t) => t.path === null && t.n <= forkAt),
        a: mine.filter((t) => t.path === 'a'),
        b: mine.filter((t) => t.path === 'b'),
        tail: mine.filter((t) => t.path === null && t.n > forkAt),
      });
    });
    return out;
  }, [state.tiles]);

  const party = <Party state={state} userId={userId} walking={walking} reduced={reduced} />;
  const tileButton = (tile: TrailTile) => {
    const region = regionOf(tile.n);
    const chosen = state.paths[String(region) as '1' | '2' | '3'];
    const off = !!chosen && !!tile.path && tile.path !== chosen;
    const hidden = state.fog_hidden && tile.n > pos + 1 && !LANDMARK.has(tile.kind);
    const here = tile.n === pos && !off && (tile.path === null || tile.path === chosen);
    const line = tileLine(tile, hidden, state, c, isPt);
    // a casa alagada só mostra o jacaré quando chove
    const icon = hidden ? 'hidden' : tile.kind === 'flood' && !state.weather.rain ? 'trail' : tile.kind;
    return (
      <button
        key={`${tile.n}${tile.path ?? ''}`}
        type="button"
        className={`tr-tile tr-tile--${hidden ? 'hidden' : tile.kind} ${off ? 'is-off' : ''} ${here ? 'is-here' : ''} ${tile.n < pos && !off ? 'is-done' : ''} ${picked === tile.n ? 'is-picked' : ''}`}
        aria-label={here ? `${line} · ${c.map.here}` : line}
        aria-pressed={picked === tile.n}
        onClick={() => onPick(picked === tile.n ? null : tile.n)}
      >
        <TileIcon kind={icon} scale={3} />
        <span className="tr-tile-n" aria-hidden>
          {tile.n}
        </span>
        {here ? party : null}
      </button>
    );
  };

  const pathRow = (region: RegionId, path: PathId, tiles: TrailTile[]) => {
    const chosen = state.paths[String(region) as '1' | '2' | '3'];
    const names = REGIONS[region][path];
    // o atalho de canoa: com chuva, o caminho alagado da Margem anda mais
    const shortcut = region === 1 && path === 'b' && state.weather.rain;
    return (
      <div className={`tr-path tr-path--${path} ${chosen && chosen !== path ? 'is-off' : ''} ${chosen === path ? 'is-chosen' : ''}`}>
        <p className="tr-path-name">
          <span>{isPt ? names.pt : names.en}</span>
          {shortcut ? (
            <span className="tr-seal tr-seal--rain" title={c.map.shortcutHint}>
              {c.map.shortcut}
            </span>
          ) : null}
        </p>
        <div className="tr-row tr-row--back">{tiles.map(tileButton)}</div>
      </div>
    );
  };

  return (
    <div className={`tr-map ${state.weather.rain ? 'is-rain' : ''} ${state.weather.fog ? 'is-fog' : ''} ${state.weather.night ? 'is-night' : ''}`}>
      {regions.map((region) => (
        <section key={region.id} className={`tr-region tr-region--${region.id}`} aria-label={isPt ? REGIONS[region.id].pt : REGIONS[region.id].en}>
          <div className="tr-region-bg" aria-hidden>
            <RegionBanner region={region.id} />
          </div>
          <h3 className="tr-region-name">
            <span>{region.id}</span> {isPt ? REGIONS[region.id].pt : REGIONS[region.id].en}
          </h3>
          <div className="tr-row">
            {region.id === 1 ? (
              <button
                type="button"
                className={`tr-tile tr-tile--start ${pos === 0 ? 'is-here' : 'is-done'} ${picked === 0 ? 'is-picked' : ''}`}
                aria-label={pos === 0 ? `${c.map.dockLine} · ${c.map.here}` : c.map.dockLine}
                aria-pressed={picked === 0}
                onClick={() => onPick(picked === 0 ? null : 0)}
              >
                <TileIcon kind="start" scale={3} />
                {pos === 0 ? party : null}
              </button>
            ) : null}
            {region.lead.map(tileButton)}
          </div>
          <i className="tr-bend tr-bend--split" aria-hidden />
          {pathRow(region.id, 'a', region.a)}
          {pathRow(region.id, 'b', region.b)}
          <i className="tr-bend tr-bend--join" aria-hidden />
          <div className="tr-row">{region.tail.map(tileButton)}</div>
        </section>
      ))}
      {/* a chuva e os vaga-lumes são só enfeite de CSS (somem com "reduzir movimento") */}
      {state.weather.rain ? <i className="tr-rain" aria-hidden /> : null}
      {state.weather.night ? (
        <span className="tr-flies" aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37 + 9) % 94}%`, top: `${(i * 53 + 6) % 92}%`, animationDelay: `${(i * 0.43) % 3}s` }} />
          ))}
        </span>
      ) : null}
    </div>
  );
};

// o relógio do modal redesenha a aba a cada segundo; o mapa só se redesenha quando algo dele muda
export default React.memo(TrailMap);
