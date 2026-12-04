import React from 'react';
import { useTranslation } from 'react-i18next';
import { Theater, X } from 'lucide-react';
import { FOCUS_RING, INK, MIST, PAPER, PIXEL, VELVET, NIGHT } from '../../lib/oracleTheme';
import type { AcervoOccasion } from '../../lib/mesa/types';
import { OCCASION_ICON } from './occasions';
import { mixHex } from './mentorArt';

// As ocasiões do Acervo (09/11/2026), pedido do Bruno: das ocasiões da Mesa
// ("Com a galera", "Só eu e a chuva", "Com quem eu amo"…) ele gostou; elas
// filtram a grade. Tocar numa ficha mostra os títulos do oráculo da vez que
// combinam com a ocasião, em todos os humores; tocar de novo tira o filtro. A
// lista vem do banco (mesa_occasions, com a da época quando o evento está no
// ar); enquanto ela não chega, as 12 fixas aparecem na hora.
//
// 13/11/2026: as fichas saíram da fileira que rolava de lado e moram num
// painel que abre pelo botão da décima casa das letras (MoodPicker), pedido do
// Bruno: "No espaço vazio que teria a décima categoria, adicione um botão que
// deve conter todos os 'só eu e a chuva', 'Em família' etc." No painel, as
// fichas quebram em linhas e vêm em grupos (com quem, quanto tempo, pra
// sentir, da época), na ordem do banco.
//
// 04/12/2026, pedido do Bruno: "Melhore o design do modal dentro da biblioteca
// que tem categorias alternativas as prateleiras, e remova uma das categorias
// 'Pra Sentir' dela".
//   • O grupo "Pra sentir" saiu do painel: chorar, rir, levar susto e o nó na
//     cabeça repetiam as prateleiras (as runas). As ocasiões continuam no banco
//     e os links antigos (?ocasiao=chorar) continuam abrindo; se uma delas
//     estiver ligada, só a ficha dela aparece, para dar como desligá-la.
//   • O painel virou um quadro da biblioteca, na mesma língua das runas: a
//     moldura com os cantos cortados, o nome em pixel com o ícone da sala de
//     cinema e o X para fechar; cada ocasião é uma ficha de pedra (o ícone num
//     encaixe à esquerda, o nome à direita), em colunas alinhadas (4 no
//     computador, 2 no celular), e o nome do grupo à esquerda no computador.
//     A ficha da época leva a cor do evento.

const GROUPS = ['who', 'time', 'feel', 'season'] as const;
// Os grupos que não aparecem mais (a não ser com uma ocasião dele ligada).
const HIDDEN = new Set<string>(['feel']);
// A cor da ficha da época (a mesma do evento na casa dos mentores).
const SEASON_TINT: Record<string, string> = { christmas: '#F5C451', halloween: '#FF8A3D' };

// Os cantos cortados das runas (MoodPicker): o corte fica nas camadas, e não
// no botão, para o anel de foco do teclado não ser cortado junto.
const cut = (n: number) =>
  `polygon(${n}px 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, ${n}px 100%, 0 calc(100% - ${n}px), 0 ${n}px)`;

const Layers: React.FC<{ edge: string; face: string; n: number; shade?: boolean }> = ({ edge, face, n, shade }) => (
  <>
    <span aria-hidden className="absolute inset-0 transition-colors duration-150" style={{ background: edge, clipPath: cut(n) }} />
    <span
      aria-hidden
      className="absolute inset-[2px] transition-colors duration-150"
      style={{ background: face, clipPath: cut(n - 1), boxShadow: shade ? 'inset 0 -3px 0 rgba(0,0,0,0.28), inset 0 2px 0 rgba(255,255,255,0.06)' : undefined }}
    />
  </>
);

const Ticket: React.FC<{ occasion: AcervoOccasion; on: boolean; onSelect: (id: string | null) => void }> = ({ occasion, on, onSelect }) => {
  const { t } = useTranslation();
  const Icon = OCCASION_ICON[occasion.id];
  const tint = occasion.grp === 'season' ? SEASON_TINT[occasion.id] ?? '#F5C451' : null;
  const accent = tint ?? PAPER;
  return (
    <button
      type="button"
      data-occasion={occasion.id}
      onClick={() => onSelect(on ? null : occasion.id)}
      aria-pressed={on}
      title={on ? t('acervo.occasionClear') : t(`mesa.occasions.${occasion.id}.name`)}
      className={`group relative flex items-center gap-2.5 w-full h-[52px] min-w-0 pl-[7px] pr-3 rounded-[6px] text-left transition-transform duration-150 ${FOCUS_RING} ${
        on ? '' : 'hover:-translate-y-0.5 motion-reduce:hover:translate-y-0'
      }`}
      style={{ color: on ? INK : PAPER }}
    >
      <Layers edge={on ? PAPER : mixHex(VELVET, accent, tint ? 0.55 : 0.24)} face={on ? PAPER : VELVET} n={6} shade={!on} />
      {/* o encaixe do ícone */}
      <span aria-hidden className="relative grid place-items-center w-[38px] h-[38px] shrink-0">
        <Layers edge={on ? mixHex(PAPER, INK, 0.2) : mixHex(NIGHT, accent, tint ? 0.3 : 0.12)} face={on ? mixHex(PAPER, INK, 0.08) : NIGHT} n={4} />
        {Icon && <Icon className="relative w-[18px] h-[18px]" style={{ color: on ? INK : tint ?? MIST }} />}
      </span>
      <span className="relative flex-1 min-w-0 text-[13px] sm:text-sm font-medium leading-tight line-clamp-2">{t(`mesa.occasions.${occasion.id}.short`)}</span>
      {on && <X className="relative w-4 h-4 shrink-0 opacity-70" aria-hidden />}
    </button>
  );
};

interface OccasionPanelProps {
  id: string;
  occasions: AcervoOccasion[];
  active: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}

const OccasionPanel: React.FC<OccasionPanelProps> = ({ id, occasions, active, onSelect, onClose }) => {
  const { t } = useTranslation();
  // Grupo que o site não conhece (novo no banco) vai para o fim, sem título.
  const known = new Set<string>(GROUPS);
  // Do grupo escondido, só a ficha ligada (para dar como desligá-la).
  const groups: { key: string; items: AcervoOccasion[] }[] = [
    ...GROUPS.map((g) => ({ key: g as string, items: occasions.filter((o) => o.grp === g && (!HIDDEN.has(g) || o.id === active)) })),
    { key: 'other', items: occasions.filter((o) => !known.has(o.grp)) },
  ].filter((g) => g.items.length > 0);

  return (
    <div id={id} role="group" aria-label={t('acervo.occasionsLabel')} className="relative" data-occasions-panel>
      {/* a moldura do quadro */}
      <Layers edge={mixHex(VELVET, PAPER, 0.2)} face={mixHex(NIGHT, VELVET, 0.6)} n={10} />
      <div className="relative px-3 pt-2.5 pb-3.5 sm:px-5 sm:pt-3 sm:pb-5">
        <div className="flex items-center gap-2 h-10">
          <Theater className="w-[18px] h-[18px] shrink-0" style={{ color: PAPER }} aria-hidden />
          <h3 style={{ ...PIXEL, color: PAPER }} className="text-[17px] sm:text-[19px] leading-none">
            {t('acervo.occasionsLabel')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            title={t('common.close')}
            className={`ml-auto -mr-1.5 grid place-items-center w-10 h-10 rounded-full transition-colors hover:bg-white/[0.07] ${FOCUS_RING}`}
            style={{ color: MIST }}
            data-occasions-close
          >
            <X className="w-[18px] h-[18px]" aria-hidden />
          </button>
        </div>
        {/* a régua pontilhada, como os separadores das prateleiras */}
        <div aria-hidden className="mt-1.5 mb-3 sm:mb-4 h-[2px]" style={{ backgroundImage: `linear-gradient(90deg, ${mixHex(VELVET, PAPER, 0.28)} 50%, transparent 50%)`, backgroundSize: '8px 2px' }} />
        <div className="flex flex-col gap-3.5 sm:gap-4">
          {groups.map((group) => (
            <div key={group.key} className="sm:grid sm:grid-cols-[132px_minmax(0,1fr)] sm:items-start sm:gap-4" data-occasion-group={group.key}>
              {group.key !== 'other' ? (
                <p style={{ ...PIXEL, color: MIST }} className="mb-2 sm:mb-0 sm:h-[52px] flex items-center gap-1.5 text-[13px] leading-none">
                  <span aria-hidden className="text-[9px]" style={{ color: group.key === 'season' ? '#F5C451' : mixHex(MIST, VELVET, 0.35) }}>
                    ◆
                  </span>
                  {t(`acervo.occasionGroups.${group.key}`)}
                </p>
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {group.items.map((occasion) => (
                  <Ticket key={occasion.id} occasion={occasion} on={occasion.id === active} onSelect={onSelect} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default OccasionPanel;
