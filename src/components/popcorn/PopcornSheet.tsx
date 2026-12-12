import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OracleSheet from '../OracleSheet';
import { useAuth } from '../../lib/auth';
import { overlays } from '../../overlays';
import { PopcornError, fetchPopcorn, gameOf, popcornChanged, type PopGame, type PopcornState, type PopTab } from '../../lib/popcorn';
import { popCopy } from './copy';
import { Bag, Bait, Chip } from './art';
import { Btn, type TabProps } from './ui';
import MachineTab from './MachineTab';
import ShopTab from './ShopTab';
import TankTab from './TankTab';
import LakeTab from './LakeTab';
import GuideView from './GuideView';
import CityPicker from './CityPicker';
import '../../styles/pixelSheet.css';
import '../../styles/popcorn.css';

// Os modais da Pipoqueira e do Aquário (11/12/2026): o jogo novo do estúdio.
//
// Pedido do Bruno (10/12/2026, 20h07): "Vamos fazer a maior implantação dos
// últimos tempos [...] Modal pipoqueira, quando ela for adicionada ao estudo,
// terá um timer no estilo colheita feliz, a cada 24 horas ela vai dar um
// saquinho de pipocas."
//
// E, com a primeira versão já montada (10/12/2026, 21h08): "Popcorn e aquário
// devem ser modais separados". São DOIS modais, com a mesma casca:
//
//   A Pipoqueira (abre pela pipoqueira ou pelo robô do estúdio)
//   • Pipoqueira: a bandeja (um saquinho a cada 24 h, 12 h com o robô), as
//     três missões do dia que adiantam o relógio e o robô de quem traz um amigo;
//   • Banca da Cobra: onde pipoca vira o aquário (30), o kit dele (60), o
//     Guia de Pesca (5), fichas comuns do Jackpot (3 cada) e os enfeites.
//     12/12/2026: a Casinha do pântano ("fora de serviço") saiu e entrou a
//     canoa (20), que abre a Trilha do Brejo (outro modal, a camada `trilha`),
//     com a prateleira da Trilha (o dado avulso e os itens comuns). Pedido do
//     Bruno (11/12/2026, 22h49): "A estufa sai da loja e entra uma canoa
//     amarrada num cais com lanterna". O kit do pântano segue fechado.
//
//   O Aquário (abre pelo aquário do estúdio; é o minijogo desse móvel)
//   • Aquário: os peixes de verdade, limpar o vidro (a cada 24 h, rende uma
//     isca) e dar comida (toda semana, senão a vida cai);
//   • Lago: o boletim do tempo e as nove regiões. Uma isca, uma região; no
//     fim as outras mostram o que escondiam.
//
// Quem pede uma aba do outro modal (o aquário vazio manda à banca; a banca
// abre o aquário) fecha este e abre aquele.
//
// Todas as regras e os sorteios são do banco (lib/popcorn.ts). Este arquivo é
// a casca: carrega o estado, guarda a aba e a bolsa (pipocas, iscas, fichas).

const TABS: Record<PopGame, PopTab[]> = { popcorn: ['machine', 'shop'], aquarium: ['tank', 'lake'] };

const PopcornSheet: React.FC<{ open: boolean; onClose: () => void; initialTab?: PopTab }> = ({ open, onClose, initialTab }) => {
  const { i18n } = useTranslation();
  const isPt = !!i18n.language?.startsWith('pt');
  const c = popCopy(i18n.language);
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const [state, setState] = useState<PopcornState | null>(null);
  const [failed, setFailed] = useState(false);
  // qual dos dois modais este é (não muda enquanto ele vive)
  const [game] = useState<PopGame>(() => gameOf(initialTab));
  const [tab, setTab] = useState<PopTab>(initialTab ?? 'machine');
  // 11/12/2026: o Guia de Pesca e a Passagem (a escolha da cidade) abrem por
  // cima da aba (o guia nos dois modais; a passagem, da Banca da Cobra)
  const [over, setOver] = useState<'guide' | 'travel' | null>(null);
  const guide = over !== null;
  const openGuide = useCallback(() => setOver('guide'), []);
  const openTravel = useCallback(() => setOver('travel'), []);
  // a diferença entre o relógio do banco e o do aparelho
  const skew = useRef(0);
  // o que mudou e a sala (ou o saldo de fichas) precisa saber ao fechar
  const dirty = useRef({ studio: false, chips: false });

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const stamp = useRef('');
  const take = useCallback((next: PopcornState) => {
    // só uma resposta nova do banco acerta o relógio (um estado remendado aqui repete o `now` antigo)
    if (next.now !== stamp.current) {
      stamp.current = next.now;
      skew.current = Date.parse(next.now) - Date.now();
    }
    setState(next);
  }, []);
  const apply = useCallback<TabProps['apply']>(
    (next, changed) => {
      take(next);
      if (changed?.studio) dirty.current.studio = true;
      if (changed?.chips) {
        dirty.current.chips = true;
        // o saldo do Jackpot aparece em outros lugares da tela: avisa já
        popcornChanged(true);
      }
    },
    [take],
  );
  const reload = useCallback(() => {
    setFailed(false);
    fetchPopcorn()
      .then(take)
      .catch((error) => {
        // o jogo não está aberto para esta pessoa: o modal sai
        if (error instanceof PopcornError && error.code === 'closed') {
          onCloseRef.current();
          return;
        }
        console.error('Pipoqueira:', error);
        setFailed(true);
      });
  }, [take]);
  const clock = useCallback(() => Date.now() + skew.current, []);

  useEffect(() => {
    if (open) reload();
  }, [open, reload]);
  // ao fechar: a sala se redesenha com o que mudou (o aquário, os peixes, o número de saquinhos)
  useEffect(() => {
    if (open || !dirty.current.studio) return;
    dirty.current.studio = false;
    popcornChanged(false);
  }, [open]);

  // uma aba daqui troca; uma do outro modal fecha este e abre aquele
  const go = useCallback(
    (next: PopTab) => {
      setOver(null);
      if (gameOf(next) === game) {
        setTab(next);
        return;
      }
      onClose();
      overlays.open('popcorn', { tab: next });
    },
    [game, onClose],
  );

  // 12/12/2026: a canoa da banca abre a Trilha do Brejo (fecha este modal e abre aquele, como `go`)
  const openTrail = useCallback(() => {
    setOver(null);
    onClose();
    overlays.open('trilha', {});
  }, [onClose]);

  const tank = state?.tank ?? null;
  const props: TabProps | null = state && userId ? { c, isPt, state, userId, clock, apply, reload, go, openGuide, openTravel, openTrail } : null;

  return (
    <OracleSheet open={open} onClose={onClose} title={c.titles[game]} size="lg" skin="pixel" bodyClassName={`pop-root pop-root--${game}`} contentKey={over ?? tab}>
      <div className="pop-top">
        <div className="pop-tabs" role="tablist" aria-label={c.titles[game]}>
          {TABS[game].map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id && !guide} className={`pop-tab pop-tab--${id} ${tab === id && !guide ? 'is-on' : ''}`} onClick={() => go(id)}>
              {c.tabs[id]}
              {id === 'machine' && state && state.ready > 0 && tab !== 'machine' ? <i className="pop-dot" aria-hidden /> : null}
              {id === 'lake' && tank && (tank.bait > 0 || tank.pending) && tab !== 'lake' ? <i className="pop-dot" aria-hidden /> : null}
            </button>
          ))}
        </div>
        {/* 11/12/2026 (Bruno: "Remova os símbolos de pipoca e fichas do modal de
            pesca, essas 'moedas' nem podem ser utilizados lá"): no Aquário, a
            barra mostra a isca, que é o que se gasta no lago. À tarde (Bruno:
            "Volte a aparecer o contador de fichas no topo, afinal varias coisas
            do modal envolvem fichas. O contador de pipocas continua removido"):
            as fichas voltaram (a venda, o peixe morto e o tubarão dão ficha). */}
        {state && game === 'popcorn' ? (
          <div className="pop-purse" aria-live="polite">
            <span className="pop-purse-item" title={c.popcorn}>
              <Bag /> <b>{state.popcorn}</b> <span className="sr-only">{c.popcorn}</span>
            </span>
            <span className="pop-purse-item pop-purse-chips">
              {(['common', 'special', 'legend'] as const).map((kind) => (
                <span key={kind} title={c.chip[kind]}>
                  <Chip kind={kind} /> <b>{state.chips[kind]}</b> <span className="sr-only">{c.chip[kind]}</span>
                </span>
              ))}
            </span>
          </div>
        ) : state ? (
          <div className="pop-purse" aria-live="polite">
            {tank ? (
              <span className="pop-purse-item" title={c.bait}>
                <Bait /> <b>{tank.bait}</b> <span className="sr-only">{c.bait}</span>
              </span>
            ) : null}
            <span className="pop-purse-item pop-purse-chips">
              {(['common', 'special', 'legend'] as const).map((kind) => (
                <span key={kind} title={c.chip[kind]}>
                  <Chip kind={kind} /> <b>{state.chips[kind]}</b> <span className="sr-only">{c.chip[kind]}</span>
                </span>
              ))}
            </span>
          </div>
        ) : null}
      </div>

      {props && over === 'guide' ? (
        <GuideView c={c} isPt={isPt} onBack={() => setOver(null)} />
      ) : props && over === 'travel' ? (
        // a viagem comprada na banca: depois dela, o lago da cidade nova
        <CityPicker c={c} isPt={isPt} apply={apply} onBack={() => setOver(null)} onDone={() => go('lake')} />
      ) : props ? (
        <div className="pop-tabpanel" role="tabpanel" key={tab}>
          {tab === 'machine' ? <MachineTab {...props} /> : tab === 'shop' ? <ShopTab {...props} /> : tab === 'tank' ? <TankTab {...props} /> : <LakeTab {...props} />}
        </div>
      ) : failed ? (
        <div className="pop-empty">
          <p>{c.failed}</p>
          <Btn tone="butter" onClick={reload}>
            {c.retry}
          </Btn>
        </div>
      ) : (
        <div className="pop-empty" role="status">
          <Bag scale={4} className="pop-loading" />
          <p>{c.loading}</p>
        </div>
      )}
    </OracleSheet>
  );
};

export default PopcornSheet;
