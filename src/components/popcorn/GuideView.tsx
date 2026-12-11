import React, { useCallback, useEffect, useState } from 'react';
import { PopcornError, fetchGuide, type GuideSpecies, type Period, type Sky } from '../../lib/popcorn';
import { fill, type PopCopy } from './copy';
import { FishSprite, ShopSprite, SkyIcon, ZoneArt } from './art';
import { SPECIES, ZONES } from './species';
import { Btn, FilmLink } from './ui';

// O Guia de Pesca (11/12/2026).
//
// Pedido do Bruno (10/12/2026, 22h35): a Banca da Cobra "deve ter um item
// chamado 'Guia de Pesca', que deve conter um guia com dicas de qual terreno
// spawna respectivos peixes, qual clima é melhor pra qual coisa, qual peixe só
// aparece em determinado clima, e todos os peixes, os nunca pescados aparecem
// sombreados ???."
//
// São três partes, na ordem da frase dele: os peixes (os quinze; quem a pessoa
// nunca fisgou é uma sombra de nome "???"), os terrenos (quem mora em cada
// região do lago) e o tempo (o que cada céu e cada hora favorecem, e quem só
// aparece com eles). Onde e quando cada peixe aparece vem do banco
// (get_fishing_guide lê a mesma tabela que monta o lago); as frases sobre o
// tempo contam em palavras os pesos de popcorn_board_make. Uma sombra continua
// mostrando onde e quando procurar: é para isso que o guia serve.

type Part = 'fish' | 'zones' | 'weather';
const PARTS: Part[] = ['fish', 'zones', 'weather'];
const SKIES: Sky[] = ['clear', 'cloudy', 'drizzle', 'wind', 'fog', 'storm'];
const PERIODS: Period[] = ['dawn', 'morning', 'midday', 'dusk', 'night'];

const GuideView: React.FC<{ c: PopCopy; isPt: boolean; onBack: () => void }> = ({ c, isPt, onBack }) => {
  const gd = c.guide;
  const l = c.lake;
  const [list, setList] = useState<GuideSpecies[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [part, setPart] = useState<Part>('fish');

  const load = useCallback(() => {
    setFailed(false);
    fetchGuide()
      .then(setList)
      .catch((error) => {
        if (!(error instanceof PopcornError)) console.error('Pipoqueira (guia):', error);
        setFailed(true);
      });
  }, []);
  useEffect(load, [load]);

  const nameOf = (sp: GuideSpecies) => (sp.caught ? ((isPt ? SPECIES[sp.id]?.pt : SPECIES[sp.id]?.en) ?? sp.id) : gd.unknown);
  // o peixe pequeno das listas de terreno e de tempo
  const mini = (sp: GuideSpecies) => (
    <li key={sp.id} className={`pop-guide-mini ${sp.caught ? '' : 'is-unknown'}`} title={nameOf(sp)}>
      <FishSprite species={sp.id} scale={2} />
      <span className="sr-only">{nameOf(sp)}</span>
    </li>
  );
  const minis = (label: string, group: GuideSpecies[]) =>
    group.length ? (
      <div className="pop-guide-row">
        <span className="pop-fine">{label}</span>
        <ul className="pop-guide-minis">{group.map(mini)}</ul>
      </div>
    ) : null;
  // com que tempo o peixe aparece (a lua vale por si: "ou" lua cheia)
  const when = (sp: GuideSpecies) => {
    const tags = [...(sp.skies ?? []).map((key) => l.sky[key]), ...(sp.periods ?? []).map((key) => l.period[key])];
    const moons = (sp.moons ?? []).map((key) => l.moon[key]);
    if (!tags.length && !moons.length) return <span className="pop-fine">{gd.always}</span>;
    return (
      <span className="pop-tags pop-guide-when">
        <span className="pop-fine">{gd.when}</span>
        {tags.map((tag) => (
          <span key={tag} className="pop-rarity">
            {tag}
          </span>
        ))}
        {moons.length ? <span className="pop-fine">{gd.or}</span> : null}
        {moons.map((tag) => (
          <span key={tag} className="pop-rarity">
            {tag}
          </span>
        ))}
      </span>
    );
  };

  return (
    <div className="pop-guide">
      <div className="pop-guide-head">
        <Btn tone="cream" small onClick={onBack}>
          {gd.back}
        </Btn>
        <ShopSprite item="guide" scale={2} />
        <h3 className="pop-h">{gd.title}</h3>
        {list ? <span className="pop-fine pop-guide-count">{fill(gd.count, { n: list.filter((sp) => sp.caught).length, total: list.length })}</span> : null}
      </div>

      {failed ? (
        <div className="pop-empty">
          <p>{gd.failed}</p>
          <Btn tone="butter" onClick={load}>
            {c.retry}
          </Btn>
        </div>
      ) : !list ? (
        <div className="pop-empty" role="status">
          <ShopSprite item="guide" scale={5} className="pop-loading" />
          <p>{c.loading}</p>
        </div>
      ) : (
        <>
          <div className="pop-guide-parts" role="tablist" aria-label={gd.title}>
            {PARTS.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={part === id} className={`pop-guide-part ${part === id ? 'is-on' : ''}`} onClick={() => setPart(id)}>
                {gd.tabs[id]}
              </button>
            ))}
          </div>

          {part === 'fish' ? (
            <ul className="pop-fishlist">
              {list.map((sp) => {
                const info = SPECIES[sp.id];
                return (
                  <li key={sp.id} className={`pop-fish pop-fish--${sp.rarity} pop-guide-fish ${sp.caught ? '' : 'is-unknown'}`}>
                    <span className="pop-fish-art">
                      <FishSprite species={sp.id} scale={3} />
                    </span>
                    <span className="pop-fish-text">
                      <b className="pop-good-name">{nameOf(sp)}</b>
                      <span className="pop-tags">
                        <span className={`pop-rarity pop-rarity--${sp.rarity}`}>{c.rarity[sp.rarity]}</span>
                      </span>
                      <span className="pop-fine">
                        {gd.where}: {sp.zones.map((zone) => l.zones[zone as keyof typeof l.zones] ?? zone).join(', ')}
                      </span>
                      {when(sp)}
                      {sp.caught && sp.predator ? <span className="pop-fine pop-warn">{gd.predator}</span> : null}
                      {/* 11/12/2026 (Bruno: "Baleias afastam o tubarão") */}
                      {sp.caught && sp.guard ? <span className="pop-fine pop-guard">{gd.guard}</span> : null}
                      {sp.caught && info ? <FilmLink film={info.film} isPt={isPt} label={c.film} /> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : part === 'zones' ? (
            <ul className="pop-guide-list">
              {ZONES.map((zone) => (
                <li key={zone} className="pop-card pop-guide-zone">
                  <span className="pop-guide-zone-art">
                    <ZoneArt zone={zone} />
                  </span>
                  <div className="pop-guide-text">
                    <h4 className="pop-h">{l.zones[zone]}</h4>
                    {gd.zoneTip[zone] ? <p className="pop-fine">{gd.zoneTip[zone]}</p> : null}
                    {minis(
                      gd.lives,
                      list.filter((sp) => sp.zones.includes(zone)),
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <section className="pop-card">
                <h4 className="pop-h">{gd.skies}</h4>
                <ul className="pop-guide-list">
                  {SKIES.map((sky) => (
                    <li key={sky} className="pop-guide-sky">
                      <SkyIcon sky={sky} scale={2} />
                      <div className="pop-guide-text">
                        <b>{l.sky[sky]}</b>
                        <p className="pop-fine">{gd.sky[sky]}</p>
                        {minis(
                          gd.only,
                          list.filter((sp) => sp.skies?.includes(sky)),
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="pop-card">
                <h4 className="pop-h">{gd.hours}</h4>
                <ul className="pop-guide-list">
                  {PERIODS.map((period) => (
                    <li key={period} className="pop-guide-sky">
                      <SkyIcon sky="clear" night={period === 'night'} scale={2} />
                      <div className="pop-guide-text">
                        <b>{l.period[period]}</b>
                        <p className="pop-fine">{gd.period[period]}</p>
                        {minis(
                          gd.only,
                          list.filter((sp) => sp.periods?.includes(period)),
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="pop-card">
                <h4 className="pop-h">{gd.extras}</h4>
                <ul className="pop-guide-list">
                  <li className="pop-guide-text">
                    <b>{l.moon.full}</b>
                    <p className="pop-fine">{gd.moon.full}</p>
                    {minis(
                      gd.only,
                      list.filter((sp) => sp.moons?.includes('full')),
                    )}
                  </li>
                  <li className="pop-guide-text">
                    <b>{l.moon.new}</b>
                    <p className="pop-fine">{gd.moon.new}</p>
                  </li>
                  <li className="pop-guide-text">
                    <b>{l.pressure.falling}</b>
                    <p className="pop-fine">{gd.pressure.falling}</p>
                  </li>
                  <li className="pop-guide-text">
                    <b>{l.pressure.rising}</b>
                    <p className="pop-fine">{gd.pressure.rising}</p>
                  </li>
                </ul>
              </section>
              <p className="pop-fine pop-rule">
                {gd.block} {l.legend}
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default GuideView;
