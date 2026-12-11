import React, { useEffect, useRef, useState } from 'react';
import { claimMission, harvestPopcorn } from '../../lib/popcorn';
import { fill, plural } from './copy';
import { Bag, Cart, Robot, burstUrl } from './art';
import { Btn, FilmLink, fmtClock, inviteFriend, onFail, say, useInvitePoster, useSecond, type TabProps } from './ui';
import TestPanel from './TestPanel';

// A aba da Pipoqueira (11/12/2026): a bandeja, as missões e o robô.
//
// Pedido do Bruno (10/12/2026): "a cada 24 horas ela vai dar um saquinho de
// pipocas. Para acelerar a pipoqueira em 6, 8 ou 12 horas, com uma missão ou
// até um convite de amigo que adiciona o item robô pipoqueiro que acelera a
// fabricação das pipocas em 2x para sempre."

// 11/12/2026 (Bruno: "na arte poderia inserir os filmes/séries a qual
// pertencem"; das opções, "Robô Selvagem"): o robô segue com o desenho nosso,
// vestido de pipoqueiro, e o cartão cita o filme pelo nome, como os peixes.
const ROBOT_FILM = { id: 1184918, pt: 'Robô Selvagem', en: 'The Wild Robot' };

const MachineTab: React.FC<TabProps> = ({ c, isPt, state, clock, apply, reload }) => {
  const m = c.machine;
  const [busy, setBusy] = useState<string | null>(null);
  useInvitePoster(!state.robot, isPt);
  const cooking = state.ready < state.cap && !!state.next_at;
  useSecond(cooking);
  const left = cooking ? Date.parse(state.next_at as string) - clock() : 0;
  const period = state.period_s * 1000;
  const done = cooking ? Math.min(1, Math.max(0, 1 - left / period)) : 1;

  // o saquinho ficou pronto com o modal aberto: pergunta ao banco de novo (uma vez por saquinho)
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!cooking || left > 0 || asked.current === state.next_at) return;
    asked.current = state.next_at;
    reload();
  }, [cooking, left, state.next_at, reload]);

  const harvest = async () => {
    setBusy('harvest');
    try {
      const out = await harvestPopcorn();
      apply(out.state, { studio: true });
      say(plural(m.got, out.got));
    } catch (error) {
      onFail(error, c, apply);
    } finally {
      setBusy(null);
    }
  };

  const claim = async (key: string) => {
    setBusy(key);
    try {
      const out = await claimMission(key);
      apply(out.state, { studio: true });
      say(fill(m.skipped, { h: out.hours }));
    } catch (error) {
      onFail(error, c, apply, { full: m.harvestFirst });
    } finally {
      setBusy(null);
    }
  };

  const invite = async () => {
    setBusy('invite');
    await inviteFriend(c);
    setBusy(null);
  };

  return (
    <>
      <section className="pop-stage pop-stage--machine" style={{ backgroundImage: burstUrl() }}>
        <div className="pop-bulbs" aria-hidden>
          {Array.from({ length: 11 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="pop-actors">
          <Cart level={state.ready} cap={state.cap} cooking={cooking} happy={state.ready > 0} />
          {state.robot ? <Robot /> : null}
        </div>
        <div className="pop-tray" role="img" aria-label={plural(m.ready, state.ready)}>
          {Array.from({ length: state.cap }, (_, i) =>
            i < state.ready ? (
              <span key={i} className="pop-slot is-ready">
                <Bag scale={3} />
              </span>
            ) : i === state.ready && cooking ? (
              <span key={i} className="pop-slot is-cooking">
                <Bag empty scale={3} />
                <span className="pop-slot-fill" style={{ transform: `scaleY(${done.toFixed(3)})` }} />
              </span>
            ) : (
              <span key={i} className="pop-slot">
                <Bag empty scale={3} />
              </span>
            ),
          )}
        </div>
        {cooking ? (
          <p className="pop-clock">
            {m.next} <b>{fmtClock(left)}</b>
          </p>
        ) : (
          <p className="pop-clock is-full">{m.full}</p>
        )}
        <Btn tone="red" className="pop-harvest" disabled={state.ready < 1} busy={busy === 'harvest'} onClick={harvest}>
          {m.harvest}
          {state.ready > 0 ? (
            <span className="pop-btn-count">
              <Bag /> {state.ready}
            </span>
          ) : null}
        </Btn>
        <p className="pop-fine">{fill(m.rate, { h: Math.round(state.period_s / 3600), cap: state.cap })}</p>
      </section>

      <section className="pop-card">
        <h3 className="pop-h">{m.missions}</h3>
        <p className="pop-fine">{m.missionsHint}</p>
        <ul className="pop-missions">
          {state.missions.map((mission) => {
            const ok = mission.progress >= mission.goal;
            return (
              <li key={mission.key} className={`pop-mission ${mission.claimed ? 'is-claimed' : ok ? 'is-done' : ''}`}>
                <span className="pop-mission-what">
                  {m.mission[mission.key]}
                  <span className="pop-mission-count">
                    {mission.progress}/{mission.goal}
                  </span>
                </span>
                {mission.claimed ? (
                  <span className="pop-stamp">{m.done}</span>
                ) : (
                  <Btn tone="butter" small disabled={!ok} busy={busy === mission.key} onClick={() => claim(mission.key)}>
                    {fill(m.skip, { h: mission.hours })}
                  </Btn>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={`pop-card pop-card--robot ${state.robot ? 'is-on' : ''}`}>
        <Robot off={!state.robot} />
        <div>
          <h3 className="pop-h">{m.robot}</h3>
          <p className="pop-fine">{state.robot ? m.robotOn : m.robotOff}</p>
          <FilmLink film={ROBOT_FILM} isPt={isPt} label={c.film} />
          {state.robot ? null : (
            <Btn tone="cream" small busy={busy === 'invite'} onClick={invite}>
              {m.invite}
            </Btn>
          )}
        </div>
      </section>
      <TestPanel c={c} state={state} apply={apply} />
    </>
  );
};

export default MachineTab;
