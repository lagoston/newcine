import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Check, Crown, Loader2, Lock } from 'lucide-react';
import { ORACLES, oracleCardThumb } from '../../../lib/oracleTheme';
import { useCardSets, type CardSetState } from '../../../lib/poker/client/useCardSets';
import { CardBack } from '../cosmetics/CosmeticPreviews';
import { setLooks } from '../cosmetics/looks';
import { Sheet } from '../table/Overlays';
import Layer from './PpLayer';
import { IS_NATIVE_APP } from '../../../lib/platform';

// As cartas dos oráculos, na Coleção do Pôster Poker (30/11/2026).
//
// Pedido do Bruno: "As cartas dos oráculos 'trailbalzer' e 'blood Mary' que devem
// alterar os personagens em jogo do poker, devem vir para o poker também, saindo
// do customize no profile - e essas sim serão as verdadeiras que alteram a mesa e
// o baralho."
//
// São três conjuntos: Clássico, Verão (o antigo Yu-Gi-Oh!, redesenhado) e Bloody
// Mary. Cada quadro mostra o que o conjunto muda: os três oráculos em cima do
// pano dele, com o verso do baralho ao lado. Tocar num conjunto liberado troca
// na hora (vale no site todo, como sempre valeu); num trancado, abre o que
// falta. A regra de quem pode usar não mudou e é conferida no banco.

const CardSets: React.FC<{ cardStyle: string; onCardStyle: (style: string) => void; reduced: boolean }> = ({ cardStyle, onCardStyle, reduced }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sets = useCardSets(cardStyle, onCardStyle);
  const [info, setInfo] = useState<CardSetState | null>(null);
  const nameOf = (state: CardSetState) => t(`poker.sets.${state.set.id}.name`);

  // Enquanto o progresso das tags não chega, um conjunto que depende de tag não é
  // dado como trancado (quem tem a tag veria o cadeado piscar): fica esperando.
  const waiting = (state: CardSetState) => sets.loading && !!state.set.tag && !state.active;

  const pick = async (state: CardSetState) => {
    if (state.active || sets.saving || waiting(state)) return;
    if (!state.unlocked) {
      setInfo(state);
      return;
    }
    const ok = await sets.apply(state.set.id);
    if (ok) toast.success(t('poker.sets.applied', { name: nameOf(state) }));
    else toast.error(t('poker.sets.failed'));
  };

  return (
    <section className="pp-sec" aria-labelledby="pp-sets-h">
      <h2 id="pp-sets-h" className="pp-sec-title">{t('poker.sets.title')}</h2>
      <p className="pp-sec-note">{t('poker.sets.note')}</p>
      <ul className="pp-sets">
        {sets.states.map((state) => {
          const looks = setLooks(state.set.id);
          const wait = waiting(state);
          const busy = sets.saving === state.set.id || wait;
          // o conjunto em uso nunca aparece trancado (ex.: a Conta Diretor, ou a tag ainda chegando)
          const locked = !state.unlocked && !state.active && !wait;
          const status = state.active ? t('poker.sets.inUse') : wait ? '' : locked ? t('poker.sets.locked') : t('poker.sets.use');
          const needs = locked
            ? [state.tag && !state.tag.met ? `${state.tag.emoji} ${state.tag.name} ${state.tag.have}/${state.tag.need}` : '', state.needsPremium ? 'Premium' : ''].filter(Boolean).join(', ')
            : '';
          return (
            <li key={state.set.id}>
              <button
                type="button"
                className={`pp-set${state.active ? ' is-on' : ''}${locked ? ' is-locked' : ''}`}
                onClick={() => pick(state)}
                aria-pressed={state.active}
                aria-busy={busy || undefined}
                aria-label={[nameOf(state), status, needs].filter(Boolean).join('. ')}
              >
                <span className="pp-set-stage" style={looks.table.felt}>
                  {looks.table.decor && <span className="pp-set-decor" style={looks.table.decor} />}
                  <span className="pp-set-cards">
                    {ORACLES.map((oracle) => (
                      <img key={oracle.id} src={oracleCardThumb(oracle.id, state.set.style)} alt="" width={240} height={358} loading="lazy" decoding="async" draggable={false} />
                    ))}
                  </span>
                  <CardBack deckId={looks.deck.id} className="pp-set-back" />
                </span>
                <span className="pp-set-foot">
                  <span className="pp-set-name">{nameOf(state)}</span>
                  <span className={`pp-set-state${state.active ? ' is-on' : ''}`}>
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : state.active ? <Check className="w-4 h-4" aria-hidden /> : locked ? <Lock className="w-3.5 h-3.5" aria-hidden /> : null}
                    {status}
                  </span>
                </span>
                {locked && (
                  <span className="pp-set-need">
                    {state.tag && (
                      <span className={state.tag.met ? 'is-met' : ''}>
                        {state.tag.emoji} {state.tag.name} {state.tag.have}/{state.tag.need}
                      </span>
                    )}
                    {state.needsPremium && (
                      <span>
                        <Crown className="w-3.5 h-3.5" aria-hidden /> Premium
                      </span>
                    )}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {info && (
        <Layer onClose={() => setInfo(null)}>
          <Sheet title={nameOf(info)} onClose={() => setInfo(null)} reduced={reduced}>
            <p className="text-[14px] leading-snug" style={{ color: '#ECDCCF' }}>{t(`poker.sets.${info.set.id}.blurb`)}</p>
            <p className="mt-3 pp-font text-[16px]" style={{ color: '#FFE7A1' }}>{t('poker.sets.howTitle')}</p>
            <ul className="mt-1.5 grid gap-1.5 text-[13.5px] leading-snug" style={{ color: '#ECDCCF' }}>
              {info.tag && (
                <li>
                  {info.tag.met
                    ? t('poker.sets.tagDone', { emoji: info.tag.emoji, tag: info.tag.name })
                    : t('poker.sets.tagNeed', { emoji: info.tag.emoji, tag: info.tag.name, need: info.tag.need, have: info.tag.have, shelf: t(`poker.sets.${info.set.id}.shelf`) })}
                </li>
              )}
              {info.set.premium && <li>{info.needsPremium ? t('poker.sets.premiumNeed') : t('poker.sets.premiumDone')}</li>}
            </ul>
            {info.needsPremium && !IS_NATIVE_APP && (
              <button type="button" className="pp-ticket is-gold pp-font mt-4" onClick={() => navigate('/premium')}>
                {t('poker.sets.premiumCta')}
              </button>
            )}
          </Sheet>
        </Layer>
      )}
    </section>
  );
};

export default CardSets;
