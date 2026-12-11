import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buyItem, equipKit, type ShopItem } from '../../lib/popcorn';
import { fill } from './copy';
import { Bag, Cobra, ShopSprite } from './art';
import { DECOR } from './species';
import { Btn, FilmLink, onFail, say, type TabProps } from './ui';

// A banca da Cobra (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "O prêmio de 30 pipocas libera os kits
// especiais da cobra [...] ela vende o aquário para o usuário, item de estúdio,
// por mais 60 pipocas libera o kit de banner e moldura do aquário. O mesmo deve
// ocorrer com o kit do pântano [...] vamos deixá-lo indisponível no momento,
// mas deve custar as 30 pipocas e seu banner depois 60 pipocas também. Out of
// order." e "Com pipocas deve ser possível comprar itens para enfeitar o
// aquário".
//
// Comprar pede dois toques (o segundo confirma): trinta pipocas são um mês.
//
// 11/12/2026 (Bruno, 10/12, 22h35): a aba passou a se chamar "Banca da Cobra" e
// ganhou o Guia de Pesca (5 pipocas, compra uma vez e abre daqui ou do lago) e
// a ficha comum do Jackpot (3 pipocas cada, quantas a pessoa quiser).

// o kit que cada item veste no perfil
const KIT_OF: Record<string, string> = { 'kit-aquarium': 'aquarium', 'kit-swamp': 'swamp' };

const ShopTab: React.FC<TabProps> = ({ c, isPt, state, apply, go, openGuide, openTravel }) => {
  const s = c.shop;
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [worn, setWorn] = useState<string | null>(null);
  const disarm = useRef<number>();
  useEffect(() => () => window.clearTimeout(disarm.current), []);
  // a fala da Cobra: uma por visita
  const [line] = useState(() => Math.floor(Math.random() * s.lines.length));

  const nameOf = (id: string) => s.items[id] ?? (isPt ? DECOR[id]?.pt : DECOR[id]?.en) ?? id;
  const main = useMemo(() => state.shop.filter((item) => item.kind !== 'decor'), [state.shop]);
  const decor = useMemo(() => state.shop.filter((item) => item.kind === 'decor'), [state.shop]);
  const hasTank = !!state.tank;

  const buy = async (item: ShopItem) => {
    if (armed !== item.id) {
      setArmed(item.id);
      window.clearTimeout(disarm.current);
      disarm.current = window.setTimeout(() => setArmed(null), 4000);
      return;
    }
    setArmed(null);
    setBusy(item.id);
    try {
      const out = await buyItem(item.id);
      // 11/12/2026 (Bruno: "comprar fichas básicas com 3 pipocas também na
      // banca"): a ficha não fica na estante; cai na carteira do Jackpot
      if (item.kind === 'chip') {
        apply(out.state, { chips: true });
        say(s.boughtChip);
      } else {
        apply(out.state, { studio: true });
        say(fill(s.bought, { item: nameOf(item.id) }));
      }
    } catch (error) {
      onFail(error, c, apply, { out_of_order: s.outOfOrder, premium: s.premiumToast });
    } finally {
      setBusy(null);
    }
  };

  const wear = async (item: ShopItem) => {
    setBusy(item.id);
    try {
      const out = await equipKit(item.id);
      setWorn(out.banner_id);
      say(s.equippedToast);
    } catch (error) {
      onFail(error, c, apply, { premium: s.premiumToast });
    } finally {
      setBusy(null);
    }
  };

  const card = (item: ShopItem) => {
    const need = item.requires && !state.shop.find((other) => other.id === item.requires)?.owned ? item.requires : null;
    const missing = item.price - state.popcorn;
    const kit = KIT_OF[item.id];
    const wearing = kit && (worn === kit || (worn === null && state.equipped?.banner === kit && state.equipped?.frame === kit));
    const film = DECOR[item.id]?.film;
    // 11/12/2026: kits do Aquário e do Pântano e enfeites são do Premium (quem tem guarda, mas não usa)
    const locked = Boolean(item.premium) && !state.premium;
    return (
      <li key={item.id} className={`pop-good pop-good--${item.kind} ${item.owned ? 'is-owned' : ''} ${item.open ? '' : 'is-closed'}`}>
        <span className="pop-good-art">
          <ShopSprite item={item.id} scale={item.kind === 'kit' ? 2 : 3} />
        </span>
        <span className="pop-good-text">
          <b className="pop-good-name">{nameOf(item.id)}</b>
          {s.blurb[item.id] ? <span className="pop-fine">{s.blurb[item.id]}</span> : null}
          {film ? <FilmLink film={film} isPt={isPt} label={c.film} /> : null}
        </span>
        <span className="pop-good-buy">
          {item.owned ? (
            kit ? (
              locked ? (
                <span className="pop-stamp pop-stamp--closed">{s.premiumOnly}</span>
              ) : wearing ? (
                <span className="pop-stamp">{s.equipped}</span>
              ) : (
                <Btn tone="water" small busy={busy === item.id} onClick={() => wear(item)}>
                  {s.equip}
                </Btn>
              )
            ) : item.id === 'tank' ? (
              // o aquário é outro modal: a banca abre a porta
              <Btn tone="water" small onClick={() => go('tank')}>
                {s.openTank}
              </Btn>
            ) : item.kind === 'guide' ? (
              <Btn tone="water" small onClick={openGuide}>
                {s.openGuide}
              </Btn>
            ) : (
              <span className="pop-stamp">{s.owned}</span>
            )
          ) : (
            <>
              <span className="pop-price">
                <Bag /> {item.price}
              </span>
              {!item.open ? (
                <span className="pop-stamp pop-stamp--closed">{s.outOfOrder}</span>
              ) : locked ? (
                <span className="pop-stamp pop-stamp--closed">{s.premiumOnly}</span>
              ) : need ? (
                <span className="pop-fine pop-need">{fill(s.needs, { item: nameOf(need) })}</span>
              ) : item.kind === 'ticket' ? (
                // a Passagem: escolhe o destino e paga lá (a primeira cidade é de graça)
                <Btn tone="water" small onClick={openTravel}>
                  {s.travel}
                </Btn>
              ) : missing > 0 ? (
                <span className="pop-fine pop-need">{fill(s.missing, { n: missing })}</span>
              ) : (
                <Btn tone={armed === item.id ? 'butter' : 'red'} small busy={busy === item.id} onClick={() => buy(item)}>
                  {armed === item.id ? s.confirm : s.buy}
                </Btn>
              )}
            </>
          )}
        </span>
      </li>
    );
  };

  return (
    <>
      <section className="pop-stage pop-stage--shop">
        <div className="pop-awning" aria-hidden />
        <div className="pop-dealer">
          <Cobra />
          <p className="pop-bubble" key={line}>
            {s.lines[line]}
          </p>
        </div>
        <div className="pop-counter" aria-hidden />
      </section>
      <ul className="pop-goods">{main.map(card)}</ul>
      <section className="pop-card">
        <h3 className="pop-h">{s.decor}</h3>
        {hasTank ? null : <p className="pop-fine">{s.decorNeedsTank}</p>}
        <ul className="pop-goods pop-goods--decor">{decor.map(card)}</ul>
      </section>
    </>
  );
};

export default ShopTab;
