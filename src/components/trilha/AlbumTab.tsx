import React from 'react';
import type { CharId, EnemyId, ItemId, TrapId } from '../../lib/trilha';
import { CHARS, CHAR_ORDER, ENEMIES, ITEMS, ITEM_ORDER, KLASSES, TRAPS } from './catalog';
import { fill } from './copy';
import { CharArt, EnemyArt, ItemArt, Mark, TrapArt } from './art';
import { nameOf, powerText, Remind, Stars, type TrailTabProps } from './ui';

// A aba Álbum (12/12/2026): quem a pessoa já encontrou e o que há no brejo.
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// Os 8 personagens são cartas: os encontrados com o desenho, as estrelas e o
// que fazem; os que faltam em sombra, com um "?" e uma pista só (o filme que
// lembram). As figuras são originais: o filme aparece apenas como link.
// Inimigos e armadilhas ficam todos à vista (com a força desta expedição e
// quem escapa de cada armadilha), porque o jogo é de preparo, não de susto.
//
// 11/12/2026, 22h55 (Bruno: "a economia do jogo, bem como itens, devem estar
// atrelados diretamente a banca da cobra"): o "Como funciona" termina dizendo
// que dados e itens comuns também saem da Banca da Cobra.

const ENEMY_ORDER: EnemyId[] = ['rats', 'thief', 'twins', 'shadows', 'flood', 'boss'];
const TRAP_ORDER: TrapId[] = ['mud', 'stench', 'sorrow', 'lights', 'fire'];
// quem livra o grupo de cada armadilha (além da Corda de prata e do Amuleto, que valem para todas)
const ESCAPES: Record<TrapId, ({ item: ItemId } | { char: CharId })[]> = {
  mud: [{ item: 'boots' }, { char: 'ogre' }],
  stench: [{ char: 'goblin' }],
  sorrow: [],
  lights: [{ item: 'lantern' }],
  fire: [],
};
const MAX_MARKS = 4;

const AlbumTab: React.FC<TrailTabProps> = ({ c, isPt, state }) => {
  const x = c.album;
  const have = new Map(state.roster.map((r) => [r.id, r.stars]));
  const owned = new Set(state.bag.filter((item) => item.n > 0).map((item) => item.id));
  return (
    <div className="tr-albumtab">
      <section>
        <h3 className="tr-h tr-h--section">
          {x.chars} <span className="tr-tag">{fill(x.have, { n: have.size, total: CHAR_ORDER.length })}</span>
        </h3>
        <ul className="tr-cards">
          {CHAR_ORDER.map((id) => {
            const who = CHARS[id];
            const stars = have.get(id);
            if (stars === undefined)
              return (
                <li key={id} className="tr-glass tr-card is-unknown">
                  <span className="tr-card-art">
                    <CharArt id={id} scale={2} still className="tr-shadow" />
                    <b className="tr-card-q" aria-hidden>
                      ?
                    </b>
                  </span>
                  <p className="tr-fine">{x.unknown}</p>
                  <span className={`tr-rarity tr-rarity--${who.rarity}`}>{c.rarity[who.rarity]}</span>
                  <Remind film={who.film} isPt={isPt} c={c} />
                </li>
              );
            return (
              <li key={id} className={`tr-glass tr-card tr-card--${who.rarity}`}>
                <span className="tr-card-art">
                  <CharArt id={id} scale={2} />
                </span>
                <b className="tr-card-name">{isPt ? who.pt : who.en}</b>
                <p className="tr-meta">
                  <span className={`tr-rarity tr-rarity--${who.rarity}`}>{c.rarity[who.rarity]}</span>
                  <Stars n={stars} />
                </p>
                <p className="tr-fine">
                  {who.klass === 'all' ? null : <>{isPt ? KLASSES[who.klass].pt : KLASSES[who.klass].en} · </>}
                  {powerText(c, who.power + stars)}
                </p>
                <p className="tr-fine">{isPt ? who.doPt : who.doEn}</p>
                <Remind film={who.film} isPt={isPt} c={c} />
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="tr-h tr-h--section">{x.enemies}</h3>
        <ul className="tr-list">
          {ENEMY_ORDER.map((id) => (
            <li key={id} className="tr-glass tr-list-row">
              <span className="tr-list-art">
                <EnemyArt id={id} scale={2} />
              </span>
              <span className="tr-list-body">
                <b>
                  {nameOf.enemy(id, isPt)} <span className="tr-tag tr-tag--foe">{powerText(c, state.enemies[id])}</span>
                </b>
                <span className="tr-fine">{isPt ? ENEMIES[id].doPt : ENEMIES[id].doEn}</span>
                <Remind film={ENEMIES[id].film} isPt={isPt} c={c} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="tr-h tr-h--section">{x.traps}</h3>
        <ul className="tr-list">
          {TRAP_ORDER.map((id) => {
            const who = ESCAPES[id].map((e) => ('item' in e ? nameOf.item(e.item, isPt) : nameOf.char(e.char, isPt))).join(', ');
            return (
              <li key={id} className="tr-glass tr-list-row">
                <TrapArt id={id} scale={3} />
                <span className="tr-list-body">
                  <b>{nameOf.trap(id, isPt)}</b>
                  <span className="tr-fine">{isPt ? TRAPS[id].doPt : TRAPS[id].doEn}</span>
                  {who ? <span className="tr-fine tr-fine--glow">{fill(x.escape, { who })}</span> : null}
                  <Remind film={TRAPS[id].film} isPt={isPt} c={c} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="tr-h tr-h--section">{x.items}</h3>
        <ul className="tr-list tr-list--two">
          {ITEM_ORDER.map((id) => (
            <li key={id} className={`tr-glass tr-list-row ${owned.has(id) ? '' : 'is-missing'}`}>
              <ItemArt id={id} scale={2} />
              <span className="tr-list-body">
                <b>{nameOf.item(id, isPt)}</b>
                <span className="tr-fine">{isPt ? ITEMS[id].doPt : ITEMS[id].doEn}</span>
                <span className={`tr-tag ${owned.has(id) ? 'tr-tag--have' : ''}`}>{owned.has(id) ? x.owned : x.missing}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="tr-glass tr-marks">
        <h3 className="tr-h">{x.marks}</h3>
        <p className="tr-marks-row" role="img" aria-label={`${x.marks}: ${state.marks}`}>
          {Array.from({ length: MAX_MARKS }, (_, i) => (
            <span key={i} className={i < state.marks ? '' : 'tr-mark-off'}>
              <Mark scale={3} />
            </span>
          ))}
          {state.marks > MAX_MARKS ? <b>+{state.marks - MAX_MARKS}</b> : null}
        </p>
        <p className="tr-fine">{x.marksHint}</p>
      </section>

      <section className="tr-glass tr-how">
        <h3 className="tr-h">{x.how}</h3>
        <ol>
          {x.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
      </section>
    </div>
  );
};

export default AlbumTab;
