import React, { useEffect, useMemo, useRef, useState } from 'react';
import LiveBannerStage, { type TankFeed } from '../liveBanners/LiveBannerStage';
import { GROW_AT, cleanTank, collectDead, feedTank, sellFish, sizeChip, sizeOf, type TankFish } from '../../lib/popcorn';
import { fill, plural } from './copy';
import { Bait, FishSprite, ShopSprite, Worth, Zima, algaeUrl, listScale } from './art';
import { GUARDS, SPECIES } from './species';
import { Btn, Clock, FilmLink, Life, inviteFriend, onFail, say, useInvitePoster, useSecond, type TabProps } from './ui';
import TestPanel from './TestPanel';

// O aquário da pessoa (11/12/2026).
//
// Pedido do Bruno (10/12/2026): "quando o usuário limpar o aquário que deve ser
// a ação permitida a cada 24 horas, ele ganha uma isca para pescar", "o usuário
// precisa dar comida toda semana senão a vida dos peixes baixa e eles morrem",
// "coloque um limite que achar interessante e o usuário sempre tem a opção de
// vender peixes" e "O aquário item e banner devem refletir a realidade do
// aquário do usuário".
//
// O vidro daqui é a MESMA cena do banner do perfil (liveBanners/aquarium.ts),
// alimentada com os peixes, os enfeites e o limo de verdade. Limpar é esfregar:
// seis manchas de limo no vidro, uma por toque.
//
// 11/12/2026 (Bruno, 10/12, 22h35): "Adicione Zima Blue, um limpador automático
// do aquário inspirado em love death and robots, que limpa o aquário
// automaticamente a cada 20 horas, podendo acumular até 5 [iscas], e o usuário
// comum precisa limpar a cada 24horas para ganhar iscas senão o aquário fica
// apenas sujo. Deve ser ganho convidando um amigo." Quem trouxe um amigo vê o
// robozinho azul na areia e, no lugar do botão de limpar, o relógio da próxima
// limpeza dele; o banco credita a isca de cada uma (popcorn_player).
// 11/12/2026, noite (Bruno: "o robô pipoqueiro ganho, o Zima blue precisaria
// de um NOVO convite"): o Zima Blue vem com o segundo amigo.
// 12/12/2026 (Bruno: "independente da ordem que foi feito"): o Zima Blue vem
// do convite deste cartão, para os dois, seja qual for a ordem dos amigos.
//
// 11/12/2026 (Bruno: "porque o usuário deveria ficar alimentando os peixes se
// não houver um benefício real além do estético?"; das opções, "Cresce e vale
// mais"): cada comida faz os peixes vivos crescerem. Filhote vira adulto com 3
// comidas e gigante com 7, e a banca paga pelo tamanho (o gigante leva ainda +1
// ficha comum). A lista mostra o tamanho, quanto falta para crescer e quanto o
// peixe vale hoje. Peixe morto não deixa ficha, e com uma baleia viva o
// tubarão não caça (a linha de guarda).
const ZIMA_SHOW = { id: 86831, pt: 'Love, Death & Robots', en: 'Love, Death & Robots' };

const DAY = 86400000;
// onde o limo aparece no vidro (% da largura e da altura)
const ALGAE: [number, number][] = [
  [12, 30],
  [34, 62],
  [52, 24],
  [70, 58],
  [86, 32],
  [24, 80],
];

const TankTab: React.FC<TabProps> = ({ c, isPt, state, userId, clock, apply, reload, go }) => {
  const t = c.tank;
  const tank = state.tank;
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const disarm = useRef<number>();
  useEffect(() => () => window.clearTimeout(disarm.current), []);
  const waitClean = tank?.clean_at ? Date.parse(tank.clean_at) - clock() : 0;
  const waitFeed = tank?.feed_at ? Date.parse(tank.feed_at) - clock() : 0;
  useSecond(waitClean > 0 || waitFeed > 0);
  // 12/12/2026: o convite do cartão do Zima Blue vai com o cartaz do Zima Blue
  useInvitePoster(!!tank && !tank.zima, isPt, 'zima');

  // 11/12/2026 (Bruno: "ao clicar em sujar o vidro ele dá uma pequena sujada
  // nas bordas, mas só ao clicar em limpar que spawna a sujeira"): o limo
  // aparece no vidro assim que dá para limpar (quatro manchas; seis com o
  // vidro muito sujo). Esfregar é tocar nelas; não há mais o botão antes.
  const cleanable = !!tank && !tank.zima && !tank.clean_at;
  const spots = cleanable ? ALGAE.slice(0, (tank?.dirty ?? 0) >= 2 ? 6 : 4).map((_, i) => i) : [];
  const [wiped, setWiped] = useState<number[]>([]);
  useEffect(() => {
    if (!cleanable) setWiped([]);
  }, [cleanable]);
  const left = spots.filter((i) => !wiped.includes(i));

  // cada comida dada aqui solta os flocos na cena
  const [food, setFood] = useState(0);
  const feed = useMemo<TankFeed | null>(
    () => (tank ? { fish: tank.fish.map((f) => ({ id: f.id, sp: f.sp, hp: f.hp, dead: f.dead, size: sizeOf(f.growth) })), decor: tank.decor, dirty: tank.dirty, zima: !!tank.zima, food } : null),
    [tank, food],
  );

  // o vidro (ou a comida) ficou liberado com o modal aberto: pergunta ao banco de novo
  const asked = useRef<string | null>(null);
  useEffect(() => {
    const at = waitClean <= 0 && tank?.clean_at ? tank.clean_at : waitFeed <= 0 && tank?.feed_at ? tank.feed_at : null;
    if (!at || asked.current === at) return;
    asked.current = at;
    reload();
  }, [tank?.clean_at, tank?.feed_at, waitClean, waitFeed, reload]);

  if (!tank || !feed) {
    return (
      <div className="pop-empty">
        <ShopSprite item="tank" scale={6} />
        <p>{t.none}</p>
        <Btn tone="red" onClick={() => go('shop')}>
          {t.goShop}
        </Btn>
      </div>
    );
  }

  const alive = tank.fish.filter((f) => !f.dead);
  const fedDays = alive.length ? Math.min(...alive.map((f) => 7 - (clock() - Date.parse(f.fed_at)) / DAY)) : 7;
  // a fome: quantos já perdem vida e quanto falta para o primeiro morrer
  const hungry = tank.hungry ?? alive.filter((f) => f.hp < 100).length;
  const dieIn = fedDays + 3;
  const days = (d: number) => (d < 1 ? t.lessThanDay : plural(t.days, Math.floor(d)));
  // a baleia de guarda: há tubarão vivo, mas ele não caça
  const guard = alive.find((f) => GUARDS.includes(f.sp));
  const guarding = !!guard && alive.some((f) => f.sp === 'shark') && tank.hunts !== true;
  const guardName = guard ? (isPt ? SPECIES[guard.sp]?.pt : SPECIES[guard.sp]?.en) : null;

  const finishClean = async () => {
    setBusy('clean');
    try {
      const out = await cleanTank();
      apply(out.state, { studio: true });
      say(out.bait > 0 ? t.cleanDone : t.cleanDoneFull);
    } catch (error) {
      setWiped([]);
      onFail(error, c, apply);
    } finally {
      setBusy(null);
    }
  };
  const wipe = (id: number) => {
    if (!cleanable || busy === 'clean' || wiped.includes(id)) return;
    setWiped((now) => [...now, id]);
    if (left.length === 1) void finishClean();
  };

  const invite = async () => {
    setBusy('invite');
    await inviteFriend(c, 'zima');
    setBusy(null);
  };

  // 11/12/2026: comida uma vez por dia (antes dava para tocar sem fim, sem efeito)
  const giveFood = async () => {
    setBusy('feed');
    try {
      const out = await feedTank();
      apply(out.state, { studio: true });
      setFood((n) => n + 1);
      say(t.fed);
    } catch (error) {
      onFail(error, c, apply, { full: t.fedAlready, no_fish: t.noFish });
    } finally {
      setBusy(null);
    }
  };

  const sell = async (fish: TankFish) => {
    if (armed !== fish.id) {
      setArmed(fish.id);
      window.clearTimeout(disarm.current);
      disarm.current = window.setTimeout(() => setArmed(null), 4000);
      return;
    }
    setArmed(null);
    setBusy(`f${fish.id}`);
    try {
      const out = await sellFish(fish.id);
      apply(out.state, { studio: true, chips: true });
      say(out.bonus && out.prize === 'common' ? t.soldTwo : fill(out.bonus ? t.soldBonus : t.sold, { chip: c.chip[out.prize] }));
    } catch (error) {
      onFail(error, c, apply);
    } finally {
      setBusy(null);
    }
  };

  const collect = async (fish: TankFish) => {
    setBusy(`f${fish.id}`);
    try {
      await collectDead(userId, fish.id);
      say(t.collected);
      // recolher não devolve o estado: busca de novo, e a sala e as fichas mudaram
      apply({ ...state, tank: { ...tank, fish: tank.fish.filter((f) => f.id !== fish.id) } }, { studio: true, chips: true });
      reload();
    } catch (error) {
      onFail(error, c, apply);
      reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <section className="pop-stage pop-stage--tank">
        <div className={`pop-glass ${left.length ? 'is-scrubbing' : ''}`}>
          <LiveBannerStage banner="aquarium" ownerId={userId} tank={feed} />
          {left.length ? (
            <div className="pop-algae" role="group" aria-label={t.scrub}>
              {ALGAE.map(([x, y], i) =>
                left.includes(i) ? (
                  <button
                    key={i}
                    type="button"
                    className="pop-algae-spot"
                    style={{ left: `${x}%`, top: `${y}%`, backgroundImage: algaeUrl() }}
                    aria-label={t.scrub}
                    onClick={() => wipe(i)}
                    onPointerEnter={(e) => e.buttons > 0 && wipe(i)}
                  />
                ) : null,
              )}
            </div>
          ) : null}
        </div>
        {left.length ? (
          <p className="pop-clock">
            {t.scrub}{' '}
            <span className="pop-btn-count">
              +1 <Bait />
            </span>
          </p>
        ) : null}
        <div className="pop-tank-bar">
          <span className="pop-chipline">
            {fill(t.count, { n: tank.fish.length, cap: tank.cap })}
            <span className="pop-chipline-bait">
              <Bait /> {tank.bait}/{tank.bait_cap}
            </span>
          </span>
          <div className="pop-tank-actions">
            {tank.zima ? (
              <span className="pop-wait">
                {t.zimaNext} <Clock ms={waitClean} />
              </span>
            ) : waitClean > 0 ? (
              <span className="pop-wait">
                {t.cleanIn} <Clock ms={waitClean} />
              </span>
            ) : null}
            {alive.length === 0 ? null : waitFeed > 0 ? (
              <span className="pop-wait">
                {t.feedIn} <Clock ms={waitFeed} />
              </span>
            ) : (
              <Btn tone={hungry > 0 ? 'red' : 'butter'} small busy={busy === 'feed'} onClick={giveFood}>
                {t.feed}
              </Btn>
            )}
          </div>
        </div>
        {alive.length ? (
          <p className={`pop-fine pop-food ${fedDays <= 0 ? 'is-low' : ''}`}>
            {t.food}: {fedDays > 0 ? plural(t.foodFull, Math.ceil(fedDays)) : t.foodLow}
          </p>
        ) : null}
        {/* 11/12/2026 (Bruno: "será que o usuário sabe o risco de não alimentá-los?") */}
        {alive.length && hungry > 0 ? (
          <p className="pop-hunger is-danger" role="status">
            {plural(t.hungry, hungry, { d: days(dieIn) })}
          </p>
        ) : alive.length && fedDays <= 2 ? (
          <p className="pop-hunger" role="status">
            {fill(t.low, { d: days(fedDays) })}
          </p>
        ) : null}
        {guarding && guardName ? <p className="pop-fine pop-guard">{fill(t.guard, { name: guardName })}</p> : null}
        {tank.fed_by ? <p className="pop-fine pop-fedby">{fill(t.fedBy, { name: tank.fed_by })}</p> : null}
      </section>

      {tank.pending ? (
        <button type="button" className="pop-note" onClick={() => go('lake')}>
          <FishSprite species={tank.pending} scale={2} /> {t.pending}
        </button>
      ) : null}

      {tank.fish.length === 0 ? (
        <div className="pop-empty pop-empty--small">
          <p>{t.empty}</p>
          <Btn tone="water" small onClick={() => go('lake')}>
            {t.goLake}
          </Btn>
        </div>
      ) : (
        <ul className="pop-fishlist">
          {tank.fish.map((fish) => {
            const info = SPECIES[fish.sp];
            const size = sizeOf(fish.growth);
            const chip = sizeChip(fish.rarity, size);
            // quantas comidas faltam para o próximo tamanho
            const toGrow = size < 2 ? GROW_AT[size as 0 | 1] - (fish.growth ?? 0) : 0;
            return (
              <li key={fish.id} className={`pop-fish pop-fish--${fish.rarity} ${fish.dead ? 'is-dead' : ''}`} data-size={size}>
                <span className="pop-fish-art">
                  <FishSprite species={fish.sp} scale={listScale(fish.sp)} size={size} />
                </span>
                <span className="pop-fish-text">
                  <b className="pop-good-name">{info ? (isPt ? info.pt : info.en) : fish.sp}</b>
                  <span className="pop-tags">
                    <span className={`pop-rarity pop-rarity--${fish.rarity}`}>{c.rarity[fish.rarity]}</span>
                    <span className={`pop-rarity pop-size pop-size--${size}`}>{t.size[size]}</span>
                    {fish.friend && fish.rarity === 'common' ? <span className="pop-rarity pop-rarity--friend">{t.friend}</span> : null}
                  </span>
                  {fish.dead ? <span className="pop-fine">{t.dead}</span> : <Life hp={fish.hp} label={t.hp} />}
                  {!fish.dead && toGrow > 0 ? <span className="pop-fine pop-grow">{plural(t.growIn, toGrow)}</span> : null}
                  {info ? <FilmLink film={info.film} isPt={isPt} label={c.film} /> : null}
                </span>
                <span className="pop-good-buy">
                  {fish.dead ? (
                    <Btn tone="cream" small busy={busy === `f${fish.id}`} onClick={() => collect(fish)}>
                      {t.collect}
                    </Btn>
                  ) : (
                    <Btn
                      tone={armed === fish.id ? 'butter' : 'cream'}
                      small
                      busy={busy === `f${fish.id}`}
                      onClick={() => sell(fish)}
                      aria-label={`${t.sell}: 1 ${c.chip[chip]}${size === 2 ? `, 1 ${c.chip.common}` : ''}`}
                    >
                      {armed === fish.id ? c.shop.confirm : t.sell}
                      <Worth chip={chip} giant={size === 2} />
                    </Btn>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="pop-fine pop-rule">{t.rule}</p>
      <section className={`pop-card pop-card--robot ${tank.zima ? 'is-on' : ''}`}>
        <Zima off={!tank.zima} />
        <div>
          <h3 className="pop-h">{t.zima}</h3>
          <p className="pop-fine">{tank.zima ? (tank.bait >= tank.bait_cap ? t.zimaFull : t.zimaOn) : t.zimaOff}</p>
          <FilmLink film={ZIMA_SHOW} isPt={isPt} label={c.series} tv />
          {tank.zima ? null : (
            <Btn tone="cream" small busy={busy === 'invite'} onClick={invite}>
              {c.machine.invite}
            </Btn>
          )}
        </div>
      </section>
      <div className="pop-more">
        <Btn tone="cream" small onClick={() => go('shop')}>
          {t.decor}
        </Btn>
      </div>
      <TestPanel c={c} isPt={isPt} state={state} apply={apply} tank />
    </>
  );
};

export default TankTab;
