import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PopcornError, fetchCities, travelTo, type City, type CityList, type PopcornState } from '../../lib/popcorn';
import { fill, type PopCopy } from './copy';
import { Bag } from './art';
import { Btn, onFail, say, type TabProps } from './ui';

// Onde pescar (11/12/2026).
//
// Pedido do Bruno (11/12/2026, 00h23): "Vamos utilizar a escolha de uma
// cidade, API grátis Norway, dando pra trocar comprando uma passagem com
// pipocas na banca da cobra".
//
// A lista dos lugares (desde 11/12/2026, pedido do Bruno: lugares famosos de
// pesca no Brasil e no mundo no lugar das capitais), cada um com a hora de lá
// agora: pescar em Yaizu é pescar de madrugada quando aqui é tarde. A primeira escolha é de graça (o lago pede
// antes de abrir); depois, trocar gasta uma Passagem, que se compra aqui mesmo,
// vinda da Banca da Cobra. Tocar numa cidade a marca; o botão de baixo confirma.

const localTime = (tz: string, lang: string) => {
  try {
    return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date());
  } catch {
    return '';
  }
};
// tira os acentos para a busca ("sao" acha São Paulo)
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const CityPicker: React.FC<{
  c: PopCopy;
  isPt: boolean;
  apply: TabProps['apply'];
  // a viagem deu certo: quem abriu decide para onde ir
  onDone: (state: PopcornState, city: City) => void;
  onBack?: () => void;
}> = ({ c, isPt, apply, onDone, onBack }) => {
  const t = c.travel;
  const [list, setList] = useState<CityList | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lang = isPt ? 'pt-BR' : 'en';

  const load = useCallback(() => {
    setFailed(false);
    fetchCities()
      .then(setList)
      .catch((error) => {
        if (!(error instanceof PopcornError)) console.error('Pipoqueira (cidades):', error);
        setFailed(true);
      });
  }, []);
  useEffect(load, [load]);

  const nameOf = (city: City) => (isPt ? city.name_pt : city.name_en);
  const shown = useMemo(() => {
    if (!list) return [];
    const q = plain(query.trim());
    return q ? list.cities.filter((city) => plain(`${city.name_pt} ${city.name_en} ${city.place_pt} ${city.place_en}`).includes(q)) : list.cities;
  }, [list, query]);

  if (failed) {
    return (
      <div className="pop-empty">
        <p>{t.failed}</p>
        <Btn tone="butter" onClick={load}>
          {c.retry}
        </Btn>
      </div>
    );
  }
  if (!list) {
    return (
      <div className="pop-empty" role="status">
        <p>{c.loading}</p>
      </div>
    );
  }

  const chosen = list.cities.find((city) => city.id === pick) ?? null;
  const missing = list.free ? 0 : list.price - list.popcorn;

  const go = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const out = await travelTo(chosen.id);
      apply(out.state);
      say(fill(t.done, { city: nameOf(out.city) }));
      onDone(out.state, out.city);
    } catch (error) {
      onFail(error, c, apply, { poor: fill(t.missing, { n: missing }) });
    } finally {
      setBusy(false);
    }
  };

  const row = (city: City) => {
    const here = city.id === list.current;
    return (
      <li key={city.id}>
        <button type="button" className={`pop-city ${pick === city.id ? 'is-on' : ''} ${here ? 'is-here' : ''}`} aria-pressed={pick === city.id} disabled={here} onClick={() => setPick(city.id)}>
          <span className="pop-city-name">
            <b>{nameOf(city)}</b>
            <span className="pop-fine">{here ? t.here : isPt ? city.place_pt : city.place_en}</span>
          </span>
          <span className="pop-city-time">{localTime(city.tz, lang)}</span>
        </button>
      </li>
    );
  };
  const group = (region: 'br' | 'world') => {
    const items = shown.filter((city) => city.region === region);
    return items.length ? (
      <section className="pop-card pop-cities">
        <h4 className="pop-h">{t[region]}</h4>
        <ul className="pop-city-list">{items.map(row)}</ul>
      </section>
    ) : null;
  };

  return (
    <div className="pop-travel">
      <div className="pop-guide-head">
        {onBack ? (
          <Btn tone="cream" small onClick={onBack}>
            {t.back}
          </Btn>
        ) : null}
        <h3 className="pop-h">{list.free ? t.first : t.change}</h3>
      </div>
      <p className="pop-fine">
        {t.hint} {list.free ? t.free : fill(t.price, { n: list.price })}
      </p>
      <label className="pop-search">
        <span className="sr-only">{t.search}</span>
        <input type="search" value={query} placeholder={t.search} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      </label>
      {shown.length ? (
        <>
          {group('br')}
          {group('world')}
        </>
      ) : (
        <p className="pop-fine pop-rule">{t.none}</p>
      )}
      <div className="pop-travel-go">
        {chosen && missing > 0 ? (
          <span className="pop-fine pop-need">{fill(t.missing, { n: missing })}</span>
        ) : (
          <Btn tone="red" disabled={!chosen} busy={busy} onClick={go}>
            {chosen ? fill(list.free ? t.go : t.fly, { city: nameOf(chosen) }) : t.pick}
            {chosen && !list.free ? (
              <span className="pop-btn-count">
                -{list.price} <Bag />
              </span>
            ) : null}
          </Btn>
        )}
      </div>
    </div>
  );
};

export default CityPicker;
