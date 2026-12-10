import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Film, Crown, Palette, Settings, Tag, Pencil, User } from 'lucide-react';
import GlassLoader from '../components/GlassLoader';
import { supabase, getProfile } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useWhispers } from '../contexts/WhispersContext';
import FollowersModal from '../components/FollowersModal';
import CustomizeModal from '../components/CustomizeModal';
import AllMoviesModal from '../components/AllMoviesModal';
import SettingsModal from '../components/SettingsModal';
import TagPinsModal from '../components/TagPinsModal';
import EditProfileSheet from '../components/EditProfileSheet';
import ProfileIdentityCard, { PROFILE_PRIMARY_BUTTON } from '../components/ProfileIdentityCard';
import { ProfileTasteGrid, PROFILE_CARD, ProfileGlassAmbient } from '../components/ProfileTaste';
import { summarizeRatings } from '../lib/profileStats';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { cache } from '../lib/cache';
import { useProfileData } from '../hooks/useProfileData';
import { VELVET, PAPER, MIST, PIXEL, FOCUS_RING, surfaceVars, glassPanel, PROFILE_ACCENTS } from '../lib/oracleTheme';
import { getBannerTone } from '../lib/banners';
import { useTagDecoration } from '../contexts/SeasonalEventContext';
import { useDirector } from '../contexts/DirectorContext';
import { DIRECTOR_REVIEW_PASS } from '../lib/director';
import { IS_NATIVE_APP } from '../lib/platform';

interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  active_tag?: {
    emoji: string;
    name: string;
    category: string;
  };
  avatar_frame?: string;
  banner?: string;
  text_effect?: string;
  plan_type?: string;
  oracle_predictions_count?: number;
  oracle_recommendations_count?: number;
}

const AVATAR_MAX_DIMENSION = 500;
const AVATAR_MAX_INPUT_BYTES = 15 * 1024 * 1024;
const STORAGE_AVATARS_PATH_MARKER = '/storage/v1/object/public/avatars/';

const convertImageToWebP = (file: File): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      if (width > AVATAR_MAX_DIMENSION || height > AVATAR_MAX_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * AVATAR_MAX_DIMENSION) / width);
          width = AVATAR_MAX_DIMENSION;
        } else {
          width = Math.round((width * AVATAR_MAX_DIMENSION) / height);
          height = AVATAR_MAX_DIMENSION;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas not available'));

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (blob && blob.type === 'image/webp') {
          resolve(blob);
          return;
        }
        // 10/12/2026: o Safari (iPhone) e alguns WebViews não gravam WebP: o
        // toBlob devolvia PNG (150 a 380 KB numa foto de 500 px), que subia com
        // nome .webp e era o grosso das fotos pesadas. Nesses aparelhos, JPEG
        // 0,85 sobre o fundo do site (uns 40 KB).
        const flat = document.createElement('canvas');
        flat.width = width;
        flat.height = height;
        const flatCtx = flat.getContext('2d');
        if (!flatCtx) {
          if (blob) resolve(blob);
          else reject(new Error('Image conversion failed'));
          return;
        }
        flatCtx.fillStyle = '#120D22';
        flatCtx.fillRect(0, 0, width, height);
        flatCtx.drawImage(canvas, 0, 0);
        flat.toBlob(
          (jpeg) => (jpeg ? resolve(jpeg) : blob ? resolve(blob) : reject(new Error('Image conversion failed'))),
          'image/jpeg',
          0.85,
        );
      }, 'image/webp', 0.85);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image'));
    };

    img.src = objectUrl;
  });

// O arquivo é animado de verdade? (02/12/2026) Lê os bytes, sem decodificar:
//   • GIF: mais de um bloco de controle de quadro (21 F9 04), um por quadro;
//   • WebP: cabeçalho estendido (VP8X) com a marca de animação (bit 0x02).
// Um .webp que na verdade é PNG ou JPEG (acontece) não é animado.
const isAnimatedFile = async (file: File): Promise<boolean> => {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
    if (ascii(0, 3) === 'GIF') {
      let frames = 0;
      for (let i = 0; i < bytes.length - 2; i += 1) {
        if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04 && ++frames > 1) return true;
      }
      return false;
    }
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return ascii(12, 16) === 'VP8X' && (bytes[20] & 0x02) !== 0;
    return false;
  } catch {
    return false;
  }
};

const extractAvatarStoragePath = (url: string): string | null => {
  const idx = url.indexOf(STORAGE_AVATARS_PATH_MARKER);
  if (idx === -1) return null;
  return url.slice(idx + STORAGE_AVATARS_PATH_MARKER.length).split('?')[0];
};

// Lê só as dimensões do arquivo, sem precisar decodificar frame a
// frame — o "canvas" de um GIF/WebP animado (a área de desenho onde
// todos os frames são compostos) tem tamanho fixo, igual pra qualquer
// frame, então carregar a imagem num <img> já basta pra saber a
// largura/altura reais, sem tocar na animação em si.
const getImageDimensions = (file: File): Promise<{ width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to read image dimensions'));
    };
    img.src = objectUrl;
  });

export default function Profile() {
  const navigate = useNavigate();
  const { session, isPremium } = useAuth();
  // Conta Diretor (16/11/2026): os efeitos de nome que pedem resenhas aparecem
  const { isDirector } = useDirector();
  const { t, i18n } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [username, setUsername] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  // 30/11/2026: o Editar perfil é uma gaveta (components/EditProfileSheet);
  // isEditing diz se ela está aberta.
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [originalBio, setOriginalBio] = useState('');
  const [profileExists, setProfileExists] = useState(true);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  // 10/12/2026: /profile?settings=1 abre as Configurações (o link da página
  // /excluir-conta para quem está logado).
  const [showSettingsModal, setShowSettingsModal] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('settings') === '1',
  );
  // Pedido de amizade aceito pelo modal dos Sussurros (aberto pelo sino do
  // topo): recarrega o número de amigos.
  const { friendsVersion } = useWhispers();
  const [profile, setProfile] = useState<Profile | null>(null);
  // Contagem de resenhas REAIS (não geradas pelo Oráculo) — usada só
  // pra decidir se os Text Effects (Customize Profile) estão
  // desbloqueados. Mesma fonte de verdade do TagPinsModal/CustomizeModal.
  const [realReviewCount, setRealReviewCount] = useState(0);
  const [showTagPinsModal, setShowTagPinsModal] = useState(false);

  const {
    ratedMoviesCount,
    ratingDistribution,
    totalWatchTime,
    friendsCount,
    persona,
    countryCounts,
    countryAvgRatings,
    movies,
    refetch: refetchProfileData,
    // 19/11/2026 (Reborn, onda 3): os números do topo vêm prontos do banco; a
    // lista pesada só é pedida se há títulos avaliados (é ela que alimenta o
    // retrato de gosto e os filmes de um país — sem notas, nada disso aparece)
  } = useProfileData(session?.user?.id, i18n.language, { list: 'rated' });
  // Perfil decorado de Halloween/Natal: com 🎃 Headless Horseman ou 🎅 Ho Ho Ho em uso.
  const seasonalDecoration = useTagDecoration(session?.user?.id, profile?.active_tag, true);

  const [countryMoviesModal, setCountryMoviesModal] = useState<{ isOpen: boolean; title: string; movies: any[] }>({
    isOpen: false,
    title: '',
    movies: [],
  });

  const handleViewCountryMovies = (countryCode: string, countryName: string) => {
    const filtered = (movies || []).filter((m: any) => m.origin_country?.[0] === countryCode && m.userRating !== null);
    setCountryMoviesModal({ isOpen: true, title: countryName, movies: filtered });
  };

  useEffect(() => {
    if (session?.user?.id) {
      fetchProfile();
    }
  }, [session?.user?.id]);

  // Amizade aceita pelo sino dos Sussurros: atualiza o número de amigos.
  useEffect(() => {
    if (friendsVersion > 0 && session?.user?.id) refetchProfileData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendsVersion]);

  useEffect(() => {
    const handleLanguageChange = () => {
      if (typeof window !== 'undefined') {
        cache.invalidatePattern('movie:');
      }
      if (session?.user?.id) {
        refetchProfileData();
      }
    };

    const handleEpisodeToggled = () => {
      if (session?.user?.id) {
        refetchProfileData();
      }
    };

    i18n.on('languageChanged', handleLanguageChange);
    window.addEventListener('episodeToggled', handleEpisodeToggled);

    return () => {
      i18n.off('languageChanged', handleLanguageChange);
      window.removeEventListener('episodeToggled', handleEpisodeToggled);
    };
  }, [i18n, session?.user?.id]);

  const fetchProfile = async () => {
    try {
      if (!session?.user?.id) return;

      const { data: profileData, error } = await getProfile(session.user.id);

      if (error) throw error;

      if (!profileData) {
        setProfileExists(false);
        return;
      }

      setProfile(profileData);
      setUsername(profileData.username);
      setNewUsername(profileData.username);
      setBio(profileData.bio || '');
      setAvatarUrl(profileData.avatar_url || '');
      setProfileExists(true);

      supabase
        .from('reviews')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', session.user.id)
        .eq('is_ai_generated', false)
        .then(({ count }) => setRealReviewCount(count || 0));

      if (session.user.created_at) {
        setCreatedAt(session.user.created_at);
      }

      // 18/11/2026 (otimização): o Perfil não checa mais o premium por conta
      // própria. O login já checa ao abrir o app (e a tela de sucesso do
      // Premium, depois de assinar); esta era a 3ª checagem (2 RPCs) em toda
      // visita ao Perfil, medida na prévia de rede.
    } catch (error) {
      console.error('Error loading profile:', error);
      toast.error(t('profile.toast.loadError'));
    } finally {
      setLoading(false);
    }
  };

  const createProfile = async () => {
    try {
      if (!session?.user?.id) return;

      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .insert({
          id: session.user.id,
          username: session.user.email?.split('@')[0] || `user_${Date.now()}`,
          bio: '',
          avatar_url: '',
          avatar_frame: '',
          banner: '',
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          await fetchProfile();
          return;
        }
        throw error;
      }

      setUsername(data.username);
      setNewUsername(data.username);
      setBio(data.bio || '');
      setAvatarUrl(data.avatar_url || '');
      setProfile(data);
      setProfileExists(true);
      toast.success(t('profile.toast.created'));
    } catch (error) {
      console.error('Error creating profile:', error);
      toast.error(t('profile.toast.createError'));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProfile = async () => {
    if (isSavingProfile) return;
    setIsSavingProfile(true);
    try {
      if (!session?.user?.id) return;

      if (!newUsername.trim()) {
        toast.error(t('profile.toast.usernameEmpty'));
        return;
      }

      if (!/^[a-zA-Z0-9_]{3,20}$/.test(newUsername)) {
        toast.error(t('profile.toast.usernameInvalid'));
        return;
      }

      if (newUsername !== username) {
        const { data: existingUsers, error: checkError } = await supabase.from('profiles').select('id').eq('username', newUsername).not('id', 'eq', session.user.id);

        if (checkError) throw checkError;

        if (existingUsers && existingUsers.length > 0) {
          toast.error(t('profile.toast.usernameTaken'));
          return;
        }
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          username: newUsername,
          bio,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.user.id);

      if (updateError) throw updateError;

      setUsername(newUsername);
      await fetchProfile();

      toast.success(t('profile.toast.updated'));
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error(t('profile.toast.updateError'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleStartEditing = () => {
    setOriginalBio(bio);
    setNewUsername(username);
    setIsEditing(true);
  };

  const handleCancelEditing = () => {
    setIsEditing(false);
    setNewUsername(username);
    setBio(originalBio);
  };

  const handleRemoveAvatar = async () => {
    if (!session?.user?.id) return;
    setIsUploadingAvatar(true);
    try {
      const oldPath = avatarUrl ? extractAvatarStoragePath(avatarUrl) : null;

      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', session.user.id);

      if (updateError) throw updateError;

      if (oldPath) {
        await supabase.storage.from('avatars').remove([oldPath]);
      }

      setAvatarUrl('');
      toast.success(t('profile.toast.avatarRemoved'));
    } catch (error) {
      console.error('Error removing avatar:', error);
      toast.error(t('profile.toast.avatarRemoveError'));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isEditing) return;

    const file = e.target.files?.[0];
    if (!file || !session?.user?.id) return;

    console.log('[Avatar Upload] File selected:', file.name, '| MIME:', file.type, '| Size:', (file.size / 1024).toFixed(1) + 'KB');

    const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
    // WebP também pode ser animado (comum em exportações de editores de
    // imagem) — antes só .gif escapava do canvas, então um avatar em WebP
    // animado caía direto na conversão via canvas.toBlob, que só consegue
    // capturar o frame atual de uma imagem animada e gera um arquivo
    // estático, congelando a animação pra sempre — mesmo cumprindo
    // qualquer limite de tamanho, já que o problema não era o tamanho do
    // arquivo, e sim ele nunca ter sido reconhecido como "pode ser
    // animado" antes de passar pelo canvas.
    const isWebp = file.type === 'image/webp' || file.name.toLowerCase().endsWith('.webp');
    const isUserPremium = isPremium || profile?.plan_type === 'premium';
    // 02/12/2026 (o estouro do "Cached Egress"): só vai cru o que é animado
    // DE VERDADE. Antes todo .gif/.webp de quem é Premium ia sem conversão,
    // mesmo parado: fotos paradas de 300 a 480 KB (uma era até um PNG com
    // nome .webp) no lugar dos ~40 KB da conversão. Agora o arquivo é lido e
    // só a animação de verdade escapa do canvas.
    const isAnimatable = (isGif || isWebp) && (await isAnimatedFile(file));
    const isPremiumAnimated = isAnimatable && isUserPremium;

    console.log(
      '[Avatar Upload] isPremium (auth):',
      isPremium,
      '| profile.plan_type:',
      profile?.plan_type,
      '| isUserPremium:',
      isUserPremium,
      '| isAnimatable:',
      isAnimatable,
      '| isPremiumAnimated:',
      isPremiumAnimated,
    );

    if (isPremiumAnimated) {
      const ANIMATED_MAX_BYTES = 2 * 1024 * 1024;
      if (file.size > ANIMATED_MAX_BYTES) {
        toast.error(t('profile.toast.animatedTooHeavy'));
        e.target.value = '';
        return;
      }

      // Peso em bytes e dimensão em pixels são coisas independentes — um
      // GIF com poucos frames/cores pode pesar pouco e ainda assim ter,
      // por exemplo, 1920x1080 de tamanho. Sem essa checagem, esse
      // arquivo passava batido no limite de bytes acima e era servido
      // cru pra qualquer visitante do site, decodificando uma imagem
      // enorme só pra caber num círculo de 40-112px. Usa o mesmo limite
      // já aplicado ao caminho estático (AVATAR_MAX_DIMENSION), pra
      // manter o padrão consistente entre os dois casos — como não dá
      // pra redimensionar um arquivo animado sem ferramentas mais pesadas
      // (fora do escopo aqui), a validação barra o upload em vez de
      // tentar corrigir sozinha.
      try {
        const { width, height } = await getImageDimensions(file);
        if (width > AVATAR_MAX_DIMENSION || height > AVATAR_MAX_DIMENSION) {
          toast.error(t('profile.toast.animatedTooLarge', { width, height, max: AVATAR_MAX_DIMENSION }));
          e.target.value = '';
          return;
        }
      } catch {
        toast.error(t('profile.toast.dimensionsError'));
        e.target.value = '';
        return;
      }
    } else if (file.size > AVATAR_MAX_INPUT_BYTES) {
      toast.error(t('profile.toast.imageTooLarge'));
      e.target.value = '';
      return;
    }

    if (isAnimatable && !isUserPremium) {
      // no app, sem o "Assine o Premium" (Premium só na web)
      if (!IS_NATIVE_APP) toast.info(t('profile.toast.animatedStatic'));
    }

    setIsUploadingAvatar(true);
    try {
      let uploadBlob: Blob;
      let ext: string;
      let contentType: string;

      if (isPremiumAnimated) {
        console.log('[Avatar Upload] Path: animated bypass (Premium) — uploading raw file, preserving original format');
        uploadBlob = file;
        // Mantém o formato real do arquivo original — antes isso estava
        // fixo em 'gif'/'image/gif' mesmo quando o arquivo já podia ser
        // outro formato animável, corrompendo o upload nesse caso.
        ext = isGif ? 'gif' : 'webp';
        contentType = isGif ? 'image/gif' : 'image/webp';
      } else {
        console.log('[Avatar Upload] Path: Canvas → WebP conversion (free user or non-animatable format)');
        uploadBlob = await convertImageToWebP(file);
        // o formato que saiu de verdade (JPEG quando o aparelho não grava WebP)
        ext = uploadBlob.type === 'image/jpeg' ? 'jpg' : uploadBlob.type === 'image/png' ? 'png' : 'webp';
        contentType = uploadBlob.type || 'image/webp';
      }

      console.log('[Avatar Upload] uploadBlob size:', (uploadBlob.size / 1024).toFixed(1) + 'KB', '| ext:', ext, '| contentType:', contentType);

      const filePath = `${session.user.id}/${Date.now()}.${ext}`;
      console.log('[Avatar Upload] filePath:', filePath);

      // 02/12/2026: cada envio tem nome novo (a hora no nome), então o
      // arquivo nunca muda: o navegador pode guardar por um ano (antes, 1
      // hora; ver o estouro do "Cached Egress" no vite.config.ts, regra
      // "avatars").
      const { data: uploadData, error: uploadError } = await supabase.storage.from('avatars').upload(filePath, uploadBlob, {
        contentType,
        cacheControl: '31536000',
        upsert: true,
      });

      console.log('[Avatar Upload] Storage upload result:', { uploadData, uploadError });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(filePath);

      const displayUrl = isPremiumAnimated ? `${publicUrl}?t=${Date.now()}` : publicUrl;

      console.log('[Avatar Upload] publicUrl:', publicUrl, '| displayUrl:', displayUrl);

      const oldPath = avatarUrl ? extractAvatarStoragePath(avatarUrl) : null;

      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', session.user.id);

      console.log('[Avatar Upload] DB update error:', updateError);

      if (updateError) throw updateError;

      if (oldPath && oldPath !== filePath) {
        await supabase.storage.from('avatars').remove([oldPath]);
      }

      setAvatarUrl(displayUrl);
      console.log('[Avatar Upload] Done — avatarUrl state set to:', displayUrl);
      toast.success(t('profile.toast.avatarUpdated'));
    } catch (error) {
      console.error('[Avatar Upload] ERROR:', error);
      toast.error(t('profile.toast.avatarError'));
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };


  if (loading) {
    return <GlassLoader fullPage size="lg" label={t('common.loading')} />;
  }

  if (!profileExists) {
    return (
      <div className="min-h-[calc(100vh-4rem)] grid place-items-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl ring-1 ring-white/10 p-8 text-center" style={{ background: VELVET }}>
          <span className="mx-auto grid place-items-center w-16 h-16 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
            <User className="w-8 h-8 text-violet-300" aria-hidden />
          </span>
          <h1 style={{ ...PIXEL, color: PAPER }} className="mt-5 text-3xl leading-tight">
            {t('profile.setupTitle')}
          </h1>
          <p className="mt-2" style={{ color: MIST }}>
            {t('profile.setupDesc')}
          </p>
          <button
            onClick={createProfile}
            className={`mt-7 w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-semibold shadow-lg shadow-fuchsia-900/30 transition ${FOCUS_RING}`}
          >
            {t('profile.setupButton')}
          </button>
        </div>
      </div>
    );
  }

  // ---- Valores derivados ----
  const { counts: ratingCounts } = summarizeRatings(ratingDistribution);
  // Os blocos da página (Números, Seu gosto, Essência…) vestem o tom do seu
  // banner — a mesma regra dos perfis da Comunidade (lib/banners.ts).
  const bannerTone = getBannerTone(profile?.banner, isPremium);
  const pageStyle = bannerTone ? surfaceVars(bannerTone.surface) : undefined;

  return (
    <div className="min-h-screen pb-16" style={pageStyle}>
      {/* ---------- Cartão de identidade ---------- */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-6 sm:pt-10">
        <ProfileIdentityCard
          username={username}
          avatarUrl={avatarUrl || null}
          avatarFrame={profile?.avatar_frame}
          banner={profile?.banner}
          textEffect={profile?.text_effect}
          isPremium={isPremium}
          realReviewCount={isDirector ? DIRECTOR_REVIEW_PASS : realReviewCount}
          activeTag={profile?.active_tag}
          // com o Editar perfil aberto, o cartão segue com a bio guardada (a
          // que está sendo digitada só aparece depois de salvar)
          bio={isEditing ? originalBio : bio}
          friendsCount={friendsCount}
          joinedAt={createdAt}
          onFriendsClick={() => setShowFriendsModal(true)}
          avatarBusy={isUploadingAvatar}
          seasonalDecoration={seasonalDecoration}
          ownerId={session?.user?.id ?? null}
          // 30/11/2026: os dois números (títulos avaliados e tempo assistindo)
          // moram no canhoto do cartão; antes eram uma faixa à parte logo abaixo.
          stats={{ ratedCount: ratedMoviesCount, watchMinutes: totalWatchTime }}
          // Atalhos: a foto abre o Editar perfil; a tag (ou o convite, sem tag) abre as Tags.
          onAvatarClick={handleStartEditing}
          onTagClick={() => setShowTagPinsModal(true)}
          // 14/11/2026 (pedido do Bruno): o portal do Clube do Terror saiu do
          // banner. Agora é um objeto do estúdio de quem tem a tag (a caixa de
          // papelão, no bloco da Persona logo abaixo).
          topRight={
            <button onClick={() => setShowSettingsModal(true)} aria-label={t('settings.title')} title={t('settings.title')} className="px-btn px-btn--icon">
              <Settings aria-hidden />
            </button>
          }
          actions={
            // No celular, três botões iguais lado a lado, com o ícone sobre o
            // nome (os Sussurros foram para o sino do topo); a partir do sm,
            // uma fileira só, com o convite do Premium na ponta direita.
            <div className="w-full grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button onClick={() => setShowTagPinsModal(true)} className="px-btn px-btn--stack">
                <Tag aria-hidden />
                {t('profile.tagPins', { defaultValue: 'Tags' })}
              </button>
              <button onClick={() => setShowCustomizeModal(true)} data-guide="personalizar" className="px-btn px-btn--stack">
                <Palette aria-hidden />
                {t('profile.customize')}
              </button>
              <button onClick={handleStartEditing} className="px-btn px-btn--stack">
                <Pencil aria-hidden />
                {t('profile.editProfile')}
              </button>
              {!isPremium && !IS_NATIVE_APP && (
                <button onClick={() => navigate('/premium')} className="px-btn px-btn--gold col-span-3 sm:ml-auto">
                  <Crown aria-hidden />
                  {t('oracle.premium.upgrade')}
                </button>
              )}
            </div>
          }
        />
      </section>

      {/* ---------- Retrato de gosto ----------
          Logo abaixo do cartão: o observatório (personalidade e humores, notas,
          pessoas, décadas, joia, atlas). Os dois números que abriam este bloco
          (títulos avaliados e tempo assistindo) foram para o canhoto do cartão
          em 30/11/2026. */}
      <section className="relative isolate mx-auto max-w-6xl px-5 sm:px-8 mt-4">
        <ProfileGlassAmbient accent={bannerTone?.accent} />
        <div className="mt-1">
          {ratedMoviesCount > 0 ? (
            <ProfileTasteGrid
              userId={session?.user?.id}
              movies={movies}
              persona={persona}
              isOwn
              username={profile?.username ?? null}
              ratingCounts={ratingCounts}
              countryCounts={countryCounts}
              countryAvgRatings={countryAvgRatings}
              onViewCountryMovies={handleViewCountryMovies}
            />
          ) : (
            <div className={`${PROFILE_CARD} flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left`} style={glassPanel(PROFILE_ACCENTS.rated)}>
              <span className="grid place-items-center w-14 h-14 shrink-0 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
                <Film className="w-7 h-7 text-violet-300" aria-hidden />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold" style={{ color: PAPER }}>
                  {t('profile.tasteEmptyTitle')}
                </p>
                <p className="mt-1 text-sm" style={{ color: MIST }}>
                  {t('profile.tasteEmptyDesc')}
                </p>
              </div>
              <Link to="/add-movies" className={`shrink-0 ${PROFILE_PRIMARY_BUTTON}`}>
                {t('library.addMovies')}
              </Link>
            </div>
          )}
        </div>
      </section>

      {showFriendsModal && session?.user?.id && (
        <FollowersModal isOpen={true} onClose={() => setShowFriendsModal(false)} userId={session.user.id} onFollowChange={refetchProfileData} />
      )}

      <CustomizeModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
        onSave={() => {
          fetchProfile();
        }}
      />

      {session?.user?.id && (
        <TagPinsModal
          isOpen={showTagPinsModal}
          onClose={() => setShowTagPinsModal(false)}
          userId={session.user.id}
          onSave={() => {
            fetchProfile();
          }}
        />
      )}

      <SettingsModal isOpen={showSettingsModal} onClose={() => setShowSettingsModal(false)} />

      <EditProfileSheet
        open={isEditing}
        onClose={handleCancelEditing}
        username={newUsername}
        onUsername={setNewUsername}
        bio={bio}
        onBio={setBio}
        avatarUrl={avatarUrl || null}
        avatarFrame={profile?.avatar_frame}
        isPremium={isPremium}
        uploading={isUploadingAvatar}
        saving={isSavingProfile}
        onAvatarChange={handleAvatarChange}
        onRemoveAvatar={handleRemoveAvatar}
        onSave={handleUpdateProfile}
      />

      <AllMoviesModal
        isOpen={countryMoviesModal.isOpen}
        onClose={() => setCountryMoviesModal({ isOpen: false, title: '', movies: [] })}
        title={countryMoviesModal.title}
        movies={countryMoviesModal.movies}
        rating={null}
      />
    </div>
  );
}
