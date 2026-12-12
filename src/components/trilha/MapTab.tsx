import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { chooseFork, rollTrail, setParty, type CharId, type PathId, type RollResult, type TrailState } from '../../lib/trilha';
import { Clock } from '../popcorn/ui';
import { REGIONS } from './catalog';
import { fill, plural } from './copy';
import { Die } from './art';
import TrailMap, { tileLine } from './TrailMap';
import EventCard from './EventCard';
import TrailTestPanel from './TrailTestPanel';
import { bonusLabel, nameOf, onTrailFail, say, TBtn, type TrailTabProps } from './ui';

// A aba Mapa: o coração da Trilha (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// se encontrar obstaculos na lógica do game ou tiver ideias [...] de melhorias
// e lapidações pode alterar a vontade. Estilo habbo de sempre com uma pegada
// Dark Fantasy Frutiger Aero".
//
// Em cima, o mapa (TrailMap). Embaixo, presa ao pé do modal, a mesa de jogo:
// a linha da casa tocada, os selos do que espera o próximo dado, o botão do
// dado (ou a escolha do caminho, numa bifurcação) e os poderes do dia. A mesa
// fica sempre à vista porque o mapa é comprido: sem isso, quem joga teria de
// rolar a tela a cada dado.
//
// A jogada é o único espetáculo do modal, e é só encenação: o banco já
// sorteou tudo (RollResult) antes de o dado parar. A ordem:
//   1. o dado gira (~0,9 s) enquanto a resposta chega;
//   2. o número aparece GRANDE, com os bônus ("+1 Pé na estrada", "+2 chuva");
//   3. o grupo anda casa a casa (~220 ms cada);
//   4. o cartão do evento abre (EventCard);
//   5. "Continuar": se o grupo recuou, ele anda de volta no mapa, e só então
//      o estado do banco entra na tela (a posição final é a dele).
// "Só caminho" não abre cartão: seria um toque a mais na jogada mais comum.
// Com "reduzir movimento" nada gira nem anda: o resultado só aparece.

const SPIN_MS = 900;
const SHOW_MS = 800;
const STEP_MS = 220;

type Phase = 'spin' | 'die' | 'walk' | 'event' | 'back';

const MapTab: React.FC<TrailTabProps> = (props) => {
  const { c, isPt, state, userId, clock, apply, touch, goShop } = props;
  const reduced = !!useReducedMotion();
  const [phase, setPhase] = useState<Phase | null>(null);
  const [result, setResult] = useState<RollResult | null>(null);
  // onde o grupo aparece enquanto anda (null = onde o estado diz)
  const [shown, setShown] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [sageOpen, setSageOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // a última jogada sem cartão ("Andou 3 casas. Só caminho.")
  const [note, setNote] = useState<string | null>(null);

  // Se a aba sai de cena no meio da jogada, o estado do banco entra assim mesmo
  // (o dado já foi gasto lá): nada fica para trás.
  const alive = useRef(true);
  const owed = useRef<TrailState | null>(null);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (owed.current) applyRef.current(owed.current, { chips: true });
    };
  }, []);
  const sleep = useCallback((ms: number) => new Promise<void>((done) => window.setTimeout(done, reduced ? 0 : ms)), [reduced]);

  // o fim da jogada: o grupo anda de volta se recuou, e o estado do banco entra
  const settle = useCallback(
    async (next: TrailState, landed: number) => {
      const fellBack = next.exp === state.exp && next.pos < landed && landed - next.pos <= 8;
      if (fellBack && !reduced) {
        setPhase('back');
        for (let at = landed - 1; at >= next.pos; at -= 1) {
          await sleep(STEP_MS);
          if (!alive.current) return;
          setShown(at);
        }
        await sleep(STEP_MS);
        if (!alive.current) return;
      }
      owed.current = null;
      apply(next, { chips: true });
      setPhase(null);
      setResult(null);
      setShown(null);
    },
    [apply, reduced, sleep, state.exp],
  );

  const play = async (mode: 'roll' | 'scout' | 'sage', pick?: number) => {
    if (phase || busy) return;
    setNote(null);
    setPicked(null);
    setSageOpen(false);
    setPhase('spin');
    try {
      const [got] = await Promise.all([rollTrail(mode, pick), sleep(SPIN_MS)]);
      // o banco já mudou (o dado, a posição, talvez fichas): o estúdio precisa saber ao fechar
      touch(true);
      owed.current = got.state;
      if (!alive.current) return;
      setResult(got);
      setPhase('die');
      await sleep(SHOW_MS);
      if (!alive.current) return;
      setPhase('walk');
      if (reduced) setShown(got.landed);
      else {
        for (const at of got.walked) {
          setShown(at);
          await sleep(STEP_MS);
          if (!alive.current) return;
        }
        setShown(got.landed);
        await sleep(160);
        if (!alive.current) return;
      }
      if (got.event.k === 'trail') {
        setNote(`${plural(c.map.moved, got.walked.length)} ${c.map.onlyTrail}`);
        await settle(got.state, got.landed);
        return;
      }
      setPhase('event');
    } catch (error) {
      if (!alive.current) return;
      setPhase(null);
      setResult(null);
      setShown(null);
      onTrailFail(error, c, apply);
    }
  };

  const done = () => {
    if (result) void settle(result.state, result.landed);
  };
  // "Pôr no grupo": o encontrado entra no lugar vago, e o estado que volta já é o da jogada com ele
  const join = async (id: CharId) => {
    if (!result) return;
    setBusy('join');
    try {
      const base = result.state;
      const { state: next } = await setParty([...base.party.filter((m) => m !== id), id].slice(0, 2), base.gear);
      owed.current = next;
      say(fill(c.event.joined, { name: nameOf.char(id, isPt) }));
      if (alive.current) await settle(next, result.landed);
    } catch (error) {
      onTrailFail(error, c, apply);
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  const fork = async (path: PathId) => {
    setBusy(`fork-${path}`);
    try {
      apply((await chooseFork(path)).state);
    } catch (error) {
      onTrailFail(error, c, apply);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const pos = shown ?? state.pos;
  const playing = phase !== null;
  const atFork = state.at_fork;
  const left = state.dice_next_at ? Date.parse(state.dice_next_at) - clock() : null;
  // 12/12/2026: no banco, andar pelo Batedor ou pela Tartaruga também gasta um dado
  const canScout = state.leader.klass === 'scout' && !state.day.scout && state.dice > 0;
  const canSage = state.party.includes('turtle') && !state.day.sage && state.dice > 0;
  const w = state.weather;
  const skies = (['rain', 'fog', 'night'] as const).filter((key) => w[key]);

  // a linha da casa tocada
  let info: string | null = null;
  if (picked === 0) info = c.map.dockLine;
  else if (picked !== null) {
    const region = picked <= 10 ? '1' : picked <= 20 ? '2' : '3';
    const chosen = state.paths[region];
    const twins = state.tiles.filter((t) => t.n === picked);
    const hid = (n: number, kind: string) => state.fog_hidden && n > pos + 1 && !['fork', 'camp', 'boss'].includes(kind);
    // numa casa de caminho ainda não escolhido, a linha conta os dois lados
    info = twins
      .filter((t) => t.path === null || !chosen || t.path === chosen)
      .map((t) => {
        const line = tileLine(t, hid(t.n, t.kind), state, c, isPt);
        if (!t.path || chosen) return line;
        const names = REGIONS[Number(region) as 1 | 2 | 3][t.path];
        return `${isPt ? names.pt : names.en}: ${line}`;
      })
      .join(' / ');
  }

  return (
    <div className="tr-maptab">
      <div className="tr-sky">
        <span className="tr-seal tr-seal--exp">{fill(c.map.exp, { n: state.exp })}</span>
        {skies.length ? (
          skies.map((key) => (
            <span key={key} className={`tr-seal tr-seal--${key}`}>
              {c.map.weather[key]}
            </span>
          ))
        ) : (
          <span className="tr-seal tr-seal--clear">{c.map.weather.clear}</span>
        )}
        {w.city ? <span className="tr-sky-city">{w.city}</span> : null}
      </div>

      <TrailMap c={c} isPt={isPt} state={state} userId={userId} pos={pos} walking={phase === 'walk' || phase === 'back'} picked={picked} onPick={setPicked} />

      {state.tester ? <TrailTestPanel {...props} locked={playing} /> : null}

      {/* a mesa de jogo, presa ao pé do modal */}
      <div className={`tr-dock tr-glass ${playing ? 'is-playing' : ''}`}>
        {phase === 'event' && result ? (
          <EventCard c={c} isPt={isPt} state={state} userId={userId} result={result} busy={busy === 'join'} onDone={done} onJoin={join} />
        ) : playing ? (
          // o dado em cena: girando, depois o número grande com os bônus
          <div className="tr-throw" role="status" aria-live="polite">
            <Die face={phase === 'spin' || !result ? 0 : result.die} scale={5} className={phase === 'spin' ? 'tr-die-spin' : 'tr-die-land'} />
            {result && phase !== 'spin' ? (
              <div className="tr-throw-read">
                <b className="tr-throw-num">{result.die}</b>
                {result.bonus.length ? (
                  <span className="tr-throw-bonus">
                    {result.bonus.map((b, i) => (
                      <span key={i} className={`tr-seal ${b.n < 0 ? 'tr-seal--cap' : 'tr-seal--lift'}`}>
                        {bonusLabel(b, c, isPt)}
                      </span>
                    ))}
                  </span>
                ) : null}
                <span className="tr-fine">{phase === 'back' ? c.map.walkBack : plural(c.map.moved, result.walked.length)}</span>
              </div>
            ) : (
              <p className="tr-line">{c.map.rolling}</p>
            )}
          </div>
        ) : (
          <>
            {info ? (
              <p className="tr-info" aria-live="polite">
                {info}
              </p>
            ) : note ? (
              <p className="tr-info tr-info--note" aria-live="polite">
                {note}
              </p>
            ) : null}
            {state.effects.cap3 || state.effects.lift ? (
              <p className="tr-effects">
                {state.effects.cap3 ? <span className="tr-seal tr-seal--cap">{c.map.cap3}</span> : null}
                {state.effects.lift ? <span className="tr-seal tr-seal--lift">{c.map.lift}</span> : null}
              </p>
            ) : null}
            {atFork ? (
              // a bifurcação: sem escolher o caminho não há dado
              <div className="tr-fork">
                <h3 className="tr-h">{c.map.forkTitle}</h3>
                <div className="tr-fork-options">
                  {(['a', 'b'] as PathId[]).map((path) => {
                    const names = REGIONS[atFork][path];
                    return (
                      <button key={path} type="button" className={`tr-fork-option tr-fork-option--${path}`} disabled={busy !== null} aria-busy={busy === `fork-${path}` || undefined} onClick={() => fork(path)}>
                        <b>{isPt ? names.pt : names.en}</b>
                        <span>{isPt ? names.hintPt : names.hintEn}</span>
                        {atFork === 1 && path === 'b' && w.rain ? <span className="tr-seal tr-seal--rain">{c.map.shortcut}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="tr-play">
                  <TBtn tone="aqua" big disabled={state.dice < 1} onClick={() => play('roll')}>
                    <Die face={5} scale={2} /> {c.map.roll}
                  </TBtn>
                  {state.dice < 1 ? (
                    <div className="tr-wait">
                      {left !== null ? (
                        <p className="tr-clock">
                          {c.map.nextDie} <Clock ms={left} />
                        </p>
                      ) : null}
                      {/* 11/12/2026, 22h55 (Bruno): o dado avulso é da Banca da Cobra */}
                      <TBtn small onClick={goShop}>
                        {c.map.buyDie}
                      </TBtn>
                    </div>
                  ) : left === null ? (
                    <p className="tr-fine tr-center">{c.map.full}</p>
                  ) : null}
                </div>
                {canScout || canSage ? (
                  <div className="tr-powers">
                    {canScout ? (
                      <div className="tr-power" role="group" aria-label={c.map.scoutHint}>
                        <span className="tr-fine">{c.map.scoutHint}</span>
                        {[1, 2].map((n) => (
                          <TBtn key={n} tone="moss" small onClick={() => play('scout', n)}>
                            {fill(c.map.scout, { n })}
                          </TBtn>
                        ))}
                      </div>
                    ) : null}
                    {canSage ? (
                      <div className="tr-power" role="group" aria-label={c.map.sageHint}>
                        <span className="tr-fine">{c.map.sageHint}</span>
                        {sageOpen ? (
                          <span className="tr-sage">
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <button key={n} type="button" className="tr-sage-die" aria-label={String(n)} onClick={() => play('sage', n)}>
                                <Die face={n} scale={2} />
                              </button>
                            ))}
                          </span>
                        ) : (
                          <TBtn tone="violet" small disabled={state.dice < 1} onClick={() => setSageOpen(true)}>
                            {c.map.sage}
                          </TBtn>
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MapTab;
