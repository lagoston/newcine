import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { testPanel } from '../../lib/popcorn';
import { Btn, onFail, type TabProps } from './ui';
import { SPECIES } from './species';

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
//
// 11/12/2026 (o aquário que cresce): o peixe a mais pode ser escolhido (para
// ver o tubarão, as baleias de guarda e os tamanhos) e "Crescer" dá comidas de
// crescimento aos peixes vivos sem mexer na fome.
//
// 12/12/2026 (Bruno: "Permita o diretor entregar um convite fake do pipoqueiro
// e Zima blue para teste"): "Convite de teste" manda um convite de mentira para
// os sussurros da própria Conta Diretor. Aceitar lá liga o robô ou o Zima Blue
// como se o amigo tivesse entrado. Não mexe em convites reais, pipocas nem
// fichas. 12/12/2026, noite: cada convite dá o seu personagem, sem ordem, e
// "Ganhos pelo convite" escolhe nada, o robô, o Zima Blue ou os dois.
const ORDER = Object.keys(SPECIES);
const TestPanel: React.FC<Pick<TabProps, 'c' | 'state' | 'apply'> & { tank?: boolean; isPt?: boolean }> = ({ c, state, apply, tank, isPt = true }) => {
  const x = c.machine.test;
  const [busy, setBusy] = useState<string | null>(null);
  const [species, setSpecies] = useState(0);
  if (!state.tester) return null;
  // 1 = o robô, 2 = o Zima Blue, 3 = os dois (popcorn_players.test_friends)
  const friends = (state.robot ? 1 : 0) | (state.zima ? 2 : 0);
  const run = async (what: Parameters<typeof testPanel>[0], n?: number) => {
    setBusy(`${what}${n ?? ''}`);
    try {
      apply(await testPanel(what, n), { studio: true });
      if (what === 'invite') toast.success(x.inviteSent);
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
      {/* 12/12/2026: o que os convites deram, sem ordem de amigos */}
      <div className="pop-test-row" role="group" aria-label={x.friend}>
        <span>{x.friend}</span>
        {([
          [0, x.friendNone],
          [1, x.friendRobot],
          [2, x.friendZima],
          [3, x.friendBoth],
        ] as const).map(([n, label]) => (
          <Btn key={n} tone={friends === n ? 'moss' : 'cream'} small aria-pressed={friends === n} busy={busy === `friends${n}`} onClick={() => run('friends', n)}>
            {label}
          </Btn>
        ))}
      </div>
      {/* 12/12/2026: o convite de teste vai para os sussurros da própria Conta Diretor */}
      <div className="pop-test-row" role="group" aria-label={x.invite}>
        <span>{x.invite}</span>
        <Btn tone="butter" small busy={busy === 'invite1'} onClick={() => run('invite', 1)}>
          {x.inviteRobot}
        </Btn>
        <Btn tone="water" small busy={busy === 'invite2'} onClick={() => run('invite', 2)}>
          {x.inviteZima}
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
      </div>
      {tank ? (
        <>
          <div className="pop-test-row">
            {/* a ordem da espécie no guia (popcorn_species.sort); 0 = sorteado */}
            <select className="pop-test-select" aria-label={x.species} value={species} onChange={(e) => setSpecies(Number(e.target.value))}>
              <option value={0}>{x.anySpecies}</option>
              {ORDER.map((id, i) => (
                <option key={id} value={i + 1}>
                  {isPt ? SPECIES[id].pt : SPECIES[id].en}
                </option>
              ))}
            </select>
            <Btn tone="water" small busy={!!busy?.startsWith('fish')} onClick={() => run('fish', species || undefined)}>
              {x.fish}
            </Btn>
          </div>
          <p className="pop-fine">
            <b>{x.grow}</b>
          </p>
          <div className="pop-test-row" role="group" aria-label={x.grow}>
            <Btn tone="moss" small busy={busy === 'grow1'} onClick={() => run('grow', 1)}>
              {x.grow1}
            </Btn>
            <Btn tone="moss" small busy={busy === 'grow3'} onClick={() => run('grow', 3)}>
              {x.grow3}
            </Btn>
          </div>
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
