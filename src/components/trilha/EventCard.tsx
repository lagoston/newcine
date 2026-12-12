import React, { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { CharId, Loot, RollResult, TrailEvent, TrailState } from '../../lib/trilha';
import type { ChipKind } from '../../lib/popcorn';
import { Bait, Chip, Cobra } from '../popcorn/art';
import { CHARS, ENEMIES, GIFTS, ITEMS, TRAPS } from './catalog';
import { fill, plural, type TrailCopy } from './copy';
import { CharArt, ChestArt, Die, EnemyArt, ItemArt, TileIcon, TrapArt, Worm } from './art';
import LeaderArt from './LeaderArt';
import { bonusLabel, nameOf, Remind, Stars, TBtn } from './ui';

// O cartão do evento: o que a casa onde o grupo parou fez (12/12/2026).
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// O banco já decidiu tudo (RollResult.event); aqui só se conta, sem som:
//   • a Cobra narra num balão (uma frase por tipo de evento; a variação sai do
//     número do dado, para a mesma jogada dizer sempre a mesma frase);
//   • a batalha mostra a conta inteira: a força do grupo + o dado + os bônus
//     contra a força do inimigo. O dado gira, para, e só então sai o selo
//     (VITÓRIA ou RECUO). Empate é vitória.
// "Continuar" entrega o estado novo do banco a quem montou o cartão.

interface Props {
  c: TrailCopy;
  isPt: boolean;
  // o estado de antes da jogada (o novo só entra depois do cartão)
  state: TrailState;
  userId: string;
  result: RollResult;
  busy: boolean;
  onDone: () => void;
  // o personagem recém-encontrado entra no grupo (quando há lugar)
  onJoin: (id: CharId) => void;
}

const ChipLine: React.FC<{ kind: ChipKind; c: TrailCopy }> = ({ kind, c }) => (
  <p className="tr-gain">
    <Chip kind={kind} scale={3} /> <b>+1 {c.chip[kind]}</b>
  </p>
);

const LootView: React.FC<{ loot: Loot; c: TrailCopy; isPt: boolean }> = ({ loot, c, isPt }) => {
  if (loot.k === 'worm')
    return (
      <p className="tr-gain">
        <Worm scale={3} /> <b>{c.event.worm}</b> <Bait />
      </p>
    );
  if (loot.k === 'chip') return <ChipLine kind={loot.kind} c={c} />;
  const item = ITEMS[loot.id];
  return (
    <div className="tr-gain tr-gain--item">
      <ItemArt id={loot.id} scale={3} />
      <div>
        <b>{isPt ? item.pt : item.en}</b>
        <span className={`tr-rarity tr-rarity--${item.rarity}`}>{c.rarity[item.rarity]}</span>
        <p className="tr-fine">{isPt ? item.doPt : item.doEn}</p>
        <p className="tr-fine">{loot.dup ? c.event.dup : c.event.newItem}</p>
      </div>
    </div>
  );
};

type Battle = Extract<TrailEvent, { k: 'battle' }>;

const BattleView: React.FC<Pick<Props, 'c' | 'isPt' | 'state' | 'userId'> & { event: Battle; onSettled: () => void }> = ({ c, isPt, state, userId, event, onSettled }) => {
  const reduced = !!useReducedMotion();
  // o dado da batalha gira ~0,9 s e para; só então a conta fecha
  const [stopped, setStopped] = useState(reduced);
  useEffect(() => {
    if (stopped) {
      onSettled();
      return undefined;
    }
    const timer = window.setTimeout(() => setStopped(true), 900);
    return () => window.clearTimeout(timer);
  }, [stopped, onSettled]);

  // 12/12/2026: o banco manda `party_power` já com tudo somado, e `bonus` é a
  // conta aberta dessa força (companheiros, estrelas, itens, classe, dons). O
  // que sobra tirando os bônus é o líder. Somar os bônus de novo dobraria a conta.
  const extra = event.bonus.reduce((sum, b) => sum + b.n, 0);
  const leaderPower = event.party_power - extra;
  const total = event.party_power + event.die;
  const foe = ENEMIES[event.enemy];
  return (
    <div className={`tr-battle ${stopped ? (event.won ? 'is-won' : 'is-lost') : ''}`}>
      <div className="tr-battle-sides">
        <div className="tr-battle-side">
          <span className="tr-battle-art">
            {state.party.slice(0, 2).map((id) => (
              <CharArt key={id} id={id} scale={1} still />
            ))}
            <LeaderArt leader={state.leader} userId={userId} scale={2} />
          </span>
          <b className="tr-battle-num" aria-label={`${c.event.party}: ${stopped ? total : event.party_power}`}>
            {stopped ? total : `${event.party_power}+?`}
          </b>
          <span className="tr-fine">{c.event.party}</span>
        </div>
        <span className="tr-battle-vs">
          <Die face={stopped ? event.die : 0} scale={3} />
          <span className="tr-fine">{c.event.vs}</span>
        </span>
        <div className="tr-battle-side tr-battle-side--foe">
          <span className="tr-battle-art">
            <EnemyArt id={event.enemy} scale={2} />
          </span>
          <b className="tr-battle-num" aria-label={`${isPt ? foe.pt : foe.en}: ${event.enemy_power}`}>
            {event.enemy_power}
          </b>
          <span className="tr-fine">{isPt ? foe.pt : foe.en}</span>
        </div>
      </div>
      {/* a conta inteira, por extenso */}
      <p className="tr-sum" aria-live="polite">
        <span>
          {c.party.leader} {leaderPower}
        </span>
        <span>
          + {c.event.die} {stopped ? event.die : '?'}
        </span>
        {event.bonus.map((b, i) => (
          <span key={i} className="tr-sum-bonus">
            {bonusLabel(b, c, isPt)}
          </span>
        ))}
        {stopped ? (
          <b>
            = {total} {total === event.enemy_power && event.won ? `· ${c.event.tie}` : ''}
          </b>
        ) : null}
      </p>
      {stopped ? (
        <>
          <p className={`tr-verdict ${event.won ? 'is-won' : 'is-lost'}`} role="status">
            {event.won ? c.event.win : c.event.lose}
          </p>
          {event.won ? (
            <>
              {event.boss ? <p className="tr-line">{c.event.bossWin}</p> : null}
              {event.loot ? <LootView loot={event.loot} c={c} isPt={isPt} /> : null}
              {event.prize ? <ChipLine kind={event.prize} c={c} /> : null}
              {event.amulet ? (
                <p className="tr-gain">
                  <ItemArt id="amulet" scale={3} /> <b>{c.event.amulet}</b>
                </p>
              ) : null}
              {event.new_exp ? <p className="tr-line tr-line--glow">{fill(c.event.newExp, { n: event.new_exp })}</p> : null}
            </>
          ) : (
            <>
              <p className="tr-line">{event.back > 0 ? plural(c.event.back, event.back) : c.event.stay}</p>
              {event.boss ? <p className="tr-fine">{c.event.bossLose}</p> : null}
            </>
          )}
        </>
      ) : null}
    </div>
  );
};

// qual fala da Cobra cabe neste evento
const cobraKey = (event: TrailEvent): keyof TrailCopy['cobra'] => {
  if (event.k === 'battle') return event.won ? 'win' : 'lose';
  if (event.k === 'trap') return event.dodged ? 'dodge' : 'trap';
  return event.k;
};

const EventCard: React.FC<Props> = ({ c, isPt, state, userId, result, busy, onDone, onJoin }) => {
  const event = result.event;
  // a batalha só libera o "Continuar" (e a fala da Cobra) quando o dado para
  const [settled, setSettled] = useState(event.k !== 'battle');
  const settle = useCallback(() => setSettled(true), []);
  const lines = c.cobra[cobraKey(event)];
  const line = lines[Math.abs(result.die) % lines.length];
  const x = c.event;

  let body: React.ReactNode = null;
  let join: CharId | null = null;
  if (event.k === 'fork') {
    body = (
      <div className="tr-ev-head">
        <TileIcon kind="fork" scale={4} />
        <div>
          <h3 className="tr-h">{x.fork}</h3>
          <p className="tr-line">{x.forkText}</p>
        </div>
      </div>
    );
  } else if (event.k === 'camp') {
    body = (
      <div className="tr-ev-head">
        <TileIcon kind="camp" scale={4} />
        <div>
          <h3 className="tr-h">{x.camp}</h3>
          <p className="tr-line">{x.campText}</p>
          {event.die ? (
            <p className="tr-gain">
              <Die face={1} scale={2} /> <b>{x.campDie}</b>
            </p>
          ) : null}
        </div>
      </div>
    );
  } else if (event.k === 'chest') {
    body = (
      <>
        <div className="tr-ev-head">
          <ChestArt open scale={3} className="tr-chest-open" />
          <h3 className="tr-h">{x.chest}</h3>
        </div>
        <LootView loot={event.loot} c={c} isPt={isPt} />
      </>
    );
  } else if (event.k === 'meet') {
    const who = CHARS[event.id];
    // há lugar no grupo e ele ainda não está nele
    if (state.party.length < 2 && !state.party.includes(event.id)) join = event.id;
    body = (
      <>
        <div className="tr-ev-head">
          <CharArt id={event.id} scale={3} className="tr-meet-art" />
          <div>
            <h3 className="tr-h">{isPt ? who.pt : who.en}</h3>
            <p className="tr-meta">
              <span className={`tr-rarity tr-rarity--${event.rarity}`}>{c.rarity[event.rarity]}</span>
              <Stars n={event.stars} />
            </p>
            <p className="tr-fine">{isPt ? who.doPt : who.doEn}</p>
            <Remind film={who.film} isPt={isPt} c={c} />
          </div>
        </div>
        <p className="tr-line tr-line--glow">{event.first ? x.meetFirst : event.prize ? x.meetMax : x.meetStar}</p>
        {event.prize ? <ChipLine kind={event.prize} c={c} /> : null}
      </>
    );
  } else if (event.k === 'battle') {
    body = <BattleView c={c} isPt={isPt} state={state} userId={userId} event={event} onSettled={settle} />;
  } else if (event.k === 'trap') {
    const trap = TRAPS[event.id];
    const saver = event.dodged;
    const saved = saver
      ? saver.why === 'item'
        ? fill(x.dodgeItem, { name: saver.id in ITEMS ? nameOf.item(saver.id as keyof typeof ITEMS, isPt) : saver.id })
        : saver.why === 'char'
          ? fill(x.dodgeChar, { name: saver.id in CHARS ? nameOf.char(saver.id as CharId, isPt) : saver.id })
          : fill(x.dodgeGift, { name: saver.id in GIFTS ? (isPt ? GIFTS[saver.id as keyof typeof GIFTS].pt : GIFTS[saver.id as keyof typeof GIFTS].en) : saver.id })
      : null;
    const fell = event.effect === 'back' ? (event.back > 0 ? plural(x.back, event.back) : x.stay) : event.effect === 'lose_die' ? (event.lost ? x.loseDie : x.loseNone) : x.cap3;
    body = (
      <>
        <div className="tr-ev-head">
          <TrapArt id={event.id} scale={3} />
          <div>
            <h3 className="tr-h">{isPt ? trap.pt : trap.en}</h3>
            <p className="tr-fine">{isPt ? trap.doPt : trap.doEn}</p>
            <Remind film={trap.film} isPt={isPt} c={c} />
          </div>
        </div>
        <p className={`tr-line ${saved ? 'tr-line--glow' : 'tr-line--hurt'}`}>{saved ?? fell}</p>
      </>
    );
  }

  return (
    <div className={`tr-event tr-event--${event.k}`}>
      {/* a Cobra já está lá desde o começo (para o cartão não pular); na batalha ela espera o dado parar para falar */}
      <div className="tr-cobra">
        <Cobra />
        <p className="tr-balloon" aria-live="polite">
          {settled ? line : '…'}
        </p>
      </div>
      {body}
      {settled ? (
        <div className="tr-actions">
          {join ? (
            <TBtn tone="violet" busy={busy} onClick={() => onJoin(join as CharId)}>
              {x.join}
            </TBtn>
          ) : null}
          <TBtn tone="aqua" busy={busy} onClick={onDone} autoFocus>
            {c.go}
          </TBtn>
        </div>
      ) : null}
    </div>
  );
};

export default EventCard;
