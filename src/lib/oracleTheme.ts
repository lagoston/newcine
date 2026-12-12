import type React from 'react';
import { gameOfTagName, type GameId } from './tags';

// Sistema visual do CineOracle — fonte única de verdade para cores, fonte
// e os três oráculos. Toda tela redesenhada importa daqui, pra que o site
// inteiro fale a mesma língua visual da home de visitante.
//
// Origem de cada cor: o papel creme e as cores dos bichos vêm direto das
// cartas dos oráculos (arte própria do app); o fundo é um violeta-noite
// (não preto) pra combinar com o violeta/fúcsia da marca.

export const NIGHT = '#120D22';   // fundo das páginas
export const VELVET = '#1C1433';  // superfícies elevadas (campos, pôsteres, selos)
export const PAPER = '#F3EAD3';   // texto principal no escuro / faixas "papel"
export const INK = '#221B36';     // texto sobre papel
export const MIST = '#BDB4D6';    // texto secundário no escuro

// Superfície dos blocos de um perfil (Números, Década favorita, Atlas…).
// Nos perfis, a página define --co-surface com a cor do banner do dono
// (lib/banners.ts → getBannerTone); fora deles vale o VELVET de sempre.
export const SURFACE_VAR = '--co-surface';
export const SURFACE = `var(${SURFACE_VAR}, ${VELVET})`;
// A mesma cor, translúcida, para os painéis de vidro (glassPanel). A página
// do perfil define as duas a partir do banner do dono (surfaceVars).
export const SURFACE_GLASS_VAR = '--co-surface-glass';
export const SURFACE_GLASS = `var(${SURFACE_GLASS_VAR}, rgba(28,20,51,0.56))`;

// Fundo padrão de página: noite com um brilho violeta no canto superior.
export const NIGHT_BACKGROUND = `radial-gradient(ellipse 80% 50% at 75% 0%, rgba(139,92,246,0.16), transparent 60%), ${NIGHT}`;

// Pixelify Sans é carregada no index.html; o fallback monoespaçado mantém
// o ar "blocado" enquanto a fonte não chega. Ligaduras desligadas: a
// ligadura "fi" dessa fonte faz "filme" ser lido como "Alme".
// "CineOracle Glyphs" vem primeiro e só cobre 2, 5, 7, L e Z (ver
// index.css): na Pixelify o 5 é igual ao S, o 7 parece um 1, o 2 e o Z
// parecem um S invertido e o L parece um J invertido em tamanho pequeno.
export const PIXEL_FONT_STACK = '"CineOracle Glyphs", "Pixelify Sans", ui-monospace, "SF Mono", Menlo, monospace';
// Texto de amostra pra document.fonts.load() baixar também a fonte dos
// glifos redesenhados antes de desenhar num canvas.
export const PIXEL_FONT_SAMPLE = 'Aa257LZ';

export const PIXEL: React.CSSProperties = {
  fontFamily: PIXEL_FONT_STACK,
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "clig" 0',
};

// Anel de foco padrão pra tudo que é clicável (teclado).
export const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300';

// Nome de uma obra embaixo do pôster (carrosséis, prateleiras, grades): no
// máximo duas linhas, com reticências, e sempre com a altura de duas linhas
// — assim o que vem depois (ano, nota, botão "Avaliar") fica alinhado em
// todos os cartões, com título curto ou comprido. Não junte com "block",
// "flex" ou "grid" na mesma className: o display deles anula o line-clamp.
export const POSTER_TITLE = 'line-clamp-2 min-h-[2.75em] leading-snug break-words';

// Faixa de cor de uma nota de 0 a 10 sobre o fundo noite — a mesma lógica
// das rating boxes: vermelho pras baixas, amarelo pras medianas, verde pras
// boas, rosa pro 10. `null` é "só na watchlist" (azul-céu, neutro).
export const ratingTone = (rating: number | null): { color: string; ring: string } => {
  if (rating === null) return { color: '#7DD3FC', ring: 'rgba(125,211,252,0.45)' };
  if (rating === 10) return { color: '#F9A8D4', ring: 'rgba(249,168,212,0.45)' };
  if (rating >= 7) return { color: '#86EFAC', ring: 'rgba(134,239,172,0.4)' };
  if (rating >= 4) return { color: '#FCD34D', ring: 'rgba(252,211,77,0.4)' };
  if (rating >= 1) return { color: '#FCA5A5', ring: 'rgba(252,165,165,0.4)' };
  return { color: MIST, ring: 'rgba(189,180,214,0.35)' };
};

// Cor de PREENCHIMENTO (barras, faixas) da mesma faixa de notas — tons mais
// fechados que os de ratingTone (que são pra texto), validados contra o
// fundo noite: todos com contraste >= 3:1 e distinguíveis entre si. Sempre
// acompanhados do número da nota (nunca só a cor).
const RATING_BAR = { low: '#D93A45', mid: '#C58300', good: '#30A46C', top: '#D6409F', zero: '#7A7196' };
export const ratingBarColor = (rating: number | null): string => {
  if (rating === null) return '#3B9BD1';
  if (rating === 10) return RATING_BAR.top;
  if (rating >= 7) return RATING_BAR.good;
  if (rating >= 4) return RATING_BAR.mid;
  if (rating >= 1) return RATING_BAR.low;
  return RATING_BAR.zero;
};

// "#RRGGBB" + opacidade → "rgba(r,g,b,a)", pra tingir fundos com a cor da nota.
export const withAlpha = (hex: string, alpha: number): string => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
};

// Como withAlpha, mas aceita também "hsl(h, s%, l%)" (o tom dos banners sem
// cor escolhida à mão vem assim).
export const colorWithAlpha = (color: string, alpha: number): string => {
  const hsl = color.match(/^hsl\((.+)\)$/i);
  if (hsl) return `hsla(${hsl[1]}, ${alpha})`;
  return withAlpha(color, alpha);
};

// Variáveis da superfície dos blocos de um perfil, a partir do tom do banner
// do dono: a sólida (SURFACE) e a translúcida dos painéis de vidro.
export const surfaceVars = (surface: string): React.CSSProperties =>
  ({ [SURFACE_VAR]: surface, [SURFACE_GLASS_VAR]: colorWithAlpha(surface, 0.56) }) as React.CSSProperties;

// Cor de cada bloco de estatística do perfil (o reflexo no vidro).
export const PROFILE_ACCENTS = {
  rated: '#A78BFA',
  time: '#38BDF8',
  genres: '#E879F9',
  directors: '#FB923C',
  gem: '#34D399',
  atlas: '#2DD4BF',
  pins: '#C084FC',
  essence: '#F472B6',
};

// Painel de vidro dos blocos de estatística do perfil: a superfície do
// perfil translúcida, um brilho fino no alto e o reflexo da cor do próprio
// painel (accent) no canto de cima e no contorno — cada bloco puxa a cor do
// que ele mostra.
//
// Sem backdrop-filter desde 13/10/2026: o desfoque do que está atrás
// (blur 16px + saturate) obrigava o navegador a refazer o desfoque de cada
// painel a cada quadro em que algo mexia na tela (um hover, a onda dos
// frascos, o globo), e no desktop isso atrasava o hover em quase 1 s. Atrás
// dos painéis só há manchas de luz já suaves (ProfileGlassAmbient), então a
// diferença visual é mínima; medido no perfil, o trabalho da GPU caiu de ~7 s
// para ~0,1 s a cada 2,5 s de tela parada.
export const glassPanel = (accent?: string): React.CSSProperties => ({
  background: [
    accent ? `radial-gradient(120% 95% at 100% 0%, ${colorWithAlpha(accent, 0.22)}, transparent 62%)` : '',
    accent ? `radial-gradient(90% 70% at 0% 100%, ${colorWithAlpha(accent, 0.1)}, transparent 70%)` : '',
    'linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.012) 55%)',
    SURFACE_GLASS,
  ]
    .filter(Boolean)
    .join(', '),
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.09)',
    `inset 0 0 0 1px ${accent ? colorWithAlpha(accent, 0.3) : 'rgba(243,234,211,0.1)'}`,
    '0 18px 40px -26px rgba(0,0,0,0.7)',
  ].join(', '),
});

// Cores das categorias de tag (pin ativo no perfil, abas e cartões do Tag
// Pins): básico = verde, tema = âmbar, comunidade = azul-céu, oráculo =
// rosa, jogos = vermelho, especial = preto com contorno claro.
export type TagCategory = 'basic' | 'theme' | 'community' | 'oracle' | 'games' | 'special';
// Jogos (03/11/2026, Poster Jackpot e Pôster Poker): um carmim escuro, o
// vermelho das cartas de copas (matiz 355°). 03/11/2026 (fase 3, pedido do
// Bruno): o vermelho-carta claro de antes (#FF4D63) a 15% sobre o violeta da
// noite virava quase o mesmo malva do rosa dos Oráculos. Agora o tingido é
// mais denso (35% na pílula) e o texto tem um tom quente (pêssego), longe do
// rosa frio (pink-200): a pílula lê vinho, a do Oráculo lê malva.
//   TAG_GAMES_RED        contornos, barras, ícones e tingidos (3,5:1 sobre NIGHT:
//                        serve para peças e traços, não para texto miúdo);
//   TAG_GAMES_RED_TEXT   texto sobre o tingido (9,7:1 na pílula sobre VELVET);
//   TAG_GAMES_RED_LABEL  texto miúdo na cor da categoria direto no escuro
//                        (7:1 sobre NIGHT) — o `label` de tagCategoryStyle.
export const TAG_GAMES_RED = '#D11A2A';
export const TAG_GAMES_RED_TEXT = '#FFD4CC';
export const TAG_GAMES_RED_LABEL = '#FF7A6E';
// 12/12/2026 (pedido do Bruno: "ajustar tambem a cor das tags com tons de
// vermelho diferente, salmão, etc."): cada jogo tem o seu vermelho. O Jackpot
// fica no carmim de sempre; o pôquer vai para um escarlate mais alaranjado; a
// pesca, para o salmão. Contraste conferido (pílula sobre VELVET / label sobre
// NIGHT): carmim 9,7:1 e 7,5:1; escarlate 9,2:1 e 8,2:1; salmão 7,8:1 e 9,9:1.
// As secretas usam a cor do jogo delas.
export const GAME_TAG_COLORS: Record<GameId, { pill: string; accent: string; label: string }> = {
  jackpot: { pill: 'bg-[#D11A2A]/35 text-[#FFD4CC] ring-1 ring-[#D11A2A]/60', accent: TAG_GAMES_RED, label: TAG_GAMES_RED_LABEL },
  poker: { pill: 'bg-[#E8452C]/35 text-[#FFE0D2] ring-1 ring-[#E8452C]/60', accent: '#E8452C', label: '#FF8A66' },
  fishing: { pill: 'bg-[#F28068]/30 text-[#FFE6DC] ring-1 ring-[#F28068]/60', accent: '#F28068', label: '#FFA48C' },
};
const tagCategoryBase = (category: string): { pill: string; accent: string } => {
  switch (category) {
    case 'games':
      return { pill: 'bg-[#D11A2A]/35 text-[#FFD4CC] ring-1 ring-[#D11A2A]/60', accent: TAG_GAMES_RED };
    case 'basic':
      return { pill: 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/30', accent: '#34D399' };
    case 'theme':
      return { pill: 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30', accent: '#FBBF24' };
    case 'community':
      return { pill: 'bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/30', accent: '#38BDF8' };
    case 'oracle':
      return { pill: 'bg-pink-500/15 text-pink-200 ring-1 ring-pink-400/30', accent: '#F472B6' };
    case 'special':
      return { pill: 'bg-black text-[#F3EAD3] ring-1 ring-white/30', accent: '#F3EAD3' };
    default:
      return { pill: 'bg-white/10 text-[#BDB4D6] ring-1 ring-white/15', accent: MIST };
  }
};
// `label`: a cor do texto miúdo na cor da categoria (título de seção, "Ativa no
// momento", contadores) — igual ao accent, menos em Jogos, cujo accent escuro
// não tem contraste para texto pequeno.
// `nameOrGame` (12/12/2026): o nome da tag de Jogos (ou o jogo), para a cor do
// jogo dela; sem ele, Jogos fica no carmim do Jackpot.
export const tagCategoryStyle = (category: string, nameOrGame?: string | null): { pill: string; accent: string; label: string } => {
  if (category === 'games') {
    const game = nameOrGame && nameOrGame in GAME_TAG_COLORS ? (nameOrGame as GameId) : gameOfTagName(nameOrGame);
    return GAME_TAG_COLORS[game ?? 'jackpot'];
  }
  const s = tagCategoryBase(category);
  return { ...s, label: s.accent };
};

export type OracleId = 'bogart' | 'fincher' | 'cypher';

export interface OracleCard {
  id: OracleId;
  name: string;
  img: string;     // carta pixel art (creme)
  avatar: string;  // retrato do oráculo em pixel (o mentor do Guia, na cor dele)
  color: string;   // cor do bicho, usada como informação (nome, brilho)
}

// 03/12/2026, pedido do Bruno: "Vamos deixar essas fotos default apenas para o
// propósito que elas foram cunhadas, representar usuários novos criados, e não
// os oráculos. Para representar os oráculos nas mais diversas camadas, vamos
// utilizar as versões 'pixeladas' que você criou". As fotos /avatar-*.webp
// ficam só para as contas novas; o oráculo é o mentor em pixel da Biblioteca
// dos Oráculos com os olhos do Guia (mentorArt.ts + guide/mascot.ts), na cor
// dele, num medalhão da mesma cor (public/oracles/*-v1.png, 27 × 27 pontos
// ampliados 8 vezes; ~0,5 KB cada, contra 57–90 KB das fotos).
export const ORACLES: OracleCard[] = [
  { id: 'bogart', name: 'Bogart', img: '/assets/BOGART.webp', avatar: '/oracles/bogart-v1.png', color: '#7BC25A' },
  { id: 'fincher', name: 'Fincher', img: '/assets/FINCHER.webp', avatar: '/oracles/fincher-v1.png', color: '#EE7A3E' },
  { id: 'cypher', name: 'Cypher', img: '/assets/CYPHER.webp', avatar: '/oracles/cypher-v1.png', color: '#E2C84A' },
];

export const ORACLE_BY_ID: Record<OracleId, OracleCard> = {
  bogart: ORACLES[0],
  fincher: ORACLES[1],
  cypher: ORACLES[2],
};

// O conjunto de cartas dos oráculos (profiles.card_style): troca o sufixo do
// arquivo — BOGART.webp (Clássico), BOGART4.webp (Verão), BOGART3.webp
// (Bloody Mary).
//
// 30/11/2026, pedido do Bruno: "a versão Yugh-Oh, que deve ser convertida em uma
// versão 'verão', ou descontraída, onde você lapidará as novas cartas com as
// características de design equivalentes as originais e a blood Mary". O
// conjunto Verão ficou no lugar do Yu-Gi-Oh!: no banco o valor continua
// 'yugioh' (é o que a coluna aceita e o que o aplicativo antigo grava), mas a
// arte é outra, em arquivo novo (…4.webp, desenhado por
// scripts/cosmetics/cartas-verao.py); os …2.webp saíram do site. A escolha
// passou do Personalizar do perfil para a Coleção do Pôster Poker
// (components/poker/game/CardSets.tsx) e, na mesa, o conjunto muda também o
// pano, o verso do baralho e as falas (lib/poker/client/cardSets.ts).
export type OracleCardStyle = 'default' | 'yugioh' | 'horror';
const CARD_STYLE_SUFFIX: Record<OracleCardStyle, string> = { default: '', yugioh: '4', horror: '3' };
export const oracleCardImage = (id: OracleId, style: string | null | undefined): string => {
  const suffix = CARD_STYLE_SUFFIX[(style as OracleCardStyle) ?? 'default'] ?? '';
  return `/assets/${id.toUpperCase()}${suffix}.webp`;
};
// A mesma carta em miniatura (240 px de largura, ~15 KB): para as vitrines
// que mostram várias de uma vez (a Coleção do pôquer, a página Premium).
export const oracleCardThumb = (id: OracleId, style: string | null | undefined): string => {
  const suffix = CARD_STYLE_SUFFIX[(style as OracleCardStyle) ?? 'default'] ?? '';
  return `/assets/cartas-mini/${id.toUpperCase()}${suffix}.webp`;
};
