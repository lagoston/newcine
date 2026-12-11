import React, { useState } from 'react';
import { testPanel } from '../../lib/popcorn';
import { Btn, onFail, type TabProps } from './ui';

// O painel de teste da Conta Diretor (11/12/2026).
//
// O jogo está fechado para todos ("deixe só para o diretor enquanto fazemos
// ajustes", Bruno, 10/12/2026) e todas as contas começam com 0 pipocas ("Zere
// todas as contas"). A Conta Diretor não pode convidar ninguém e, do zero,
// levaria dias para juntar pipoca: sem este painel não haveria como ver o
// robô, o Zima Blue, a banca e o lago antes de abrir. O banco só atende a
// Conta Diretor (popcorn_test); para qualquer outra pessoa o painel nem aparece
// (state.tester vem do banco).
//
// 11/12/2026 (Bruno: "da mesma forma que consigo ativar a sujeira do aquario
// para testar com a conta diretor, seria interessante eu ter controle para
// simular a alimentação e morte dos peixes"): na aba Aquário (tank), um peixe
// sorteado a mais e a última comida dos peixes vivos voltando no tempo: 25
// horas (a comida liberada), 8 dias (com fome), 9 dias e meio (quase morrendo)
// e 10 dias (morrem). As regras são as de sempre, no banco.
const TestPanel: React.FC<Pick<TabProps, 'c' | 'state' | 'apply'> & { tank?: boolean }> = ({ c, state, apply, tank }) => {
  const x = c.machine.test;
  const [busy, setBusy] = useState<string | null>(null);
  if (!state.tester) return null;
  const run = async (what: Parameters<typeof testPanel>[0], n?: number) => {
    setBusy(`${what}${n ?? ''}`);
    try {
      apply(await testPanel(what, n), { studio: true });
    } catch (error) {
      onFail(error, c, apply, { no_tank: x.noTank, no_fish: x.noFish, tank_full: x.tankFull });
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="pop-card pop-test">
      <h3 className="pop-h">{x.title}</h3>
      <p className="pop-fine">{x.hint}</p>
      <div className="pop-test-row" role="group" aria-label={x.friend}>
        <span>{x.friend}</span>
        <Btn tone={state.robot ? 'moss' : 'cream'} small aria-pressed={state.robot} busy={busy === 'friends1'} onClick={() => run('friends', 1)}>
          {x.yes}
        </Btn>
        <Btn tone={state.robot ? 'cream' : 'moss'} small aria-pressed={!state.robot} busy={busy === 'friends0'} onClick={() => run('friends', 0)}>
          {x.no}
        </Btn>
      </div>
      <div className="pop-test-row">
        <Btn tone="butter" small busy={busy === 'popcorn10'} onClick={() => run('popcorn', 10)}>
          {x.popcorn}
        </Btn>
        <Btn tone="water" small busy={busy === 'bait'} onClick={() => run('bait')}>
          {x.bait}
        </Btn>
        <Btn tone="cream" small busy={busy === 'dirty'} onClick={() => run('dirty')}>
          {x.dirty}
        </Btn>
        {tank ? (
          <Btn tone="water" small busy={busy === 'fish'} onClick={() => run('fish')}>
            {x.fish}
          </Btn>
        ) : null}
      </div>
      {tank ? (
        <>
          <p className="pop-fine">
            <b>{x.hunger}</b> {x.hungerHint}
          </p>
          <div className="pop-test-row" role="group" aria-label={x.hunger}>
            {(
              [
                [25, x.fed25, 'moss'],
                [192, x.fed8d, 'butter'],
                [228, x.fed9d, 'cream'],
                [241, x.starve, 'red'],
              ] as const
            ).map(([hours, label, tone]) => (
              <Btn key={hours} tone={tone} small busy={busy === `hunger${hours}`} onClick={() => run('hunger', hours)}>
                {label}
              </Btn>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
};

export default TestPanel;
