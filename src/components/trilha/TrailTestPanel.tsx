import React, { useState } from 'react';
import { testTrail, type CharId, type ItemId } from '../../lib/trilha';
import { CHAR_ORDER, ITEM_ORDER } from './catalog';
import { nameOf, onTrailFail, TBtn, type TrailTabProps } from './ui';

// O painel de teste da Trilha, só para a Conta Diretor (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria". O
// jogo nasce fechado para todos menos a Conta Diretor, e um dado a cada 8
// horas não deixa ver o mapa inteiro, o chefe e os oito personagens antes de
// abrir. Como na Pipoqueira (popcorn/TestPanel.tsx), o banco só atende a
// Conta Diretor (trilha_test) e, para qualquer outra pessoa, o painel nem
// aparece (state.tester vem do banco). Fica recolhido no fim da aba Mapa.

const WEATHER = ['rain', 'fog', 'night', 'clear', 'real'] as const;

const TrailTestPanel: React.FC<TrailTabProps & { locked: boolean }> = ({ c, isPt, state, apply, locked }) => {
  const x = c.test;
  const [busy, setBusy] = useState<string | null>(null);
  const [pos, setPos] = useState(String(state.pos));
  const [char, setChar] = useState<CharId>(CHAR_ORDER[0]);
  const [item, setItem] = useState<ItemId>(ITEM_ORDER[0]);
  if (!state.tester) return null;
  const run = async (what: Parameters<typeof testTrail>[0], n?: number, id?: string) => {
    setBusy(`${what}${id ?? n ?? ''}`);
    try {
      apply(await testTrail(what, n, id), { chips: true });
    } catch (error) {
      onTrailFail(error, c, apply);
    } finally {
      setBusy(null);
    }
  };
  const off = locked || busy !== null;
  return (
    <details className="tr-test">
      <summary>{x.title}</summary>
      <p className="tr-fine">{x.hint}</p>
      <div className="tr-test-row">
        <TBtn small tone="moss" disabled={off} busy={busy === 'dice3'} onClick={() => run('dice', 3)}>
          {x.dice}
        </TBtn>
        <TBtn small tone="ember" disabled={off} busy={busy === 'reset'} onClick={() => run('reset')}>
          {x.reset}
        </TBtn>
      </div>
      <div className="tr-test-row">
        <label htmlFor="tr-test-pos">{x.pos}</label>
        <input id="tr-test-pos" className="tr-field" type="number" inputMode="numeric" min={0} max={30} value={pos} onChange={(e) => setPos(e.target.value)} />
        <TBtn small disabled={off} onClick={() => run('pos', Math.max(0, Math.min(30, Number(pos) || 0)))}>
          {x.goPos}
        </TBtn>
      </div>
      <div className="tr-test-row">
        <select className="tr-field" aria-label={x.char} value={char} onChange={(e) => setChar(e.target.value as CharId)}>
          {CHAR_ORDER.map((id) => (
            <option key={id} value={id}>
              {nameOf.char(id, isPt)}
            </option>
          ))}
        </select>
        <TBtn small disabled={off} onClick={() => run('char', undefined, char)}>
          {x.get}
        </TBtn>
      </div>
      <div className="tr-test-row">
        <select className="tr-field" aria-label={x.item} value={item} onChange={(e) => setItem(e.target.value as ItemId)}>
          {ITEM_ORDER.map((id) => (
            <option key={id} value={id}>
              {nameOf.item(id, isPt)}
            </option>
          ))}
        </select>
        <TBtn small disabled={off} onClick={() => run('item', undefined, item)}>
          {x.get}
        </TBtn>
      </div>
      <div className="tr-test-row" role="group" aria-label={x.weather}>
        <span>{x.weather}</span>
        {WEATHER.map((id) => (
          <TBtn key={id} small disabled={off} busy={busy === `weather${id}`} onClick={() => run('weather', undefined, id)}>
            {id === 'real' ? x.real : c.map.weather[id]}
          </TBtn>
        ))}
      </div>
    </details>
  );
};

export default TrailTestPanel;
