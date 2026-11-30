import React from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, Loader2, Trash2, User } from 'lucide-react';
import OracleSheet from './OracleSheet';
import { getFrameClass, frameUsesComponent } from '../lib/frames';
import { FlipFrame } from './kitFrames/FlipFrame';
import { NIGHT, MIST } from '../lib/oracleTheme';
import '../styles/pixelUi.css';
import '../styles/pixelSheet.css';

// Editar perfil (30/11/2026): a foto, o nome e a bio numa gaveta só.
//
// Pedido do Bruno: "Os modais de personalizar, bem como editar nome, foto e
// bio, ver tags, e tudo que pode ser acessado pelo cabeçalho adapte ao novo
// modal e se possível deixe mais pratico e intuitivo."
//
// Até aqui o "Editar perfil" transformava o próprio cabeçalho num formulário:
// o nome e a bio viravam campos no lugar deles e os botões de baixo trocavam
// por Salvar/Cancelar, com a foto ao lado. Agora o cabeçalho fica como está e
// a edição abre aqui (o botão "Editar perfil" ou um toque na foto): a foto em
// cima, com trocar e remover; depois o nome e a bio; Salvar no pé.
//
// A gaveta só desenha. Quem guarda o que foi digitado, envia a foto e grava é
// a página do Perfil (pages/Profile.tsx), com as mesmas regras de antes. A
// foto continua valendo na hora em que é escolhida, sem esperar o Salvar.

interface EditProfileSheetProps {
  open: boolean;
  onClose: () => void;
  username: string;
  onUsername: (value: string) => void;
  bio: string;
  onBio: (value: string) => void;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  isPremium: boolean;
  // uma foto está subindo (ou sendo removida)
  uploading: boolean;
  saving: boolean;
  onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAvatar: () => void;
  onSave: () => void;
}

const BIO_MAX = 160;

const EditProfileSheet: React.FC<EditProfileSheetProps> = ({
  open,
  onClose,
  username,
  onUsername,
  bio,
  onBio,
  avatarUrl,
  avatarFrame,
  isPremium,
  uploading,
  saving,
  onAvatarChange,
  onRemoveAvatar,
  onSave,
}) => {
  const { t } = useTranslation();
  const rawFrame = getFrameClass(avatarFrame || undefined, isPremium);
  const frameClass = !rawFrame || rawFrame === 'ring-0' ? 'ring-2 ring-white/15' : rawFrame;
  const busy = uploading || saving;

  return (
    <OracleSheet
      open={open}
      onClose={onClose}
      title={t('profile.editProfile')}
      size="md"
      skin="pixel"
      // Salvando ou enviando a foto, o Esc e o voltar não fecham no meio.
      escapeEnabled={!busy}
      bodyClassName="px-5 sm:px-7 py-5"
      footer={
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="px-btn px-btn--quiet">
            {t('common.cancel')}
          </button>
          <button type="button" onClick={onSave} disabled={busy} className="px-btn px-btn--primary" aria-busy={saving || undefined}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            {t('profile.saveChanges')}
          </button>
        </div>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSave();
        }}
      >
        {/* A foto */}
        <div className="flex items-center gap-4">
          <span className="relative shrink-0">
            {!uploading && avatarUrl && avatarFrame && frameUsesComponent(avatarFrame, isPremium) ? (
              <FlipFrame frameId={avatarFrame} src={avatarUrl} alt="" size={88} />
            ) : (
              <span className={`block w-[88px] h-[88px] rounded-full overflow-hidden ${frameClass}`} style={{ background: NIGHT }}>
                {uploading ? (
                  <span className="w-full h-full grid place-items-center bg-black/40">
                    <Loader2 className="w-7 h-7 text-white animate-spin" aria-hidden />
                  </span>
                ) : avatarUrl ? (
                  <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="w-full h-full grid place-items-center" style={{ color: MIST }}>
                    <User className="w-9 h-9" aria-hidden />
                  </span>
                )}
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-2">
              {/* O campo de arquivo fica dentro do rótulo: o toque abre a
                  galeria e o foco do teclado cai no rótulo (focus-within). */}
              <label className={`px-btn px-btn--sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-fuchsia-300 ${uploading ? 'pointer-events-none opacity-55' : ''}`}>
                <input type="file" accept="image/gif,image/webp,image/png,image/jpeg,image/jpg" className="sr-only" onChange={onAvatarChange} disabled={uploading} />
                <Camera aria-hidden />
                {t('profile.changePhoto')}
              </label>
              {avatarUrl && (
                <button type="button" onClick={onRemoveAvatar} disabled={uploading} className="px-btn px-btn--sm px-btn--danger">
                  <Trash2 aria-hidden />
                  {t('profile.removePhoto')}
                </button>
              )}
            </div>
            <p className="mt-2 text-xs leading-snug" style={{ color: MIST }}>
              {t('profile.photoHint')}
            </p>
          </div>
        </div>

        <div className="px-perf" aria-hidden />

        <label className="block">
          <span className="px-label">{t('profile.usernameLabel')}</span>
          <span className="relative block">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MIST }} aria-hidden>
              @
            </span>
            <input
              type="text"
              value={username}
              onChange={(e) => onUsername(e.target.value)}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="px-field"
              style={{ paddingLeft: 34 }}
            />
          </span>
          <span className="block mt-1.5 text-xs" style={{ color: MIST }}>
            {t('profile.usernameHint')}
          </span>
        </label>

        <label className="block">
          <span className="px-label">{t('profile.bioLabel')}</span>
          <textarea value={bio} onChange={(e) => onBio(e.target.value)} maxLength={BIO_MAX} rows={3} placeholder={t('profile.bioPlaceholder')} className="px-field resize-none" />
          <span className="block mt-1.5 text-xs text-right tabular-nums" style={{ color: MIST }}>
            {bio.length}/{BIO_MAX}
          </span>
        </label>
        {/* para o Enter no campo do nome salvar */}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>
          {t('profile.saveChanges')}
        </button>
      </form>
    </OracleSheet>
  );
};

export default EditProfileSheet;
