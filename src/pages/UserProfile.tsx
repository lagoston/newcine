import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, ListPlus, MessageSquare, UserCheck, UserPlus, Clock, Loader2, Film, UserX, LogIn, User, ShieldOff, ShieldCheck } from 'lucide-react';
import GlassLoader from '../components/GlassLoader';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import type { Movie } from '../lib/tmdb';
import RatingBox from '../components/RatingBox';
import {
  DecadeOrders, RatedLayout, RatedTitle, decadeBadge, decadeColor, effectiveLayout, fetchDecadeOrders, fetchRatedLayout, groupByDecade, mediaTypeOf, yearOf,
} from '../lib/libraryLayouts';
import FollowersModal from '../components/FollowersModal';
import ConfirmationModal from '../components/ConfirmationModal';
import ReportButton from '../components/safety/ReportButton';
import { useSafetyCopy } from '../components/safety/safetyCopy';
import { blockUser, getMyBlocks, onBlocksChanged, unblockUser } from '../lib/safety';
import UserPinsCard from '../components/UserPinsCard';
import UserListsModal from '../components/UserListsModal';
import AllMoviesModal from '../components/AllMoviesModal';
import UserReviewsModal from '../components/UserReviewsModal';
import ConnectionStrip, { type ConnectionSection } from '../components/connection/ConnectionStrip';
import ConnectionSheet from '../components/connection/ConnectionSheet';
import { useConnectionMe } from '../components/connection/useConnectionMe';
import { useConnection, useConnectionGlow } from '../hooks/useConnection';
import { invalidateConnections, connectionSeenSignature, type ConnectionSide } from '../lib/connection';
import ProfileIdentityCard, { PROFILE_GHOST_BUTTON, PROFILE_PRIMARY_BUTTON, type ProfileActiveTag } from '../components/ProfileIdentityCard';
import { useTagDecoration } from '../contexts/SeasonalEventContext';
import { ProfileTasteGrid, PROFILE_CARD, ProfileGlassAmbient } from '../components/ProfileTaste';
import { summarizeRatings } from '../lib/profileStats';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { cache, CACHE_KEYS } from '../lib/cache';
import { useProfileData, type MovieWithRating } from '../hooks/useProfileData';
import { VELVET, PAPER, MIST, FOCUS_RING, surfaceVars, glassPanel, PROFILE_ACCENTS } from '../lib/oracleTheme';
import { getBannerTone } from '../lib/banners';

// Perfil de outra pessoa (vindo da Comunidade, da atividade dos amigos,
// das resenhas...). Mesma "cara" do seu Perfil — cartão de identidade,
// números, essência — com o que é próprio de visitar alguém:
//   • amizade (adicionar, cancelar pedido, aceitar, desfazer)
//   • a Conexão com você (13/10/2026): a faixa no cartão (número, o que
//     une vocês, "Assistir juntos") e a gaveta Conexão. `?conexao=1` na URL
//     abre a gaveta ao carregar (a Comunidade manda gente para cá assim);
//     `?conexao=assistir` abre já em "Assistam juntos"
//   • listas e resenhas dela
//   • a coleção e o Info (personalidade, notas e o retrato de gosto), em
//     abas. A coleção aparece do jeito que a pessoa organiza a própria
//     Biblioteca (Notas, One Grid, Top 100 ou Por década — 10/10/2026).
// Os blocos da página vestem o tom do banner da pessoa (--co-surface).

interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  plan_type: string;
  is_premium?: boolean;
  avatar_frame: string;
  banner?: string;
  text_effect?: string;
  active_tag?: ProfileActiveTag;
}

type FriendshipStatus = 'none' | 'pending_sent' | 'pending_received' | 'friends';
type Tab = 'collection' | 'info';

export default function UserProfile() {
  const { username } = useParams<{ username: string }>();
  const { session } = useAuth();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [profile, setProfile] = useState<Profile | null>(null);
  // Perfil decorado de Halloween/Natal: o dono usando 🎃 Headless Horseman ou 🎅 Ho Ho Ho.
  const seasonalDecoration = useTagDecoration(profile?.id, profile?.active_tag, Boolean(profile?.id) && profile?.id === session?.user?.id);
  // Contagem de resenhas REAIS do dono deste perfil (não do viewer) —
  // usada só pra decidir se os Text Effects dele estão desbloqueados,
  // mesma lógica de Profile.tsx (o próprio perfil).
  const [realReviewCount, setRealReviewCount] = useState(0);
  // Amizade é mútua — não existe mais "eu sigo mas ele não me segue".
  // 4 estados possíveis: sem relação, pedido enviado por mim, pedido
  // recebido dele (posso aceitar direto aqui), ou já somos amigos.
  const [friendshipStatus, setFriendshipStatus] = useState<FriendshipStatus>('none');
  const [loading, setLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [showUnfriendConfirm, setShowUnfriendConfirm] = useState(false);
  const [showUserListsModal, setShowUserListsModal] = useState(false);
  const [showUserReviewsModal, setShowUserReviewsModal] = useState(false);
  // Gaveta Conexão (e a seção em que ela abre).
  const [connectionSheet, setConnectionSheet] = useState<{ open: boolean; section: ConnectionSection | null }>({ open: false, section: null });
  const [searchParams, setSearchParams] = useSearchParams();
  // A coleção abre primeiro (antes o retrato de gosto ficava recolhido
  // atrás de "Mostrar estatísticas").
  const [tab, setTab] = useState<Tab>('collection');
  // 10/12/2026: bloquear e denunciar (claude/denunciar-e-bloquear.md)
  const safetyCopy = useSafetyCopy();
  const [isBlocked, setIsBlocked] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  const {
    movies,
    ratedMoviesCount,
    ratingDistribution,
    totalWatchTime,
    friendsCount,
    persona,
    countryCounts,
    countryAvgRatings,
    refetch: refetchProfileData,
  } = useProfileData(profile?.id, i18n.language);

  // Bloqueado por mim? (a lista fica guardada na sessão; muda ao bloquear em
  // qualquer lugar do site)
  const me = session?.user?.id ?? null;
  const profileId = profile?.id ?? null;
  useEffect(() => {
    if (!me || !profileId || me === profileId) {
      setIsBlocked(false);
      return;
    }
    let alive = true;
    const load = () => {
      getMyBlocks(me)
        .then((list) => {
          if (alive) setIsBlocked(list.some((entry) => entry.id === profileId));
        })
        .catch(() => {});
    };
    load();
    const off = onBlocksChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, [me, profileId]);

  // Conexão com você (só com login e no perfil de outra pessoa; o gancho
  // não pede nada nos outros casos).
  const connection = useConnection(profile?.id);
  const connectionMe = useConnectionMe();
  // A esfera da faixa apaga quando a gaveta abre (e acende de novo se o
  // número mudar depois).
  const connectionGlow = useConnectionGlow(profile?.id, connection.status === 'ready' ? connectionSeenSignature(connection.detail) : null);
  const markConnectionSeen = connectionGlow.markSeen;
  useEffect(() => {
    if (connectionSheet.open) markConnectionSeen();
  }, [connectionSheet.open, markConnectionSeen]);
  const connectionParam = searchParams.get('conexao');
  useEffect(() => {
    if (!connectionParam || !profile?.id || !session?.user?.id || profile.id === session.user.id) return;
    if (connection.status === 'loading' || connection.status === 'idle') return;
    if (connection.status === 'ready' && connection.detail) {
      setConnectionSheet({ open: true, section: connectionParam === 'assistir' ? 'watch' : null });
    }
    // Tira o parâmetro: fechar a gaveta e voltar não a reabre.
    const next = new URLSearchParams(searchParams);
    next.delete('conexao');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionParam, profile?.id, session?.user?.id, connection.status, connection.detail]);

  // Organização da Biblioteca da pessoa (e, em Melhores da Década, a ordem
  // que ela escolheu em cada década).
  const [ownerLayout, setOwnerLayout] = useState<RatedLayout>('notes');
  const [ownerOrders, setOwnerOrders] = useState<DecadeOrders>({});
  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    setOwnerLayout('notes');
    setOwnerOrders({});
    fetchRatedLayout(profile.id).then((layout) => {
      if (!alive || !layout) return;
      setOwnerLayout(layout);
      if (layout === 'decades') fetchDecadeOrders(profile.id).then((orders) => alive && setOwnerOrders(orders));
    });
    return () => {
      alive = false;
    };
  }, [profile?.id]);

  // Avaliados com o ano, na ordem em que entraram (Melhores da Década).
  const ownerRated: RatedTitle[] = useMemo(
    () =>
      movies
        .filter((movie) => typeof movie.userRating === 'number')
        .map((movie) => ({
          id: movie.id,
          media_type: mediaTypeOf(movie.media_type),
          userRating: movie.userRating as number,
          year: yearOf(movie.release_date),
          movie,
        })),
    [movies]
  );

  const [countryMoviesModal, setCountryMoviesModal] = useState<{ isOpen: boolean; title: string; movies: MovieWithRating[] }>({
    isOpen: false,
    title: '',
    movies: [],
  });

  const handleViewCountryMovies = (countryCode: string, countryName: string) => {
    const filtered = (movies || []).filter((m) => m.origin_country?.[0] === countryCode && m.userRating !== null);
    setCountryMoviesModal({ isOpen: true, title: countryName, movies: filtered });
  };

  useEffect(() => {
    if (username) {
      setTab('collection');
      setConnectionSheet({ open: false, section: null });
      fetchProfileAndMovies();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  useEffect(() => {
    const handleLanguageChange = () => {
      if (profile?.id) {
        cache.delete(CACHE_KEYS.USER_PROFILE(profile.id));
      }
      cache.invalidatePattern('movie:');
      if (username) {
        fetchProfileAndMovies();
      }
    };

    i18n.on('languageChanged', handleLanguageChange);
    return () => {
      i18n.off('languageChanged', handleLanguageChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n, username, profile?.id]);

  const fetchProfileAndMovies = async () => {
    if (!username) return;

    try {
      setLoading(true);

      // Passa pela mesma lógica de visibilidade de get_visible_profiles —
      // perfis "só amigos" não aparecem pra quem não é amigo, e as colunas
      // brutas (pontos E/I/C/S/R) nunca são expostas.
      const { data: profileRows, error: profileError } = await supabase.rpc('get_profile_by_username', {
        p_username: username,
        p_viewer_id: session?.user?.id || null,
      });

      if (profileError) throw profileError;

      const profileData = profileRows?.[0] || null;

      if (!profileData) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setProfile(profileData);

      supabase
        .from('reviews')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', profileData.id)
        .eq('is_ai_generated', false)
        .then(({ count }) => setRealReviewCount(count || 0));

      if (session?.user?.id) {
        const { data: friendshipData } = await supabase
          .from('friendships')
          .select('status, requester_id')
          .or(
            `and(requester_id.eq.${session.user.id},addressee_id.eq.${profileData.id}),and(requester_id.eq.${profileData.id},addressee_id.eq.${session.user.id})`,
          )
          .maybeSingle();

        if (!friendshipData) {
          setFriendshipStatus('none');
        } else if (friendshipData.status === 'accepted') {
          setFriendshipStatus('friends');
        } else if (friendshipData.requester_id === session.user.id) {
          setFriendshipStatus('pending_sent');
        } else {
          setFriendshipStatus('pending_received');
        }
      }
    } catch (error) {
      console.error('Error fetching profile and movies:', error);
      toast.error(t('profile.toast.loadError'));
    } finally {
      setLoading(false);
    }
  };

  // Só "desfazer amizade" precisa de confirmação — é a única ação
  // destrutiva das quatro (enviar pedido, cancelar pedido enviado, e
  // aceitar pedido recebido não desfazem nada que já existia).
  const handleFriendAction = () => {
    if (friendshipStatus === 'friends') {
      setShowUnfriendConfirm(true);
      return;
    }
    performFriendAction();
  };

  const performFriendAction = async () => {
    if (!session) {
      navigate('/auth');
      return;
    }

    if (!profile?.id || isToggling) {
      return;
    }

    try {
      setIsToggling(true);

      if (friendshipStatus === 'none') {
        const { data, error } = await supabase.rpc('send_friend_request', {
          p_requester_id: session.user.id,
          p_addressee_id: profile.id,
        });

        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || 'request_failed');

        setFriendshipStatus('pending_sent');
        invalidateConnections(profile.id);
        toast.success(t('profile.friendRequestSent', { username: profile.username }));

        // Um pedido de verdade, que aparece nos Sussurros com Aceitar/Recusar.
        await supabase.from('friend_indications').insert({
          from_user_id: session.user.id,
          to_user_id: profile.id,
          type: 'friend_request',
          read: false,
        });
      } else if (friendshipStatus === 'pending_sent') {
        const { error } = await supabase.rpc('remove_friendship', {
          p_user_id: session.user.id,
          p_other_user_id: profile.id,
        });

        if (error) throw error;
        setFriendshipStatus('none');
        invalidateConnections(profile.id);
        refetchProfileData();
        toast.success(t('profile.friendRequestCancelled'));
      } else if (friendshipStatus === 'pending_received') {
        const { data, error } = await supabase.rpc('respond_to_friend_request', {
          p_addressee_id: session.user.id,
          p_requester_id: profile.id,
          p_accept: true,
        });

        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || 'accept_failed');

        setFriendshipStatus('friends');
        invalidateConnections(profile.id);
        refetchProfileData();
        toast.success(t('profile.friendRequestAccepted', { username: profile.username }));
      } else {
        const { error } = await supabase.rpc('remove_friendship', {
          p_user_id: session.user.id,
          p_other_user_id: profile.id,
        });

        if (error) throw error;
        setFriendshipStatus('none');
        invalidateConnections(profile.id);
        refetchProfileData();
        toast.success(t('profile.friendRemoved', { username: profile.username }));
      }
    } catch (error) {
      console.error('Error handling friend action:', error);
      toast.error(t('profile.friendActionError'));
    } finally {
      setIsToggling(false);
      setShowUnfriendConfirm(false);
    }
  };

  const goBack = () => {
    // Chegou direto pelo link (sem histórico no app): volta pra Comunidade.
    if (window.history.length > 1) navigate(-1);
    else navigate('/community');
  };

  const backButton = (
    <button
      onClick={goBack}
      className={`inline-flex items-center gap-2 h-11 px-3 -ml-3 rounded-xl text-sm font-medium hover:bg-white/5 transition ${FOCUS_RING}`}
      style={{ color: MIST }}
    >
      <ArrowLeft className="w-4 h-4" aria-hidden />
      {t('common.back')}
    </button>
  );

  if (loading) {
    return <GlassLoader fullPage size="lg" label={t('common.loading')} />;
  }

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-4rem)] mx-auto max-w-6xl px-5 sm:px-8 pt-4 sm:pt-8 pb-16">
        {backButton}
        <div className="mt-10 mx-auto max-w-md rounded-3xl ring-1 ring-white/10 p-8 text-center" style={{ background: VELVET }}>
          <span className="mx-auto grid place-items-center w-16 h-16 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
            <UserX className="w-8 h-8 text-violet-300" aria-hidden />
          </span>
          <h1 className="mt-5 text-2xl font-semibold" style={{ color: PAPER }}>
            {t('profile.notFound')}
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed" style={{ color: MIST }}>
            {t('profile.notFoundOrPrivate', { username })}
          </p>
          <Link to="/community" className={`mt-7 w-full justify-center ${PROFILE_PRIMARY_BUTTON}`}>
            {t('profile.goToCommunity')}
          </Link>
        </div>
      </div>
    );
  }

  // ---- Valores derivados ----
  const isOwnerPremium = profile.is_premium ?? profile.plan_type === 'premium';
  const isSelf = session?.user?.id === profile.id;
  const { counts: ratingCounts } = summarizeRatings(ratingDistribution);

  // Prateleiras: uma por nota (10 → 0) e a Watchlist no fim.
  const buckets: Record<number, MovieWithRating[]> = {};
  const unrated: MovieWithRating[] = [];
  movies.forEach((movie) => {
    if (movie.userRating === null) unrated.push(movie);
    else (buckets[movie.userRating] ||= []).push(movie);
  });

  const jumpToRating = (rating: number) => {
    document.getElementById(`profile-rating-${rating}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Tocar numa nota em "Notas de @" (aba Info) abre a Coleção já na
  // prateleira daquela nota.
  const jumpFromInfo = (rating: number) => {
    setTab('collection');
    window.setTimeout(() => jumpToRating(rating), 80);
  };

  // Tom do banner da pessoa pros blocos da página (null = violeta padrão).
  const bannerTone = getBannerTone(profile.banner, isOwnerPremium);
  const pageStyle = bannerTone ? surfaceVars(bannerTone.surface) : undefined;

  const handleUnblock = async () => {
    if (blockBusy) return;
    setBlockBusy(true);
    const ok = await unblockUser(profile.id);
    setBlockBusy(false);
    if (!ok) {
      toast.error(safetyCopy.blockError);
      return;
    }
    setIsBlocked(false);
    toast.success(safetyCopy.unblockDone(profile.username));
  };

  const confirmBlock = async () => {
    setShowBlockConfirm(false);
    if (blockBusy) return;
    setBlockBusy(true);
    const ok = await blockUser(profile.id);
    setBlockBusy(false);
    if (!ok) {
      toast.error(safetyCopy.blockError);
      return;
    }
    setIsBlocked(true);
    setFriendshipStatus('none');
    invalidateConnections(profile.id);
    toast.success(safetyCopy.blockDone(profile.username));
  };

  // Botão de amizade — muda com o estado da relação.
  const friendButton = (() => {
    // 10/12/2026: com a pessoa bloqueada, o lugar do botão de amizade é o desbloquear.
    if (isBlocked) {
      return (
        <button onClick={handleUnblock} disabled={blockBusy} className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }}>
          {blockBusy ? <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden /> : <ShieldCheck className="w-[18px] h-[18px] text-emerald-300" aria-hidden />}
          {safetyCopy.unblock}
        </button>
      );
    }
    if (isToggling) {
      return (
        <button disabled className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }} aria-busy="true">
          <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden />
          {t('common.loading')}
        </button>
      );
    }
    switch (friendshipStatus) {
      case 'friends':
        return (
          <button onClick={handleFriendAction} className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }} aria-label={t('profile.unfriendAria', { username: profile.username })}>
            <UserCheck className="w-[18px] h-[18px] text-emerald-300" aria-hidden />
            {t('profile.friendsButton')}
          </button>
        );
      case 'pending_sent':
        return (
          <button onClick={handleFriendAction} className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }} title={t('profile.cancelRequest')}>
            <Clock className="w-[18px] h-[18px] text-amber-300" aria-hidden />
            {t('profile.requestSentButton')}
          </button>
        );
      case 'pending_received':
        return (
          <button onClick={handleFriendAction} className="px-btn px-btn--go">
            <UserCheck className="w-[18px] h-[18px]" aria-hidden />
            {t('profile.acceptRequestButton')}
          </button>
        );
      default:
        return (
          <button onClick={handleFriendAction} className={PROFILE_PRIMARY_BUTTON}>
            <UserPlus className="w-[18px] h-[18px]" aria-hidden />
            {t('profile.addFriendButton')}
          </button>
        );
    }
  })();

  // No celular: amizade numa linha inteira e Listas | Resenhas embaixo; a
  // partir do sm, tudo numa fileira só. (Compatibilidade e Match Movie
  // viraram a faixa da Conexão, logo acima.)
  const actions = isSelf ? (
    <Link to="/profile" className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }}>
      <User className="w-[18px] h-[18px] text-violet-300" aria-hidden />
      {t('profile.openOwnProfile')}
    </Link>
  ) : (
    <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:flex-wrap gap-2">
      <div className="flex [&>*]:flex-1 sm:[&>*]:flex-none">
        {session ? (
          friendButton
        ) : (
          <Link to="/auth" className={PROFILE_PRIMARY_BUTTON}>
            <LogIn className="w-[18px] h-[18px]" aria-hidden />
            {t('profile.signInToAdd')}
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        <button onClick={() => setShowUserListsModal(true)} className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }}>
          <ListPlus className="w-[18px] h-[18px] text-violet-300" aria-hidden />
          {t('profile.listsShort')}
        </button>
        <button onClick={() => setShowUserReviewsModal(true)} className={PROFILE_GHOST_BUTTON} style={{ color: PAPER }}>
          <MessageSquare className="w-[18px] h-[18px] text-violet-300" aria-hidden />
          {t('profile.reviews')}
        </button>
      </div>
      {/* 10/12/2026: denunciar e bloquear (só com login; a Play pede) */}
      {session && (
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <ReportButton
            variant="text"
            label={safetyCopy.reportProfile}
            target={{ kind: 'user', targetUserId: profile.id, username: profile.username, excerpt: profile.bio ?? null }}
            className={`${PROFILE_GHOST_BUTTON} text-white/70`}
          />
          {!isBlocked && (
            <button onClick={() => setShowBlockConfirm(true)} disabled={blockBusy} className={`${PROFILE_GHOST_BUTTON} text-white/70`}>
              <ShieldOff className="w-[18px] h-[18px] text-rose-300" aria-hidden />
              {safetyCopy.block}
            </button>
          )}
        </div>
      )}
    </div>
  );

  // A outra pessoa na Conexão (avatares em dupla, story).
  const otherSide: ConnectionSide = {
    id: profile.id,
    username: profile.username,
    avatar_url: profile.avatar_url,
    avatar_frame: profile.avatar_frame,
    is_premium: isOwnerPremium,
    persona_code: persona?.code ?? null,
  };
  const connectionStrip = isSelf ? undefined : (
    <ConnectionStrip
      other={otherSide}
      me={connectionMe}
      detail={connection.detail}
      status={connection.status}
      guest={!session}
      glow={connectionGlow.glow}
      onOpen={(section) => setConnectionSheet({ open: true, section: section ?? null })}
    />
  );

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'collection', label: t('profile.collectionTab'), count: movies.length },
    { id: 'info', label: t('profile.infoTab') },
  ];

  return (
    <div className="min-h-screen pb-16" style={pageStyle}>
      {/* ---------- Cartão de identidade ---------- */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-3 sm:pt-6">
        {backButton}
        <div className="mt-2">
          <ProfileIdentityCard
            username={profile.username}
            avatarUrl={profile.avatar_url}
            avatarFrame={profile.avatar_frame}
            banner={profile.banner}
            textEffect={profile.text_effect}
            isPremium={isOwnerPremium}
            realReviewCount={realReviewCount}
            activeTag={profile.active_tag}
            bio={profile.bio}
            friendsCount={friendsCount}
            joinedAt={profile.created_at}
            onFriendsClick={() => setShowFriendsModal(true)}
            actions={actions}
            connection={connectionStrip}
            seasonalDecoration={seasonalDecoration}
            ownerId={profile.id}
            // 30/11/2026: os dois números moram no canhoto do cartão (eram
            // uma faixa à parte logo abaixo, profile/TasteHud).
            stats={{ ratedCount: ratedMoviesCount, watchMinutes: totalWatchTime }}
            // 14/11/2026 (pedido do Bruno): o portal do Clube do Terror saiu
            // do banner. Quem tem a tag ganha a caixa de papelão no estúdio (o
            // bloco da Persona, logo abaixo): tocar nela entra como convidado.
          />
        </div>
      </section>

      {/* ---------- Coleção / Info ---------- */}
      <section className="mt-12 border-t border-white/[0.07] pt-10">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          {/* 30/11/2026: no traço de pixel do cabeçalho (a aba escolhida
              acende em papel, pelo aria-selected; styles/pixelUi.css). */}
          <div role="tablist" aria-label={profile.username} className="inline-flex gap-1.5">
            {tabs.map(({ id, label, count }) => (
              <button key={id} role="tab" id={`profile-tab-${id}`} aria-selected={tab === id} aria-controls={`profile-panel-${id}`} onClick={() => setTab(id)} className="px-btn">
                {label}
                {typeof count === 'number' && count > 0 && <span className="text-xs tabular-nums opacity-80">{count}</span>}
              </button>
            ))}
          </div>
        </div>

        {tab === 'collection' ? (
          <div id="profile-panel-collection" role="tabpanel" aria-labelledby="profile-tab-collection">
            {movies.length === 0 ? (
              <div className="mx-auto max-w-6xl px-5 sm:px-8 mt-6">
                <div className={`${PROFILE_CARD} flex items-center gap-5`} style={glassPanel(PROFILE_ACCENTS.rated)}>
                  <span className="grid place-items-center w-14 h-14 shrink-0 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
                    <Film className="w-7 h-7 text-violet-300" aria-hidden />
                  </span>
                  <p className="flex-1 min-w-0 text-[15px]" style={{ color: MIST }}>
                    {t('profile.collectionEmptyOther', { username: profile.username })}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-2">
                  {/* Melhores da Década só com a Cine Elite da dona (o banco
                      já volta a organização para Notas quando ela perde). */}
                  {effectiveLayout(ownerLayout, ownerRated.length) === 'decades' ? (
                    groupByDecade(ownerRated, ownerOrders).map((shelf) => (
                      <RatingBox
                        key={shelf.decade ?? 'none'}
                        anchorId={`profile-decade-${shelf.decade ?? 'none'}`}
                        fullBleed
                        title={shelf.decade === null ? t('library.decadeUnknown') : t('library.decadeTitle', { decade: shelf.decade })}
                        badgeText={decadeBadge(shelf.decade)}
                        items={shelf.items}
                        accentColor={decadeColor(shelf.decade)}
                        average={shelf.average}
                        rating={null}
                        isOtherUserProfile
                        profileUserId={profile.id}
                        ranked
                      />
                    ))
                  ) : ownerLayout === 'onegrid' ? (
                    <>
                      {(['movie', 'tv'] as const).map((type) => {
                        const shelf = ownerRated
                          .filter((title) => title.media_type === type)
                          .sort((a, b) => b.userRating - a.userRating);
                        if (shelf.length === 0) return null;
                        return (
                          <RatingBox
                            key={type}
                            anchorId={`profile-rated-${type}`}
                            fullBleed
                            title={t(type === 'tv' ? 'library.ratedSeriesTitle' : 'library.ratedMoviesTitle')}
                            items={shelf}
                            rating={null}
                            isOtherUserProfile
                            profileUserId={profile.id}
                            chromaBoxEnabled={type === 'tv'}
                            isOneGrid
                            isOneGridTv={type === 'tv'}
                          />
                        );
                      })}
                    </>
                  ) : [...Array(11)].map((_, i) => {
                    const rating = 10 - i;
                    const shelf = buckets[rating] || [];
                    if (shelf.length === 0) return null;
                    return (
                      <RatingBox
                        key={rating}
                        anchorId={`profile-rating-${rating}`}
                        fullBleed
                        title={t('library.rating', { value: rating })}
                        movies={shelf as Movie[]}
                        rating={rating}
                        isOtherUserProfile
                        profileUserId={profile.id}
                        chromaBoxEnabled
                      />
                    );
                  })}
                  {unrated.length > 0 && (
                    <RatingBox
                      anchorId="profile-watchlist"
                      fullBleed
                      title={t('library.watchList')}
                      movies={unrated as Movie[]}
                      rating={null}
                      isOtherUserProfile
                      profileUserId={profile.id}
                      chromaBoxEnabled
                    />
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div id="profile-panel-info" role="tabpanel" aria-labelledby="profile-tab-info" className="relative isolate mx-auto max-w-6xl px-5 sm:px-8 mt-8 space-y-12">
            <ProfileGlassAmbient accent={bannerTone?.accent} />
            {/* Personalidade, notas e o retrato de gosto de @ */}
            <div>
              <div>
                {ratedMoviesCount > 0 ? (
                  <ProfileTasteGrid
                    userId={profile.id}
                    movies={movies}
                    persona={persona}
                    ownerName={`@${profile.username}`}
                    ratingCounts={ratingCounts}
                    ratingTitle={t('profile.stats.ratingDistribution')}
                    onJumpToRating={jumpFromInfo}
                    countryCounts={countryCounts}
                    countryAvgRatings={countryAvgRatings}
                    onViewCountryMovies={handleViewCountryMovies}
                    ownerRatingLabel={t('profile.ratingOf', { username: profile.username })}
                    extra={<UserPinsCard userId={profile.id} title={t('profile.pinsOf', { username: profile.username })} className="md:col-span-2 lg:col-span-3" />}
                  />
                ) : (
                  <div className={`${PROFILE_CARD} flex items-center gap-5`} style={glassPanel(PROFILE_ACCENTS.rated)}>
                    <span className="grid place-items-center w-14 h-14 shrink-0 rounded-2xl bg-violet-500/15 ring-1 ring-violet-400/30">
                      <Film className="w-7 h-7 text-violet-300" aria-hidden />
                    </span>
                    <p className="flex-1 min-w-0 text-[15px]" style={{ color: MIST }}>
                      {t('profile.tasteEmptyOther', { username: profile.username })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {showFriendsModal && profile.id && (
        <FollowersModal isOpen={true} onClose={() => setShowFriendsModal(false)} userId={profile.id} onFollowChange={refetchProfileData} />
      )}

      <ConfirmationModal
        isOpen={showBlockConfirm}
        onClose={() => setShowBlockConfirm(false)}
        onConfirm={confirmBlock}
        title={safetyCopy.block}
        message={safetyCopy.blockAsk(profile.username)}
        confirmLabel={safetyCopy.block}
      />

      <ConfirmationModal
        isOpen={showUnfriendConfirm}
        onClose={() => setShowUnfriendConfirm(false)}
        onConfirm={performFriendAction}
        title={t('profile.unfriendConfirmTitle')}
        message={t('profile.unfriendConfirmMessage', { username: profile.username })}
        confirmLabel={t('profile.unfriendConfirmButton')}
      />

      {showUserListsModal && profile.id && (
        <UserListsModal isOpen={true} onClose={() => setShowUserListsModal(false)} userId={profile.id} username={profile.username} />
      )}

      {showUserReviewsModal && profile.id && (
        <UserReviewsModal userId={profile.id} username={profile.username} onClose={() => setShowUserReviewsModal(false)} skin="pixel" />
      )}

      {session?.user?.id && !isSelf && (
        <ConnectionSheet
          open={connectionSheet.open}
          onClose={() => setConnectionSheet((prev) => ({ ...prev, open: false }))}
          other={otherSide}
          otherPersona={persona}
          detail={connection.detail}
          reload={connection.reload}
          initialSection={connectionSheet.section}
          friendship={friendshipStatus}
          friendBusy={isToggling}
          onFriendAction={handleFriendAction}
        />
      )}

      <AllMoviesModal
        isOpen={countryMoviesModal.isOpen}
        onClose={() => setCountryMoviesModal({ isOpen: false, title: '', movies: [] })}
        title={countryMoviesModal.title}
        movies={countryMoviesModal.movies}
        rating={null}
        isOtherUserProfile={true}
      />
    </div>
  );
}
