import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'react-hot-toast';
import { Toaster as SonnerToaster } from 'sonner';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './lib/auth';
import { DataProvider } from './lib/data/DataProvider';
import { WhispersProvider } from './contexts/WhispersContext';
import WhispersNotificationPopup from './components/WhispersNotificationPopup';
import { ThemeProvider } from './lib/theme';
import InstallPrompt from './components/InstallPrompt';
import GlassLoader from './components/GlassLoader';
import RouteErrorBoundary from './components/RouteErrorBoundary';
import PageBackground from './components/PageBackground';
import { SeasonalEventProvider } from './contexts/SeasonalEventContext';
import { OverlayProvider } from './overlays';
import { OVERLAYS } from './overlays/registry';
import { DirectorProvider } from './contexts/DirectorContext';
import { SeasonalBackdrop } from './components/seasonal/SeasonalDecor';
import { IS_NATIVE_APP } from './lib/platform';
import './i18n';
// 18/11/2026 (Reborn, bateria): liga o orçamento de movimento e o modo economia
// (marca o <html> antes do primeiro desenho; ver src/lib/motion.ts).
import './lib/motion';

const Home = lazy(() => import('./pages/Home'));
const Library = lazy(() => import('./pages/Library'));
const AddMovies = lazy(() => import('./pages/AddMovies'));
const PersonalLists = lazy(() => import('./pages/PersonalLists'));
const Profile = lazy(() => import('./pages/Profile'));
const UserProfile = lazy(() => import('./pages/UserProfile'));
const Community = lazy(() => import('./pages/Community'));
const Auth = lazy(() => import('./pages/Auth'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
// o botão do e-mail de confirmação (02/12/2026)
const ConfirmEmail = lazy(() => import('./pages/ConfirmEmail'));
// O Acervo dos oráculos (09/11/2026): a página única da Mesa dos Oráculos.
// A Mesa de três cartas (05–09/11) saiu; /oracle/mesa e a rota antiga da
// Biblioteca (/oracle/libraries) viraram redirecionadores por intenção para o
// Acervo (?ask=occ:galera → ?ocasiao=galera etc.) — ver
// pages/OracleAcervoRedirect.tsx.
const OracleAcervo = lazy(() => import('./pages/OracleAcervo'));
const OracleAcervoRedirect = lazy(() => import('./pages/OracleAcervoRedirect'));
const OracleDuel = lazy(() => import('./pages/OracleDuel'));
const SecretRoom = lazy(() => import('./pages/SecretRoom'));
const Premium = lazy(() => import('./pages/Premium'));
const PremiumSuccess = lazy(() => import('./pages/PremiumSuccess'));
const CategoryMovies = lazy(() => import('./pages/CategoryMovies'));
// o jornal dos oráculos (03/12/2026): uma edição por quinta, aberta pelo ícone da Home
const Jornal = lazy(() => import('./pages/Jornal'));
const FlyingChip = lazy(() => import('./components/posterJackpot/FlyingChip'));
const OracleGuide = lazy(() => import('./components/guide/OracleGuide'));
// Pôster Poker (03/11/2026; antes O Grande Blefe): o pôquer, carregado só em /poster-poker.
const Blefe = lazy(() => import('./pages/Blefe'));
// Curadoria do catálogo de pôsteres (04/11/2026): a vitrine do Poster Jackpot para
// quem escolhe os pôsteres (só testadores; o banco recusa os outros com 'forbidden').
// Página interna, sem link no menu, carregada só quando alguém abre a URL.
const PosterCuration = lazy(() => import('./pages/PosterCuration'));
// Sala do Diretor (16/11/2026): o painel da Conta Diretor. Só abre para ela (o
// banco confere cada ação); para os outros, a rota volta para o Início.
const DirectorPanel = lazy(() => import('./pages/DirectorPanel'));
// As ferramentas da Sala (16/11/2026): prateleiras, pôsteres da roleta e o diário.
const DirectorShelves = lazy(() => import('./pages/DirectorShelves'));
// a lista de pesca: os lançamentos marinando até a nota assentar (08/12/2026)
const DirectorPesca = lazy(() => import('./pages/DirectorPesca'));
const DirectorPosters = lazy(() => import('./pages/DirectorPosters'));
const DirectorDiary = lazy(() => import('./pages/DirectorDiary'));
const DirectorPremium = lazy(() => import('./pages/DirectorPremium'));
// 08/12/2026: quantas contas e de onde vieram (só a Conta Diretor)
const DirectorAccounts = lazy(() => import('./pages/DirectorAccounts'));
// o Correio do support@cineoracle.com (01/12/2026)
const DirectorMail = lazy(() => import('./pages/DirectorMail'));
const DirectorReports = lazy(() => import('./pages/DirectorReports'));
// As portas dos reels (05/12/2026; claude/ponte-reels.md): cineoracle.com/<palavra>
// abre o baralho da Persona sem cadastro. Endereço que não é porta volta para o
// Início (como antes, só que depois de perguntar ao banco).
const ReelDoor = lazy(() => import('./pages/ReelDoor'));
// O add-on do Stremio (10/12/2026; claude/stremio.md): a página que cria a
// chave da pessoa e instala as fileiras do CineOracle no Stremio.
const StremioAddon = lazy(() => import('./pages/StremioAddon'));
// 10/12/2026: privacidade, termos, excluir conta e créditos (públicas)
const Legal = lazy(() => import('./pages/Legal'));

// /oracle → home, levando junto o state do link (a Central dos Oráculos foi
// extinta em 02/11/2026).
function OracleRedirect() {
  const location = useLocation();
  return <Navigate to="/" replace state={location.state} />;
}

// 20/11/2026 (Protocolo Reborn, fecho): aqui morava o ScrollLockJanitor, que
// soltava a rolagem depois de cada troca de página porque cada modal travava
// por conta própria e, com dois abertos, um devolvia a trava do outro (a
// página seguinte nascia sem rolar). Hoje só a pilha de camadas escreve essa
// trava (src/overlays/stack.ts) e não há mais o que consertar depois.

// O porteiro do Guia dos Oráculos (01/12/2026; claude/guia-dos-oraculos.md).
// Só lê uma marca do aparelho: quem já se formou, desligou ou é veterano nunca
// baixa o guia de novo. Os outros baixam o guia depois que a primeira tela
// assentou (2,5 s); ele mesmo pergunta ao banco e decide. Os Ajustes do Perfil
// religam (o aviso cineoracle:guide faz o porteiro olhar de novo).
function GuideGate() {
  const { user } = useAuth();
  const [late, setLate] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), 2500);
    const again = () => setRound((n) => n + 1);
    window.addEventListener('cineoracle:guide', again);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('cineoracle:guide', again);
    };
  }, []);
  if (!user || !late) return null;
  let end: string | null = null;
  try {
    end = window.localStorage.getItem(`cineoracle:guide-end:${user.id}`);
  } catch {
    // sem armazenamento: o guia pergunta ao banco
  }
  if (end) return null;
  return (
    <Suspense fallback={null}>
      <OracleGuide key={round} userId={user.id} createdAt={user.created_at} />
    </Suspense>
  );
}

function App() {
  const { t } = useTranslation();

  // 18/11/2026 (Reborn, pacote): o registro do service worker saiu daqui para o
  // main.tsx (depois da primeira tela útil, no ocioso; ver lib/serviceWorker.tsx).

  return (
    <AuthProvider>
      {/* 18/11/2026 (Reborn, onda 2a): a camada de dados (src/lib/data). Fica
          dentro do AuthProvider porque precisa saber quem está logado: ao trocar
          de conta, o que era da pessoa anterior sai da memória e do aparelho. */}
      <DataProvider>
      {/* Conta Diretor (16/11/2026): o papel vem do banco; ver lib/director.ts. */}
      <DirectorProvider>
      <ThemeProvider>
        <BrowserRouter future={{ v7_relativeSplatPath: true }}>
          {/* WhispersProvider precisa estar DENTRO do BrowserRouter agora —
              usa useLocation() pra decidir onde abrir o modal de sussurros
              quando uma notificação é clicada (Home vs. qualquer outra
              página), e useLocation só funciona dentro de um Router. */}
          <WhispersProvider>
          {/* Evento sazonal no ar (Halloween, Natal…): painel da home,
              decoração do site e dos perfis, comemoração das tags. */}
          <SeasonalEventProvider>
          {/* 18/11/2026 (Protocolo Reborn, onda 2a): o anfitrião único de camadas
              (src/overlays). Uma pilha só para o z-index, o Esc, a trava de
              rolagem e o voltar das gavetas. Fica dentro do roteador e dos
              provedores acima porque as camadas que ele desenha os usam. */}
          <OverlayProvider registry={OVERLAYS}>
          <div className="min-h-screen pt-[calc(env(safe-area-inset-top)+3.5rem)]">
            <PageBackground />
            <SeasonalBackdrop />
            <Navbar />
            <WhispersNotificationPopup />
            {/* Fichas voadoras (02/11/2026): a ficha do Poster Jackpot que às vezes
                atravessa a tela — rara, no máximo uma por dia (o banco decide). */}
            <Suspense fallback={null}>
              <FlyingChip />
            </Suspense>
            <GuideGate />
            <main>
              {/* 18/11/2026 (otimização): se uma tela quebrar ou o pedaço dela não
                  chegar (ex.: deploy com o site aberto), o aviso fica só aqui, em
                  vez da tela branca. Ver components/RouteErrorBoundary.tsx. */}
              <RouteErrorBoundary>
              <Suspense fallback={<GlassLoader fullPage size="lg" label={t('common.loading')} />}>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/confirmar" element={<ConfirmEmail />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/" element={<Home />} />
                  <Route path="/category/:category" element={<CategoryMovies />} />
                  <Route path="/library" element={<ProtectedRoute><Library /></ProtectedRoute>} />
                  <Route path="/add-movies" element={<ProtectedRoute><AddMovies /></ProtectedRoute>} />
                  <Route path="/lists" element={<ProtectedRoute><PersonalLists /></ProtectedRoute>} />
                  <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                  <Route path="/profile/:username" element={<UserProfile />} />
                  <Route path="/community" element={<ProtectedRoute><Community /></ProtectedRoute>} />
                  <Route path="/jornal" element={<ProtectedRoute><Jornal /></ProtectedRoute>} />
                  <Route path="/jornal/:number" element={<ProtectedRoute><Jornal /></ProtectedRoute>} />
                  {/* A Central dos Oráculos foi extinta em 02/11/2026: as portas dela
                      (Biblioteca dos Oráculos, Poster Jackpot e Persona) moram na home.
                      Links antigos para /oracle voltam para lá, com o state junto
                      (ex.: { openJackpot: 'trades' }). */}
                  <Route path="/oracle" element={<OracleRedirect />} />
                  {/* 09/11/2026: o Acervo (o olho da barra e a porta da home) é a
                      Mesa dos Oráculos; os endereços da Mesa de cartas e da
                      Biblioteca antiga abrem o Acervo com o mesmo filtro. */}
                  <Route path="/oracle/acervo" element={<ProtectedRoute><OracleAcervo /></ProtectedRoute>} />
                  <Route path="/oracle/mesa" element={<ProtectedRoute><OracleAcervoRedirect /></ProtectedRoute>} />
                  <Route path="/oracle/libraries" element={<ProtectedRoute><OracleAcervoRedirect /></ProtectedRoute>} />
                  <Route path="/oracle/duel" element={<ProtectedRoute><OracleDuel /></ProtectedRoute>} />
                  {/* Salas secretas (Clube do Terror…): ver lib/secretRooms.ts */}
                  <Route path="/sala/:roomKey" element={<ProtectedRoute><SecretRoom /></ProtectedRoute>} />
                  {/* Pôster Poker (03/11/2026): o jogo em /poster-poker; o /blefe antigo redireciona lá dentro. */}
                  <Route path="/poster-poker/*" element={<ProtectedRoute><Blefe /></ProtectedRoute>} />
                  <Route path="/blefe/*" element={<ProtectedRoute><Blefe /></ProtectedRoute>} />
                  {/* Curadoria do catálogo de pôsteres (04/11/2026): ver pages/PosterCuration.tsx. */}
                  <Route path="/curadoria/posteres" element={<ProtectedRoute><PosterCuration /></ProtectedRoute>} />
                  <Route path="/diretor" element={<ProtectedRoute><DirectorPanel /></ProtectedRoute>} />
                  <Route path="/diretor/prateleiras" element={<ProtectedRoute><DirectorShelves /></ProtectedRoute>} />
                  <Route path="/diretor/pesca" element={<ProtectedRoute><DirectorPesca /></ProtectedRoute>} />
                  <Route path="/diretor/posteres" element={<ProtectedRoute><DirectorPosters /></ProtectedRoute>} />
                  <Route path="/diretor/premium" element={<ProtectedRoute><DirectorPremium /></ProtectedRoute>} />
                  <Route path="/diretor/contas" element={<ProtectedRoute><DirectorAccounts /></ProtectedRoute>} />
                  <Route path="/diretor/diario" element={<ProtectedRoute><DirectorDiary /></ProtectedRoute>} />
                  <Route path="/diretor/correio" element={<ProtectedRoute><DirectorMail /></ProtectedRoute>} />
                  <Route path="/diretor/denuncias" element={<ProtectedRoute><DirectorReports /></ProtectedRoute>} />
                  <Route path="/premium" element={<ProtectedRoute><Premium /></ProtectedRoute>} />
                  <Route path="/premium/success" element={<ProtectedRoute><PremiumSuccess /></ProtectedRoute>} />
                  <Route path="/stremio" element={<ProtectedRoute><StremioAddon /></ProtectedRoute>} />
                  {['/privacidade', '/privacy', '/termos', '/terms', '/excluir-conta', '/delete-account', '/sobre', '/about'].map((path) => (
                    <Route key={path} path={path} element={<Legal />} />
                  ))}
                  {/* As portas dos reels (05/12/2026): /esquecer, /oraculo… Os caminhos
                      fixos acima ganham sempre (o roteador escolhe o mais específico). */}
                  <Route path="/:slug" element={<ReelDoor />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              </RouteErrorBoundary>
            </main>
            {/* "Instalar o app" só faz sentido no navegador. */}
            {!IS_NATIVE_APP && <InstallPrompt />}
          </div>
          </OverlayProvider>
          </SeasonalEventProvider>
          </WhispersProvider>
        </BrowserRouter>
        <Toaster
          position="bottom-right"
          // co-hot-toaster: no celular sobe acima da barra de navegação
          // (src/styles/mobile-dock.css).
          containerClassName="co-hot-toaster"
          // z-index padrão da biblioteca é 9999 — menor que vários
          // modais do site (os de review, por exemplo, usam z-[10000]
          // e z-[10001]). Um toast escondido atrás de um modal aberto é
          // pior que inútil, já que a mensagem simplesmente não pode
          // ser lida. Notificação transitória deve sempre ficar por
          // cima de qualquer coisa que esteja aberta na tela.
          containerStyle={{ zIndex: 99999 }}
          toastOptions={{ style: { zIndex: 99999 } }}
        />
        {/* O site usa DUAS bibliotecas de notificação: react-hot-toast e
            sonner (20 arquivos, ~107 chamadas — erros de checkout, do
            Duelo, validação de username, "adicionado à biblioteca"...).
            Só o Toaster do react-hot-toast estava montado, então TODAS as
            notificações do sonner eram disparadas e nunca apareciam. Mesma
            posição e sempre acima de qualquer modal aberto. */}
        <SonnerToaster
          position="bottom-right"
          style={{ zIndex: 99999 }}
          toastOptions={{ style: { zIndex: 99999 } }}
        />
      </ThemeProvider>
      </DirectorProvider>
      </DataProvider>
    </AuthProvider>
  );
}

export default App;