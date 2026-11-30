import React from 'react';
import { MessageSquare, Plus, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../../styles/pixelUi.css';
import '../../styles/ratingSheet.css';

// Rodapé fixo: adicionar à biblioteca / já na biblioteca, e resenhas.
// 30/11/2026: botões no traço de pixel (pedido do Bruno: "'Adicionar a
// biblioteca' e seu interior"; o interior é a gaveta da nota,
// components/RatingSliderSheet.tsx).

interface TitleFooterProps {
  isInLibrary: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onReviews: () => void;
}

const TitleFooter: React.FC<TitleFooterProps> = ({ isInLibrary, onAdd, onRemove, onReviews }) => {
  const { t } = useTranslation();

  return (
    <div
      className="shrink-0 flex gap-2.5 px-5 sm:px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.07]"
      style={{ background: 'rgba(18,13,34,0.97)' }}
    >
      {!isInLibrary ? (
        <button onClick={onAdd} className="px-btn px-btn--primary flex-1" style={{ minHeight: 48 }}>
          <Plus aria-hidden />
          {t('library.addToLibrary')}
        </button>
      ) : (
        <button
          onClick={onRemove}
          aria-label={`${t('movies.inLibrary')} — ${t('movieModal.tapToRemove')}`}
          title={t('movieModal.tapToRemove')}
          className="px-btn rs-in-library flex-1"
          style={{ minHeight: 48 }}
        >
          <Check aria-hidden />
          {t('movies.inLibrary')}
        </button>
      )}
      <button onClick={onReviews} title={t('reviews.title')} className="px-btn w-12 sm:w-auto !px-0 sm:!px-4" style={{ minHeight: 48 }}>
        <MessageSquare aria-hidden />
        <span className="sr-only sm:not-sr-only">{t('reviews.title')}</span>
      </button>
    </div>
  );
};

export default React.memo(TitleFooter);
