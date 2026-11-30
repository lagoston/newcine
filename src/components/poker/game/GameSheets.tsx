import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { PokerHome } from '../../../lib/poker/client/apiTypes';
import { setPokerSettings, SPEEDS, usePokerSettings, type PokerSettingsLocal } from '../../../lib/poker/client/settings';
import { BLEFE_ROUTES } from '../jackpot/pokerMeta';
import HandRanking from '../cards/HandRanking';
import { Sheet } from '../table/Overlays';
import Layer from './PpLayer';
import '../../../styles/poker.css';

// As folhas da tela título do Pôster Poker (03/11/2026): Configurações (velocidade,
// falas, sons, vibração) e Como jogar (as 3 mãos de treino que já existiam e o
// ranking das mãos).
// 30/11/2026: a escolha do baralho e da mesa saiu daqui. Pedido do Bruno: "Esses
// versos de cartas e mesa de poker, exclua os atuais"; quem muda a mesa e o verso
// agora é o conjunto de cartas dos oráculos, escolhido na Coleção.

// As folhas ficam no body, por cima da barra do celular (PpLayer, 03/11/2026, fase 3).

export const SettingsSheet: React.FC<{ home?: PokerHome; reduced: boolean; onClose: () => void }> = ({ reduced, onClose }) => {
  const { t } = useTranslation();
  const settings = usePokerSettings();
  const sw = (key: keyof PokerSettingsLocal, label: string, hint?: string) => (
    <div className="pk-row">
      <span className="min-w-0">
        <span className="block text-[14.5px]">{label}</span>
        {hint && <span className="block text-[12px]" style={{ color: '#B9B1D3' }}>{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={!!settings[key]}
        aria-label={label}
        className="pk-switch"
        onClick={() => setPokerSettings({ [key]: !settings[key] } as Partial<PokerSettingsLocal>)}
      />
    </div>
  );

  return (
    <Layer onClose={onClose}>
      <Sheet title={t('poker.game.settings')} onClose={onClose} reduced={reduced}>
        <div className="pk-row pk-row-stack">
          <span className="text-[14.5px]">{t('poker.settings.speed')}</span>
          <span className="pk-seg pk-seg-full" role="group" aria-label={t('poker.settings.speed')}>
            {SPEEDS.map((k) => (
              <button key={k} type="button" aria-pressed={settings.speed === k} onClick={() => setPokerSettings({ speed: k })}>
                {t(`poker.settings.${k}`)}
              </button>
            ))}
          </span>
          <span className="text-[12px]" style={{ color: '#B9B1D3' }}>{t(`poker.game.speedHint.${settings.speed}`)}</span>
        </div>
        <div className="pk-row pk-row-stack">
          <span className="text-[14.5px]">{t('poker.settings.talk')}</span>
          <span className="pk-seg pk-seg-full" role="group" aria-label={t('poker.settings.talk')}>
            {(['all', 'important', 'none'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={settings.talk === k} onClick={() => setPokerSettings({ talk: k })}>
                {t(`poker.settings.talk${k === 'all' ? 'All' : k === 'important' ? 'Important' : 'None'}`)}
              </button>
            ))}
          </span>
        </div>
        {sw('effects', t('poker.game.sounds'))}
        {sw('voices', t('poker.settings.voices'))}
        {sw('vibration', t('poker.settings.vibration'))}
        {sw('thermo', t('poker.settings.thermo'))}
        {sw('fourColor', t('poker.settings.fourColor'))}
        {sw('bigCards', t('poker.settings.bigCards'))}
        {sw('leftHanded', t('poker.settings.leftHanded'))}

        <p className="mt-4 text-[12.5px]" style={{ color: '#B9B1D3' }}>{t('poker.game.settingsNote')}</p>
      </Sheet>
    </Layer>
  );
};

export const HowToSheet: React.FC<{ reduced: boolean; onClose: () => void }> = ({ reduced, onClose }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Layer onClose={onClose}>
      <Sheet title={t('poker.lobby.howTo')} onClose={onClose} reduced={reduced}>
        <p className="text-[14px] mb-2" style={{ color: '#D9D2EA' }}>{t('poker.game.howToBody')}</p>
        <p className="text-[14px] mb-3" style={{ color: '#D9D2EA' }}>{t('poker.game.howToModes')}</p>
        <button type="button" className="pk-cta-paper mb-4" onClick={() => navigate(BLEFE_ROUTES.training)}>
          {t('poker.lobby.teachMe')}
        </button>
        <HandRanking />
      </Sheet>
    </Layer>
  );
};
