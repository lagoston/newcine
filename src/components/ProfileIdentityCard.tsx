import React from 'react';
import { useTranslation } from 'react-i18next';
import { User, Crown, Loader2, Plus } from 'lucide-react';
import { getFrameClass, frameUsesComponent } from '../lib/frames';
import { FlipFrame } from './kitFrames/FlipFrame';
import { getBannerClass, getBannerTone } from '../lib/banners';
import { BannerFx } from './BannerFx';
import { LiveBanner, LiveBannerAmbient } from './liveBanners/LiveBanner';
import { getTextEffectNameClass, getTextEffectSecondaryClass } from '../lib/textEffects';
import { NIGHT, MIST, PIXEL, tagCategoryStyle, withAlpha } from '../lib/oracleTheme';
import { formatWatchTime } from '../lib/profileStats';
import { useCountUp } from './profile/observatoryKit';
import type { SeasonalEventId } from '../lib/seasonalEvents';
import { AvatarSeasonalAccessory, ProfileSeasonalScene, SeasonalCountdown } from './seasonal/SeasonalDecor';
import '../styles/pixelUi.css';
import '../styles/profileCard.css';

// Cartão de identidade de um perfil — o mesmo no seu Perfil e no perfil
// de outra pessoa (Comunidade). Mostra banner, moldura, efeito de texto,
// tag ativa, bio, os números e a data de entrada; quem usa decide as ações
// (o trilho no pé) e o que fica no canto (configurações, por exemplo).
// No perfil de outra pessoa, a faixa da Conexão (13/10/2026) entra logo
// abaixo da bio (slot `connection`).
//
// 30/11/2026, a carteirinha em pixel. Pedido do Bruno: "O cabeçalho do perfil
// de usuário, principalmente na versão desktop onde todos os elementos
// praticamente estão para a esquerda e amontoados, deveriam estar melhores
// distribuidos, com as devidas separações e o design muito bem aplicado, porém
// respeitando os elementos que ja temos, as bordas e banners precisam se
// adaptar ao novo modelo." O que mudou:
//   • o BANNER virou a capa: uma faixa de ponta a ponta no alto do cartão (como
//     já era nos cartões da Comunidade). Antes ele era o fundo do cartão todo,
//     e o nome, a bio e os botões ficavam em cima do desenho dele. A cor do
//     banner (lib/banners.ts: o contorno e o tom escuro) veste o fio e o fundo
//     do resto do cartão;
//   • a FOTO, com a moldura da pessoa, sobe metade sobre a capa. A moldura
//     continua redonda, do mesmo tamanho (120 px), e é o único contorno da
//     foto (o encaixe em degrau que havia em volta saiu no mesmo dia, a pedido
//     do Bruno: "remova a borda extra pixelada");
//   • no computador são três colunas: a foto, quem é a pessoa (nome, tag, bio)
//     e, à direita, o canhoto dos números, separado por um picote. Os dois
//     números que moravam numa faixa à parte logo abaixo (títulos avaliados e
//     tempo assistindo, o antigo profile/TasteHud) vieram para o canhoto, ao
//     lado dos amigos e de desde quando a pessoa está aqui;
//   • as ações ficam num trilho no pé do cartão.
// O desenho (cantos em degrau, fio de 2 px, placas, picote) mora em
// styles/profileCard.css; os botões, em styles/pixelUi.css.

// Botões dos cartões de perfil (e das gavetas da Conexão), no traço de pixel.
export const PROFILE_GHOST_BUTTON = 'px-btn';
// Ação principal.
export const PROFILE_PRIMARY_BUTTON = 'px-btn px-btn--primary';

export interface ProfileActiveTag {
  emoji: string;
  name: string;
  category: string;
}

interface ProfileIdentityCardProps {
  username: string;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  banner?: string | null;
  textEffect?: string | null;
  isPremium: boolean;
  // Resenhas reais do DONO do perfil — decidem se o efeito de texto dele
  // está desbloqueado.
  realReviewCount?: number;
  activeTag?: ProfileActiveTag | null;
  bio?: string | null;
  friendsCount: number;
  joinedAt?: string | null;
  onFriendsClick?: () => void;
  // Os dois números do canhoto (títulos avaliados e minutos assistidos). Sem
  // eles, o canhoto mostra só os amigos e a data de entrada.
  stats?: { ratedCount: number; watchMinutes: number } | null;
  // Canto de cima da capa, à direita (ex.: engrenagem de configurações).
  topRight?: React.ReactNode;
  // Enviando uma foto nova: mostra um carregando no lugar do avatar.
  avatarBusy?: boolean;
  // No próprio perfil: tocar na foto abre o Editar perfil e tocar na tag abre
  // as Tags (sem tag, aparece o convite). 02/12/2026: a foto não tem mais o
  // selo roxo da câmera (pedido do Bruno: "remova o símbolo roxo de máquina
  // fotográfica colado ao avatar para trocar a foto, afinal já temos a troca
  // possível através de editar perfil"); o toque na foto continua como atalho.
  onAvatarClick?: () => void;
  onTagClick?: () => void;
  // Quando presente, entra no lugar do nome/tag/bio e o canhoto some (a página
  // do Premium monta a vitrine dela assim).
  editor?: React.ReactNode;
  actions?: React.ReactNode;
  // Faixa da Conexão com quem está vendo (só no perfil de outra pessoa).
  connection?: React.ReactNode;
  // Perfil decorado de Halloween ou Natal (dono usando 🎃 Headless Horseman ou
  // 🎅 Ho Ho Ho). Quem calcula é useTagDecoration.
  seasonalDecoration?: SeasonalEventId | null;
  // O dono do perfil (03/12/2026): os banners vivos dos kits Aquário e Pântano
  // Encantado leem o estado dele (os peixes, o sapo coroado). Sem ele, a cena
  // fica só de enfeite.
  ownerId?: string | null;
}

// Um número do canhoto, subindo até o valor quando entra na tela.
const CountUp: React.FC<{ value: number; format: (n: number) => string }> = ({ value, format }) => {
  const count = useCountUp(value);
  return (
    <span ref={count.ref as React.Ref<HTMLSpanElement>} className="idc-plate-n" style={PIXEL}>
      {format(Math.round(count.value))}
    </span>
  );
};

const ProfileIdentityCard: React.FC<ProfileIdentityCardProps> = ({
  username,
  avatarUrl,
  avatarFrame,
  banner,
  textEffect,
  isPremium,
  realReviewCount = 0,
  activeTag = null,
  bio = null,
  friendsCount,
  joinedAt = null,
  onFriendsClick,
  stats = null,
  topRight,
  avatarBusy = false,
  onAvatarClick,
  onTagClick,
  editor,
  actions,
  connection,
  seasonalDecoration = null,
  ownerId = null,
}) => {
  const { t, i18n } = useTranslation();

  const bannerClass = getBannerClass(banner || undefined, isPremium);
  // A cor do banner no resto do cartão: o contorno dele no fio e o tom escuro
  // no fundo (a mesma regra dos cartões da Comunidade e dos blocos da página).
  const tone = getBannerTone(banner, isPremium);
  const nameEffectClass = getTextEffectNameClass(textEffect || undefined, isPremium, realReviewCount);
  const secondaryEffectClass = getTextEffectSecondaryClass(textEffect || undefined, isPremium, realReviewCount);
  // Efeitos com fonte própria (Typewriter) mantêm a fonte deles; os demais
  // usam a Pixelify, como todo título do site.
  const nameStyle = nameEffectClass.includes('font-[') ? undefined : PIXEL;
  const rawFrameClass = getFrameClass(avatarFrame || undefined, isPremium);
  const frameClass = !rawFrameClass || rawFrameClass === 'ring-0' ? 'ring-2 ring-white/15' : rawFrameClass;
  // "nov 2025": o mês curto, sem ponto e sem o "de" (cabe na placa).
  const joined = joinedAt ? new Date(joinedAt) : null;
  const joinedLabel =
    joined && !Number.isNaN(joined.getTime()) ? `${joined.toLocaleDateString(i18n.language, { month: 'short' }).replace('.', '')} ${joined.getFullYear()}` : null;

  const avatar = (
    <>
      {!avatarBusy && avatarUrl && avatarFrame && frameUsesComponent(avatarFrame, isPremium) ? (
        <FlipFrame frameId={avatarFrame} src={avatarUrl} alt={username} size={120} ownerId={ownerId} />
      ) : (
        <div className={`w-[120px] h-[120px] rounded-full overflow-hidden ${frameClass}`} style={{ background: NIGHT }}>
          {avatarBusy ? (
            <div className="w-full h-full grid place-items-center bg-black/40">
              <Loader2 className="w-8 h-8 text-white animate-spin" aria-hidden />
            </div>
          ) : avatarUrl ? (
            <img src={avatarUrl} alt={username} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full grid place-items-center" style={{ color: MIST }}>
              <User className="w-12 h-12" aria-hidden />
            </div>
          )}
        </div>
      )}
      {seasonalDecoration && !avatarBusy && <AvatarSeasonalAccessory eventId={seasonalDecoration} size={120} />}
    </>
  );

  const tagPill = activeTag ? (
    <>
      <span aria-hidden>{activeTag.emoji}</span>
      {activeTag.name}
    </>
  ) : null;

  const plates: React.ReactNode[] = [];
  if (!editor) {
    if (stats) {
      plates.push(
        <li key="rated">
          <div className="idc-plate">
            <CountUp value={stats.ratedCount} format={(n) => n.toLocaleString(i18n.language)} />
            <span className="idc-plate-l">{t('profile.observatory.rated')}</span>
          </div>
        </li>,
        <li key="time">
          <div className="idc-plate">
            <CountUp value={stats.watchMinutes} format={formatWatchTime} />
            <span className="idc-plate-l">{t('profile.observatory.watching')}</span>
          </div>
        </li>,
      );
    }
    const friends = (
      <>
        <span className="idc-plate-n" style={PIXEL}>
          {friendsCount.toLocaleString(i18n.language)}
        </span>
        <span className="idc-plate-l">{t('profile.friendsLabel', { defaultValue: 'Amigos' })}</span>
      </>
    );
    plates.push(
      <li key="friends">
        {onFriendsClick ? (
          <button type="button" onClick={onFriendsClick} className="idc-plate" title={t('profile.friendsOpen')}>
            {friends}
          </button>
        ) : (
          <div className="idc-plate">{friends}</div>
        )}
      </li>,
    );
    if (joinedLabel) {
      plates.push(
        <li key="since">
          <div className="idc-plate">
            <span className="idc-plate-n" style={PIXEL}>
              {joinedLabel}
            </span>
            <span className="idc-plate-l">{t('profile.sinceLabel')}</span>
          </div>
        </li>,
      );
    }
  }

  const cardStyle = {
    ...(tone ? { '--idc-line': withAlpha(tone.accent, 0.5), '--idc-fill': tone.surface } : null),
    '--idc-plates': plates.length || 1,
  } as React.CSSProperties;

  return (
    <div className="idc-wrap">
      <div className={`idc-card ${seasonalDecoration === 'christmas' ? 'is-hat' : ''}`} style={cardStyle}>
        <div className="idc-card-in">
          {/* A capa: o banner da pessoa (ou a noite de estrelas, sem banner). */}
          <div className={`idc-cover ${bannerClass || 'idc-cover--plain'}`}>
            {seasonalDecoration && <ProfileSeasonalScene eventId={seasonalDecoration} />}
            {/* 18/11/2026 (Reborn, bateria A7): a camada de movimento do banner
                (brasas, bolhas, neve). */}
            {bannerClass && <BannerFx />}
            {/* 03/12/2026: o aquário e o pântano dos kits da Cobra (vivos) */}
            <LiveBanner banner={banner} ownerId={ownerId} live />
          </div>
          {/* e a luz deles no resto do cartão, atrás do nome e da bio */}
          <LiveBannerAmbient banner={banner} />
          {/* Fora da capa (que recorta o que passa dela): no celular o canto
              fica logo abaixo dela; no cartão largo, em cima (profileCard.css). */}
          {topRight && <div className="idc-corner">{topRight}</div>}

          <div className={`idc-body ${plates.length > 0 ? 'has-stub' : ''}`}>
            {/* A foto (com a moldura escolhida). */}
            <div className="idc-avatar shrink-0">
              {onAvatarClick ? (
                <button type="button" onClick={onAvatarClick} className="idc-avatar-btn" aria-label={t('profile.editProfile')} title={t('profile.editProfile')}>
                  {avatar}
                </button>
              ) : (
                avatar
              )}
            </div>

            <div className="idc-id">
              {editor ?? (
                <>
                  <div className="idc-name">
                    <h1 className={nameEffectClass} style={nameStyle}>
                      @{username}
                    </h1>
                    {isPremium && <Crown className="w-6 h-6 shrink-0 text-amber-300" aria-label={t('settings.premium')} />}
                  </div>
                  {activeTag ? (
                    onTagClick ? (
                      <button type="button" onClick={onTagClick} className={`idc-tag ${tagCategoryStyle(activeTag.category, activeTag.name).pill}`} title={t('profile.tagPins', { defaultValue: 'Tags' })}>
                        {tagPill}
                      </button>
                    ) : (
                      <span className={`idc-tag ${tagCategoryStyle(activeTag.category, activeTag.name).pill}`}>{tagPill}</span>
                    )
                  ) : (
                    onTagClick && (
                      <button type="button" onClick={onTagClick} className="idc-tag idc-tag--empty">
                        <Plus className="w-4 h-4" aria-hidden />
                        {t('profile.chooseTag')}
                      </button>
                    )
                  )}
                  {bio && <p className={`idc-bio ${secondaryEffectClass}`}>{bio}</p>}
                  {connection && <div className="mt-4">{connection}</div>}
                  {seasonalDecoration && (
                    <div className="mt-4 flex justify-center sm:justify-start">
                      <SeasonalCountdown eventId={seasonalDecoration} />
                    </div>
                  )}
                </>
              )}
            </div>

            {plates.length > 0 && (
              <ul className="idc-stub" aria-label={t('profile.observatory.numbersLabel')}>
                {plates}
              </ul>
            )}
          </div>

          {actions && <div className="idc-rail">{actions}</div>}
        </div>
      </div>
    </div>
  );
};

export default ProfileIdentityCard;
