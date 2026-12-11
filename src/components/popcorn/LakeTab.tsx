import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PopcornError,
  castBait,
  decideCatch,
  fetchLake,
  popcornChanged,
  sizeChip,
  sizeOf,
  swapFish,
  type CastResult,
  type CatchResult,
  type Lake,
  type TankFish,
  type Tile,
  type WeatherBlock,
} from '../../lib/popcorn';
import { fill } from './copy';
import { Bait, Bobber, Chip, FishSprite, Junk, ShopSprite, SignArt, SkyIcon, Worth, ZoneArt, listScale, weatherUrl } from './art';
import { SPECIES, ZONES } from './species';
import { Btn, FilmLink, onFail, say, type TabProps } from './ui';
import CityPicker from './CityPicker';

// O lago (11/12/2026): a pesca.
//
// Pedido do Bruno (10/12/2026): "um jogo de pesca, onde você vai usar conceitos
// reais de clima e condições que podem variar durante o dia, ah, e região do
// lago [...] De acordo com o clima, variam as chances de pescar uma ficha
// comum, uma ficha especial, ou uma ficha lendária, também variam os peixes
// que podem spawnar nas regiões do lago que o usuário escolher quase como um
// 'campo minado' o usuário deve escolher a região com seus item, e no final as
// outras revelam o que tinham."
//
// O banco decide o tempo (igual para todos, muda a cada 4 horas) e o que cada
// uma das nove regiões esconde; para cá só vêm os SINAIS da superfície
// (ondinhas = peixe, brilho = ficha, sombra = coisa grande), e nem todos. A
// pessoa lê o boletim, escolhe uma região e gasta uma isca. Ficha cai na hora;
// peixe vai para o balde e ela decide: aquário ou banca.
//
// 11/12/2026 (Bruno: "Vamos utilizar a escolha de uma cidade, API grátis
// Norway, dando pra trocar comprando uma passagem com pipocas na banca da
// cobra"): o tempo é o de verdade da cidade onde a pessoa pesca, hora a hora
// (MET Norway, pelo banco). Sem cidade, o lago pede a escolha antes de abrir
// (a primeira é de graça); trocar é com a Passagem da Banca da Cobra.
//
// 11/12/2026 (Bruno: "o usuário precisa de um motivo para continuar pescando
// depois que tiver o aquario cheio"; das opções, "Vale menos que criado" e
// "Trocar por um do aquário"): o peixe do balde é filhote e vale menos na
// banca (o cartão diz quanto ele vale criado). Com o aquário cheio, o botão de
// guardar vira "Trocar por um do aquário": a pessoa escolhe quem sai (vendido
// pelo tamanho; morto, só recolhido) e o novo entra (popcorn_swap).

// o que uma região escondia, revelada
const Found: React.FC<{ tile: Tile }> = ({ tile }) =>
  tile.k === 'fish' ? <FishSprite species={tile.v} scale={3} className="pop-found" /> : tile.k === 'chip' ? <Chip kind={tile.v} scale={3} className="pop-found" /> : <Junk kind={tile.v} />;

// a hora da previsão, no relógio da cidade do lago
const hourOf = (iso: string, tz?: string) => {
  if (!tz) return `${new Date(iso).getHours()}h`;
  try {
    return `${new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date(iso))}h`;
  } catch {
    return `${new Date(iso).getHours()}h`;
  }
};
const nowIn = (tz: string, lang: string) => {
  try {
    return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date());
  } catch {
    return '';
  }
};
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const LakeTab: React.FC<TabProps> = ({ c, isPt, state, apply, reload, go, openGuide, openTravel }) => {
  const l = c.lake;
  const hasTank = !!state.tank;
  const [lake, setLake] = useState<Lake | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState<number | null>(null);
  const [casting, setCasting] = useState(false);
  const [result, setResult] = useState<CastResult | null>(null);
  // o peixe no balde (acabou de fisgar, ou ficou de outra visita)
  const [bucket, setBucket] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  // 11/12/2026 (Bruno: "o tubarão [...] comeu um peixe dourado [...] porém nada
  // ocorreu, nenhum aviso, nenhuma animação, o peixe simplesmente sumiu"): a
  // cena do ataque, no lugar do balde, até a pessoa fechar
  const [attack, setAttack] = useState<string | null>(null);
  // a troca com o aquário cheio: a lista aberta e o peixe armado (o segundo toque confirma)
  const [swapping, setSwapping] = useState(false);
  const [armed, setArmed] = useState<number | null>(null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const look = useCallback(() => {
    setFailed(false);
    setResult(null);
    setPick(null);
    setAfter(null);
    setAttack(null);
    setSwapping(false);
    fetchLake()
      .then((next) => {
        if (!alive.current) return;
        setLake(next);
        setBucket(next.pending);
      })
      .catch((error) => {
        if (!alive.current) return;
        if (!(error instanceof PopcornError)) console.error('Pipoqueira (lago):', error);
        setFailed(true);
      });
  }, []);
  useEffect(() => {
    if (hasTank) look();
  }, [hasTank, look]);
  // o tempo de verdade da cidade ainda não tinha chegado: olha de novo (uma vez)
  const retried = useRef(false);
  useEffect(() => {
    if (!lake?.weather.pending || retried.current || result || bucket) return undefined;
    retried.current = true;
    const timer = window.setTimeout(look, 3000);
    return () => window.clearTimeout(timer);
  }, [lake, result, bucket, look]);

  if (!hasTank) {
    return (
      <div className="pop-empty">
        <Bait scale={4} />
        <p>{l.none}</p>
        <Btn tone="red" onClick={() => go('shop')}>
          {c.tank.goShop}
        </Btn>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="pop-empty">
        <p>{c.error}</p>
        <Btn tone="butter" onClick={look}>
          {c.retry}
        </Btn>
      </div>
    );
  }
  if (!lake) {
    return (
      <div className="pop-empty" role="status">
        <Bait scale={4} className="pop-loading" />
        <p>{c.loading}</p>
      </div>
    );
  }

  // sem cidade: a escolha (de graça) antes do lago
  if (lake.city === null) {
    return (
      <CityPicker
        c={c}
        isPt={isPt}
        apply={apply}
        onDone={() => {
          retried.current = false;
          look();
        }}
      />
    );
  }

  const w = lake.weather;
  const city = lake.city ?? null;
  const cityName = city ? (isPt ? city.name_pt : city.name_en) : '';
  const bait = result ? result.bait : (state.tank?.bait ?? lake.bait);
  const room = result ? result.room : lake.room;
  const shark = result ? result.shark : lake.shark;
  const tips = [l.tipSky[w.sky], w.moon === 'full' ? l.tipFull : w.moon === 'new' ? l.tipNew : w.pressure === 'falling' ? l.tipFalling : l.tipPeriod[w.period]].filter(Boolean);

  const cast = async () => {
    if (pick === null || casting) return;
    setAttack(null);
    setCasting(true);
    try {
      // a boia fica um instante na água antes da resposta aparecer
      const [out] = await Promise.all([castBait(lake.board.id, pick), wait(1500)]);
      if (!alive.current) return;
      setResult(out);
      if (out.pick.k === 'fish') setBucket(out.pick.v);
      if (out.pick.k === 'chip') say(fill(l.gotChip, { chip: c.chip[out.pick.v] }));
      // a isca foi gasta (e talvez uma ficha tenha caído): a bolsa vem do banco
      reload();
      if (out.pick.k === 'chip') popcornChanged(true);
    } catch (error) {
      if (error instanceof PopcornError && error.code === 'stale') {
        say(l.stale);
        look();
      } else {
        onFail(error, c, apply, { no_bait: l.noBait, pending: l.bucket });
      }
    } finally {
      if (alive.current) setCasting(false);
    }
  };

  const nameOf = (sp: string) => (isPt ? SPECIES[sp]?.pt : SPECIES[sp]?.en) ?? sp;
  // o que voltou do balde: guardar, vender ou trocar
  const settle = (out: CatchResult) => {
    const info = SPECIES[out.species];
    const name = nameOf(out.species);
    apply(out.state, { studio: true, chips: out.outcome !== 'kept' || !!out.swap_prize });
    setBucket(null);
    setSwapping(false);
    setArmed(null);
    if (out.outcome === 'eaten') {
      setAttack(out.species);
      say(fill(l.eaten, { name }));
    }
    // quem saiu na troca, e o que deixou
    const swapLine = out.swapped
      ? out.swap_prize
        ? fill(out.swap_bonus ? (out.swap_prize === 'common' ? l.swapDoneTwo : l.swapDoneBonus) : l.swapDone, { old: nameOf(out.swapped), chip: c.chip[out.swap_prize], name })
        : fill(l.swapDoneDead, { old: nameOf(out.swapped), name })
      : null;
    if (swapLine && out.outcome === 'kept') say(swapLine);
    // só peixe comum corre risco com o tubarão: é dele o "escapou e virou amigo"
    const kept = info?.rarity === 'common' && out.state.tank?.fish.some((f) => f.sp === out.species && f.friend);
    setAfter(
      out.outcome === 'eaten'
        ? fill(l.eaten, { name })
        : out.outcome === 'sold'
          ? fill(l.sold, { chip: c.chip[out.prize ?? 'common'] })
          : (swapLine ?? fill(shark && kept ? l.friend : l.kept, { name })),
    );
  };

  const decide = async (keep: boolean) => {
    setBusy(keep ? 'keep' : 'sell');
    try {
      settle(await decideCatch(keep));
    } catch (error) {
      onFail(error, c, apply, { full: l.keepFull });
    } finally {
      setBusy(null);
    }
  };

  const swap = async (fish: TankFish) => {
    if (armed !== fish.id) {
      setArmed(fish.id);
      return;
    }
    setBusy(`s${fish.id}`);
    try {
      settle(await swapFish(fish.id));
    } catch (error) {
      onFail(error, c, apply, { nothing: l.bucket });
    } finally {
      setBusy(null);
    }
  };

  const bucketInfo = bucket ? SPECIES[bucket] : null;
  // o peixe do balde é filhote; criado no aquário (adulto), vale isto
  const cubChip = bucketInfo ? sizeChip(bucketInfo.rarity, 0) : 'common';
  const grownChip = bucketInfo ? sizeChip(bucketInfo.rarity, 1) : 'common';
  const night = w.period === 'night';

  return (
    <>
      {city ? (
        <div className="pop-where">
          <span>
            {fill(l.city, { city: cityName })} <b>{nowIn(city.tz, isPt ? 'pt-BR' : 'en')}</b>
          </span>
          {/* atalho para a Passagem da Banca da Cobra, sem sair do aquário */}
          <Btn tone="cream" small onClick={openTravel}>
            {l.change}
          </Btn>
        </div>
      ) : null}
      <section className="pop-card pop-bulletin">
        <SkyIcon sky={w.sky} night={night} />
        <div className="pop-bulletin-main">
          <h3 className="pop-h">
            {l.sky[w.sky]}, {l.period[w.period].toLowerCase()}
          </h3>
          <p className="pop-fine">
            {w.temp} °C, {fill(l.wind, { n: w.wind })}. {l.pressure[w.pressure]}. {l.moon[w.moon]}.
          </p>
          <div className="pop-bite">
            <span>{l.bite}</span>
            <span className="pop-bite-bar" role="img" aria-label={`${l.bite}: ${w.bite}%`}>
              <span style={{ width: `${w.bite}%` }} />
            </span>
            <b>{w.bite}</b>
          </div>
        </div>
        <ul className="pop-forecast" aria-label={l.later}>
          {w.next.map((block: WeatherBlock) => (
            <li key={block.from} title={l.sky[block.sky]}>
              <span>{hourOf(block.from, w.tz)}</span>
              <SkyIcon sky={block.sky} night={block.period === 'night'} />
            </li>
          ))}
        </ul>
        <ul className="pop-tips">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        {/* 11/12/2026: de onde vem o tempo (os dados da MET são CC BY 4.0: crédito, licença e "adaptado") */}
        {city && w.source === 'met' ? (
          <p className="pop-fine pop-credit">
            {l.real}{' '}
            <a href="https://www.met.no/en" target="_blank" rel="noreferrer">
              MET Norway
            </a>{' '}
            (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            ), {l.adapted}
          </p>
        ) : city ? (
          <p className="pop-fine pop-credit">{fill(l.sim, { city: cityName })}</p>
        ) : null}
        {/* 11/12/2026: o Guia de Pesca (comprado na Banca da Cobra) abre daqui, onde é usado */}
        <div className="pop-bulletin-guide">
          {state.shop.some((item) => item.id === 'guide' && item.owned) ? (
            <Btn tone="cream" small onClick={openGuide}>
              <ShopSprite item="guide" scale={1} /> {l.guide}
            </Btn>
          ) : (
            <Btn tone="cream" small onClick={() => go('shop')}>
              <ShopSprite item="guide" scale={1} /> {l.guideAt}
            </Btn>
          )}
        </div>
      </section>

      {attack ? (
        <section className="pop-card pop-attack" role="status">
          <div className="pop-attack-scene" aria-hidden>
            <span className="pop-attack-prey">
              <FishSprite species={attack} scale={4} />
            </span>
            <span className="pop-attack-shark">
              <FishSprite species="shark" scale={4} />
            </span>
            <span className="pop-attack-bubbles" />
          </div>
          <h3 className="pop-h">{l.attack}</h3>
          <p>{fill(l.attackLine, { name: (isPt ? SPECIES[attack]?.pt : SPECIES[attack]?.en) ?? attack })}</p>
          <p className="pop-fine">{l.attackLeft}</p>
          <Btn tone="cream" small onClick={() => setAttack(null)}>
            {l.attackOk}
          </Btn>
        </section>
      ) : null}

      {bucket && bucketInfo ? (
        <section className={`pop-card pop-catch pop-fish--${bucketInfo.rarity}`}>
          <span className="pop-catch-art">
            <FishSprite species={bucket} scale={6} size={0} />
          </span>
          <div className="pop-catch-text">
            <p className="pop-fine">{result ? l.gotFish : l.bucket}</p>
            <h3 className="pop-h">{isPt ? bucketInfo.pt : bucketInfo.en}</h3>
            <span className={`pop-rarity pop-rarity--${bucketInfo.rarity}`}>{c.rarity[bucketInfo.rarity]}</span>
            <FilmLink film={bucketInfo.film} isPt={isPt} label={c.film} />
            <p className="pop-fine pop-cub">{grownChip !== cubChip ? fill(l.cubWorth, { chip: c.chip[grownChip] }) : l.cub}</p>
            {shark && bucketInfo.rarity === 'common' ? <p className="pop-fine pop-warn">{l.sharkWarn}</p> : null}
          </div>
          <div className="pop-catch-buttons">
            {room >= 1 ? (
              <Btn tone="water" busy={busy === 'keep'} onClick={() => decide(true)}>
                {l.keep}
              </Btn>
            ) : (
              <Btn tone="water" disabled={swapping || !state.tank} aria-expanded={swapping} onClick={() => setSwapping(true)}>
                {l.swap}
              </Btn>
            )}
            <Btn tone="cream" busy={busy === 'sell'} onClick={() => decide(false)}>
              {fill(l.sell, { chip: c.chip[cubChip] })}
            </Btn>
          </div>
        </section>
      ) : null}

      {bucket && bucketInfo && swapping && state.tank ? (
        <section className="pop-card pop-swap" aria-label={l.swap}>
          <p className="pop-fine">{fill(l.swapPick, { name: nameOf(bucket) })}</p>
          <ul className="pop-swap-list">
            {state.tank.fish.map((fish) => {
              const size = sizeOf(fish.growth);
              const chip = sizeChip(fish.rarity, size);
              return (
                <li key={fish.id} className={`pop-swap-fish pop-fish--${fish.rarity} ${fish.dead ? 'is-dead' : ''}`}>
                  <span className="pop-swap-art">
                    <FishSprite species={fish.sp} scale={Math.max(1, listScale(fish.sp) - 1)} size={size} />
                  </span>
                  <span className="pop-swap-name">
                    <b>{nameOf(fish.sp)}</b>
                    <span className="pop-fine">{fish.dead ? c.tank.dead : c.tank.size[size]}</span>
                  </span>
                  <Btn tone={armed === fish.id ? 'butter' : 'cream'} small busy={busy === `s${fish.id}`} onClick={() => swap(fish)}>
                    {armed === fish.id ? c.shop.confirm : l.swapGo}
                    {fish.dead ? null : <Worth chip={chip} giant={size === 2} />}
                  </Btn>
                </li>
              );
            })}
          </ul>
          <Btn
            tone="cream"
            small
            onClick={() => {
              setSwapping(false);
              setArmed(null);
            }}
          >
            {l.swapBack}
          </Btn>
        </section>
      ) : null}

      <section className="pop-stage pop-stage--lake">
        <div className={`pop-lake is-${w.sky} is-${w.period} ${casting ? 'is-casting' : ''} ${result ? 'is-revealed' : ''}`} style={{ '--pop-sky': weatherUrl(w.sky) } as React.CSSProperties}>
          {ZONES.map((zone, i) => {
            const sign = lake.board.signs[i];
            const tile = result ? result.tiles[i] : null;
            const mine = result ? result.region === i : pick === i;
            const found = tile ? (tile.k === 'fish' ? ((isPt ? SPECIES[tile.v]?.pt : SPECIES[tile.v]?.en) ?? tile.v) : tile.k === 'chip' ? c.chip[tile.v] : l.junk[tile.v]) : null;
            return (
              <button
                key={zone}
                type="button"
                className={`pop-tile pop-tile--${zone} ${mine ? 'is-mine' : ''} ${tile ? `is-open is-${tile.k}` : ''}`}
                disabled={!!result || casting || !!bucket || bait < 1}
                aria-pressed={!result && pick === i}
                aria-label={`${l.zones[zone]}${tile ? `: ${found}` : sign ? `, ${l.signs[sign]}` : ''}`}
                onClick={() => setPick(i)}
              >
                <ZoneArt zone={zone} />
                {tile ? (
                  <span className="pop-tile-found">
                    <Found tile={tile} />
                  </span>
                ) : sign ? (
                  <SignArt sign={sign} />
                ) : null}
                {mine && !tile ? <Bobber /> : null}
                <span className="pop-tile-name">{tile ? found : l.zones[zone]}</span>
              </button>
            );
          })}
          <span className="pop-weather" aria-hidden />
        </div>

        {result ? (
          <>
            <p className="pop-clock" role="status">
              {after ?? (result.pick.k === 'junk' ? `${l.junk[result.pick.v]}. ${l.junkLine}` : result.pick.k === 'chip' ? fill(l.gotChip, { chip: c.chip[result.pick.v] }) : l.others)}
            </p>
            {bucket ? null : (
              <Btn tone="water" onClick={look}>
                {l.again}
              </Btn>
            )}
          </>
        ) : bucket ? (
          <p className="pop-clock">{after ?? l.bucket}</p>
        ) : bait < 1 ? (
          <>
            <p className="pop-clock">{after ?? l.noBait}</p>
            <Btn tone="water" small onClick={() => go('tank')}>
              {c.tabs.tank}
            </Btn>
          </>
        ) : (
          <>
            {after ? <p className="pop-clock">{after}</p> : null}
            <Btn tone="red" disabled={pick === null} busy={casting} onClick={cast}>
              {casting ? l.casting : pick === null ? l.pick : fill(l.cast, { zone: l.zones[ZONES[pick]] })}
              {pick !== null && !casting ? (
                <span className="pop-btn-count">
                  -1 <Bait />
                </span>
              ) : null}
            </Btn>
          </>
        )}
        <p className="pop-fine pop-rule">{l.legend}</p>
      </section>
    </>
  );
};

export default LakeTab;
