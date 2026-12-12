import React, { useState } from 'react';
import { sellSpare, setParty, type CharId, type Gear, type ItemId, type Member } from '../../lib/trilha';
import { Chip } from '../popcorn/art';
import { CHARS, GIFTS, ITEMS, ITEM_ORDER, KLASSES } from './catalog';
import { fill, plural } from './copy';
import { CharArt, ItemArt } from './art';
import LeaderArt from './LeaderArt';
import { nameOf, onTrailFail, powerText, Remind, say, Stars, TBtn, type TrailTabProps } from './ui';

// A aba Grupo (12/12/2026): o líder, os dois companheiros, os itens e a força.
//
// Pedido do Bruno (11/12/2026, 22h49): "Implante esse modal com maestria [...]
// Estilo habbo de sempre com uma pegada Dark Fantasy Frutiger Aero".
//
// O líder é a mariposa da pessoa (LeaderArt): a 1ª letra da Persona dá a
// classe, a 2ª dá o dom. Quem ainda é lagarta não tem nenhum dos dois. Cada
// membro leva 1 item (o Carregador Leal leva 2). Cada troca vai inteira ao
// banco (setParty) e a tela mostra o que ele devolve: a força é a dele.
//
// A conta da força aparece por extenso ("Líder 3 + Jacaré 2 + Florete 1 +
// Guerreiro 2 = 8"). O que o aplicativo não sabe explicar (um dom, por
// exemplo) entra como "outros bônus", para a soma sempre fechar com o número
// do banco.
//
// 11/12/2026, 22h55 (Bruno: "a economia do jogo, bem como itens, devem estar
// atrelados diretamente a banca da cobra assim como itens de pesca"): a
// mochila tem a porta da Banca da Cobra (Lanterna, Botas e Remo por pipocas) e
// é lá, junto dela, que ficam os repetidos para vender: é a mesma Cobra.

// quanto cada item soma na batalha (os outros fazem outra coisa)
const ITEM_POWER: Partial<Record<ItemId, number>> = { sword: 1, powder: 2, staff: 3 };
const slotsOf = (member: Member): number => (member === 'porter' ? 2 : 1);

const PartyTab: React.FC<TrailTabProps> = ({ c, isPt, state, userId, apply, goShop }) => {
  const x = c.party;
  const [busy, setBusy] = useState(false);
  // o que está aberto: a lista de companheiros de um lugar, ou a de itens de um membro
  const [open, setOpen] = useState<{ slot: number } | { member: Member; at: number } | null>(null);

  const leader = state.leader;
  const members: Member[] = ['leader', ...state.party];
  const equipped = members.flatMap((m) => (state.gear[m] ?? []).slice(0, slotsOf(m)));
  const usedOf = (id: ItemId) => equipped.filter((item) => item === id).length;
  const free = state.bag.filter((item) => item.n - usedOf(item.id) > 0);

  const send = async (party: CharId[], gear: Gear) => {
    setBusy(true);
    try {
      // só vai o item de quem está no grupo, e só o que cabe em cada um
      const clean: Gear = {};
      (['leader', ...party] as Member[]).forEach((m) => {
        const items = (gear[m] ?? []).slice(0, slotsOf(m));
        if (items.length) clean[m] = items;
      });
      apply((await setParty(party, clean)).state);
      setOpen(null);
    } catch (error) {
      onTrailFail(error, c, apply);
    } finally {
      setBusy(false);
    }
  };
  const putChar = (slot: number, id: CharId) => {
    const next = state.party.filter((m) => m !== id);
    next[Math.min(slot, next.length)] = id;
    void send(next.slice(0, 2), state.gear);
  };
  const takeChar = (id: CharId) =>
    void send(
      state.party.filter((m) => m !== id),
      state.gear,
    );
  const setItem = (member: Member, at: number, id: ItemId | null) => {
    const items = (state.gear[member] ?? []).slice(0, slotsOf(member));
    if (id) items[Math.min(at, items.length)] = id;
    else items.splice(at, 1);
    void send(state.party, { ...state.gear, [member]: items });
  };
  const sell = async () => {
    setBusy(true);
    try {
      const got = await sellSpare();
      apply(got.state, { chips: true });
      say(plural(x.sold, got.chips));
    } catch (error) {
      onTrailFail(error, c, apply);
    } finally {
      setBusy(false);
    }
  };

  // a conta da força, por extenso
  const parts: [string, number][] = [[x.leader, leader.power]];
  state.party.forEach((id) => parts.push([nameOf.char(id, isPt), CHARS[id].power + (state.roster.find((r) => r.id === id)?.stars ?? 0)]));
  equipped.forEach((id) => {
    const n = ITEM_POWER[id];
    if (n) parts.push([nameOf.item(id, isPt), n]);
  });
  if (leader.klass === 'warrior') parts.push([isPt ? KLASSES.warrior.pt : KLASSES.warrior.en, 2]);
  const known = parts.reduce((sum, [, n]) => sum + n, 0);
  if (state.power !== known) parts.push([x.others, state.power - known]);

  const memberName = (m: Member) => (m === 'leader' ? x.leader : nameOf.char(m, isPt));
  const itemSlots = (member: Member) => {
    const items = (state.gear[member] ?? []).slice(0, slotsOf(member));
    return (
      <div className="tr-items">
        {Array.from({ length: slotsOf(member) }, (_, at) => {
          const id = items[at] ?? null;
          const on = !!open && 'member' in open && open.member === member && open.at === at;
          return (
            <button
              key={at}
              type="button"
              className={`tr-itemslot ${id ? 'is-full' : ''} ${on ? 'is-on' : ''}`}
              aria-expanded={on}
              aria-label={`${fill(x.chooseItem, { name: memberName(member) })}: ${id ? nameOf.item(id, isPt) : x.noItem}`}
              onClick={() => setOpen(on ? null : { member, at })}
            >
              {id ? <ItemArt id={id} scale={2} /> : <span className="tr-itemslot-plus" aria-hidden />}
              <span>{id ? nameOf.item(id, isPt) : x.noItem}</span>
            </button>
          );
        })}
      </div>
    );
  };
  // a lista que abre embaixo de quem foi tocado
  const itemPicker = (member: Member) => {
    if (!open || !('member' in open) || open.member !== member) return null;
    const current = (state.gear[member] ?? [])[open.at] ?? null;
    return (
      <div className="tr-picker" role="group" aria-label={fill(x.chooseItem, { name: memberName(member) })}>
        {current ? (
          <TBtn small tone="ember" busy={busy} onClick={() => setItem(member, open.at, null)}>
            {x.take} {nameOf.item(current, isPt)}
          </TBtn>
        ) : null}
        {free.length ? (
          free.map((item) => (
            <button key={item.id} type="button" className="tr-pick" disabled={busy} onClick={() => setItem(member, open.at, item.id)}>
              <ItemArt id={item.id} scale={2} />
              <span>
                <b>{nameOf.item(item.id, isPt)}</b>
                <span className="tr-fine">{isPt ? ITEMS[item.id].doPt : ITEMS[item.id].doEn}</span>
              </span>
            </button>
          ))
        ) : (
          <p className="tr-fine">{x.noItems}</p>
        )}
      </div>
    );
  };

  const bench = state.roster.filter((r) => !state.party.includes(r.id));
  const slotOpen = open && 'slot' in open ? open.slot : null;

  return (
    <div className="tr-partytab">
      {/* a força do grupo: o número que vai para a batalha */}
      <section className="tr-glass tr-total" aria-label={x.total}>
        <div className="tr-total-head">
          <span>{x.total}</span>
          <b className="tr-total-num">{state.power}</b>
        </div>
        <p className="tr-sum">
          {parts.map(([name, n], i) => (
            <span key={i}>
              {i > 0 ? (n < 0 ? '− ' : '+ ') : ''}
              {name} {Math.abs(n)}
            </span>
          ))}
          <b>= {state.power}</b>
        </p>
      </section>

      <section className="tr-glass tr-member tr-member--leader">
        <LeaderArt leader={leader} userId={userId} scale={4} className="tr-member-art" />
        <div className="tr-member-body">
          <h3 className="tr-h">
            {leader.kind === 'larva' ? x.larva : x.you} <span className="tr-tag">{powerText(c, leader.power)}</span>
          </h3>
          {leader.kind === 'larva' || !leader.klass ? (
            <p className="tr-fine">{x.larvaText}</p>
          ) : (
            <>
              <p className="tr-fact">
                <b>
                  {x.klass}: {isPt ? KLASSES[leader.klass].pt : KLASSES[leader.klass].en}
                </b>
                <span>{isPt ? KLASSES[leader.klass].doPt : KLASSES[leader.klass].doEn}</span>
              </p>
              {leader.gift ? (
                <p className="tr-fact">
                  <b>
                    {x.gift}: {isPt ? GIFTS[leader.gift].pt : GIFTS[leader.gift].en}
                  </b>
                  <span>{isPt ? GIFTS[leader.gift].doPt : GIFTS[leader.gift].doEn}</span>
                </p>
              ) : null}
            </>
          )}
          {itemSlots('leader')}
        </div>
        {itemPicker('leader')}
      </section>

      {[0, 1].map((slot) => {
        const id = state.party[slot] ?? null;
        if (!id) {
          const on = slotOpen === slot;
          return (
            <section key={slot} className="tr-glass tr-member tr-member--empty">
              <button type="button" className="tr-slot" aria-expanded={on} onClick={() => setOpen(on ? null : { slot })}>
                <span className="tr-slot-plus" aria-hidden />
                <b>{x.slot}</b>
                <span className="tr-fine">{x.slotHint}</span>
              </button>
              {on ? (
                <div className="tr-picker" role="group" aria-label={x.choose}>
                  {bench.length ? (
                    bench.map((r) => (
                      <button key={r.id} type="button" className="tr-pick" disabled={busy} onClick={() => putChar(slot, r.id)}>
                        <CharArt id={r.id} scale={1} still />
                        <span>
                          <b>
                            {nameOf.char(r.id, isPt)} · {powerText(c, CHARS[r.id].power + r.stars)}
                          </b>
                          <span className="tr-fine">{isPt ? CHARS[r.id].doPt : CHARS[r.id].doEn}</span>
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="tr-fine">{x.none}</p>
                  )}
                </div>
              ) : null}
            </section>
          );
        }
        const who = CHARS[id];
        const stars = state.roster.find((r) => r.id === id)?.stars ?? 0;
        return (
          <section key={slot} className="tr-glass tr-member">
            <CharArt id={id} scale={2} className="tr-member-art" />
            <div className="tr-member-body">
              <h3 className="tr-h">
                {isPt ? who.pt : who.en} <span className="tr-tag">{powerText(c, who.power + stars)}</span>
              </h3>
              <p className="tr-meta">
                <span className={`tr-rarity tr-rarity--${who.rarity}`}>{c.rarity[who.rarity]}</span>
                <Stars n={stars} />
              </p>
              <p className="tr-fine">{isPt ? who.doPt : who.doEn}</p>
              <Remind film={who.film} isPt={isPt} c={c} />
              {itemSlots(id)}
              <TBtn small tone="ember" busy={busy} onClick={() => takeChar(id)}>
                {x.take}
              </TBtn>
            </div>
            {itemPicker(id)}
          </section>
        );
      })}

      <section className="tr-glass tr-bag">
        <h3 className="tr-h">{x.bag}</h3>
        {state.bag.length ? (
          <ul className="tr-bag-list">
            {ITEM_ORDER.filter((id) => state.bag.some((item) => item.id === id)).map((id) => {
              const n = state.bag.find((item) => item.id === id)?.n ?? 0;
              const used = usedOf(id);
              return (
                <li key={id}>
                  <ItemArt id={id} scale={2} />
                  <span className="tr-bag-name">
                    <b>{nameOf.item(id, isPt)}</b>
                    <span className="tr-fine">{isPt ? ITEMS[id].doPt : ITEMS[id].doEn}</span>
                  </span>
                  <span className="tr-bag-n">
                    ×{n}
                    {used ? <span className="tr-fine">{`${used} ${x.inUse}`}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="tr-fine">{x.bagEmpty}</p>
        )}
        {/* a Cobra: compra os repetidos e vende os itens comuns */}
        <div className="tr-cobra-deals">
          {state.spare > 0 ? (
            <p className="tr-fine">
              <b>{plural(x.spare, state.spare)}</b> · {x.sellHint}
            </p>
          ) : null}
          <div className="tr-actions tr-actions--start">
            {state.spare >= 3 ? (
              <TBtn tone="aqua" small busy={busy} onClick={sell}>
                {x.sell} <Chip kind="common" />
              </TBtn>
            ) : null}
            <TBtn small onClick={goShop}>
              {x.shop}
            </TBtn>
          </div>
          <p className="tr-fine">{x.shopHint}</p>
        </div>
      </section>
    </div>
  );
};

export default PartyTab;
