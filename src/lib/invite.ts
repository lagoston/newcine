import toast from 'react-hot-toast';
import { supabase } from './supabase';
import { IS_NATIVE_APP } from './platform';
import i18n from '../i18n';

// Convites (31/10/2026): quem cria a conta pelo link de alguém ganhava 3
// fichas especiais do Poster Jackpot, e quem convidou também.
//
// 11/12/2026 (Bruno: "Vamos dar sim o robô pipoqueiro, para os dois"): o
// convite de amigo não dá mais fichas; os dois ganham o Robô Pipoqueiro (e
// quem convida ganha o Zima Blue com o 2º amigo), sem limite de amigos. O
// convite vai com o cartaz do robô (invitePoster.ts). O convite de campanha
// (o QUERO do reel) continua com as fichas.
//
// 12/12/2026 (Bruno: "Apenas é mais um convite de amigos qualquer que libera o
// robo em questão independente da ordem que foi feito"): cada convite libera
// o seu personagem, para os dois. O do cartão do Zima Blue no aquário leva
// &premio=zima no link e dá o Zima Blue; os outros dão o robô. A ordem dos
// amigos não conta mais (migração 20261212030000).
//
// Caminho do código:
//   1. o link é https://www.cineoracle.com/auth?signup=true&convite=<código>;
//      ao abrir o site, captureInviteFromUrl() guarda o código neste
//      navegador e tira o parâmetro da barra de endereço;
//   2. no cadastro, o código vai junto (raw_user_meta_data.invite_code), e o
//      prêmio do link, se for o Zima Blue (invite_prize);
//   3. quando o e-mail é confirmado, o banco credita os dois (gatilho
//      zz_jackpot_invite_on_confirm). No primeiro login o site ainda chama
//      redeem_invite como segunda chance, e avisa a pessoa.

const KEY = 'cineoracle:invite';
const PRIZE_KEY = 'cineoracle:invite-prize';
export type InvitePrize = 'robot' | 'zima';
const MAX_AGE = 30 * 86400000;
export const SITE_URL = 'https://www.cineoracle.com';
export const INVITE_REWARD = 3;

const clean = (code: string | null | undefined) => (code || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);

export function captureInviteFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const code = clean(url.searchParams.get('convite'));
    if (!code) return;
    window.localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
    // 12/12/2026: o prêmio vem junto com o código (o último link aberto vale)
    // 12/12/2026 (Bruno: "Os novos convites do robo pipoqueiro e do zima sao
    // outros convites, não é para mistura-los"): `premio=robo` e `premio=zima`
    // são os convites dos personagens; sem `premio` é o convite do Jackpot (fichas)
    const premio = url.searchParams.get('premio');
    if (premio === 'zima' || premio === 'robo') window.localStorage.setItem(PRIZE_KEY, premio === 'zima' ? 'zima' : 'robot');
    else window.localStorage.removeItem(PRIZE_KEY);
    url.searchParams.delete('convite');
    url.searchParams.delete('premio');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // sem armazenamento: o convite não é guardado
  }
}

// A primeira origem (08/12/2026, para a Sala do Diretor saber de onde vêm as
// contas): quem chega por um link com ?r= (ig-bio, story, tt-01…) fica com
// essa origem neste navegador por 30 dias; a primeira vale, as outras não
// sobrescrevem. O cadastro normal manda origem 'site' + origem_ref (lib/auth);
// a porta dos reels manda a própria (lib/reelDoor). O ?r= fica na barra: a
// porta também lê.
const ORIGIN_KEY = 'cineoracle:origem';
const cleanRef = (ref: string | null | undefined) => {
  const value = (ref || '').trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : '';
};

export function captureOriginFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const ref = cleanRef(new URL(window.location.href).searchParams.get('r'));
    if (!ref || getPendingOrigin()) return;
    window.localStorage.setItem(ORIGIN_KEY, JSON.stringify({ ref, path: window.location.pathname.slice(0, 60), at: Date.now() }));
  } catch {
    // sem armazenamento: a origem não é guardada
  }
}

export function getPendingOrigin(): string | null {
  try {
    const raw = window.localStorage.getItem(ORIGIN_KEY);
    if (!raw) return null;
    const { ref, at } = JSON.parse(raw) as { ref?: string; at?: number };
    if (!ref || !at || Date.now() - at > MAX_AGE) {
      window.localStorage.removeItem(ORIGIN_KEY);
      return null;
    }
    return cleanRef(ref) || null;
  } catch {
    return null;
  }
}

// 12/12/2026: qual personagem o convite guardado dá (sem convite, nenhum).
export function getPendingInvitePrize(): InvitePrize | null {
  if (!getPendingInvite()) return null;
  try {
    const prize = window.localStorage.getItem(PRIZE_KEY);
    return prize === 'zima' || prize === 'robot' ? prize : null;
  } catch {
    return null;
  }
}

// o que vai no cadastro junto com o código
export function pendingInviteMeta(): { invite_code?: string; invite_prize?: InvitePrize } {
  const code = getPendingInvite();
  if (!code) return {};
  const prize = getPendingInvitePrize();
  return prize ? { invite_code: code, invite_prize: prize } : { invite_code: code };
}

export function getPendingInvite(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const { code, at } = JSON.parse(raw) as { code?: string; at?: number };
    if (!code || !at || Date.now() - at > MAX_AGE) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return clean(code) || null;
  } catch {
    return null;
  }
}

// 08/12/2026: a porta de um reel com convite de campanha (cineoracle.com/quero)
// guarda o código como se a pessoa tivesse chegado pelo link do convite. Um
// convite que já estava guardado (o link de um amigo) continua valendo.
export function rememberInvite(code: string | null | undefined) {
  const value = clean(code);
  if (!value || getPendingInvite()) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code: value, at: Date.now() }));
    window.localStorage.removeItem(PRIZE_KEY);
  } catch {
    // sem armazenamento: o convite não é guardado
  }
}

export function clearPendingInvite() {
  try {
    window.localStorage.removeItem(KEY);
    window.localStorage.removeItem(PRIZE_KEY);
  } catch {
    // nada a limpar
  }
}

// sem `prize`, o link é o do convite do Jackpot (3 fichas para cada um)
export const inviteLink = (code: string, prize?: InvitePrize) =>
  `${SITE_URL}/auth?signup=true&convite=${encodeURIComponent(code)}${prize === 'zima' ? '&premio=zima' : prize === 'robot' ? '&premio=robo' : ''}`;

// Quantos convites cada pessoa tem (o banco é quem manda; isto é só a reserva).
export const INVITE_LIMIT = 3;

export interface MyInvite {
  code: string;
  link: string;
  joined: number;
  rewarded: number;
  // 18/11/2026 (pedido do Bruno): cada pessoa tem 3 convites, para sempre.
  // left = quantos ainda rendem fichas (servidor antigo: assume o limite inteiro).
  limit: number;
  left: number;
}

export async function getMyInvite(): Promise<MyInvite> {
  const { data, error } = await supabase.rpc('get_my_invite');
  if (error) throw error;
  const raw = (data || {}) as { code?: string; joined?: number; rewarded?: number; limit?: number; left?: number };
  const code = raw.code || '';
  const limit = Number(raw.limit) || INVITE_LIMIT;
  const rewarded = Number(raw.rewarded) || 0;
  const left = raw.left === undefined ? Math.max(0, limit - rewarded) : Math.max(0, Number(raw.left) || 0);
  return { code, link: inviteLink(code), joined: Number(raw.joined) || 0, rewarded, limit, left };
}

// campaign (08/12/2026): um código de campanha (o QUERO do reel), sem
// padrinho; o aviso do cadastro fala do convite especial, não de um amigo.
export interface InvitePreview {
  username: string;
  avatar_url: string | null;
  campaign?: boolean;
  reward?: number;
}

export async function getInvitePreview(code: string): Promise<InvitePreview | null> {
  const { data, error } = await supabase.rpc('get_invite_preview', { p_code: code });
  return error || !data ? null : (data as InvitePreview);
}

// Segunda chance no login: só quando há um convite guardado neste navegador.
let redeeming = false;
export async function redeemPendingInvite() {
  const code = getPendingInvite();
  if (!code || redeeming) return;
  redeeming = true;
  try {
    const { data, error } = await supabase.rpc('redeem_invite', { p_code: code });
    if (error) return; // tenta de novo no próximo login
    clearPendingInvite();
    const res = (data || {}) as { status?: string; inviter?: string | null; campaign?: boolean; reward?: number; prize?: string };
    if (res.status === 'ok') {
      const count = Number(res.reward) || INVITE_REWARD;
      const friend = res.prize === 'zima' ? 'invite.redeemedZima' : res.prize === 'robot' ? 'invite.redeemedRobot' : 'invite.redeemed';
      toast.success(res.campaign ? i18n.t('invite.redeemedCampaign', { count }) : i18n.t(friend, { name: res.inviter || '', count }), { duration: 6000 });
    }
  } finally {
    redeeming = false;
  }
}

// Compartilhar o convite: folha do Android no app, Web Share no celular,
// senão copia o link. 11/12/2026: onde dá para mandar arquivo, o convite vai
// com o cartaz do robô (o link vai dentro do texto, porque com arquivo alguns
// apps descartam o endereço).
// 12/12/2026: poster = qual cartaz vai junto (o do robô ou o do Zima Blue),
// e o texto fala do personagem daquele convite.
// 12/12/2026: sem `poster` é o convite do Jackpot, que vai só com o texto das
// fichas; o do Robô Pipoqueiro e o do Zima Blue vão com o cartaz de cada um.
export async function shareInvite(link: string, poster?: InvitePrize): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const text = i18n.t(poster === 'zima' ? 'invite.shareTextZima' : poster === 'robot' ? 'invite.shareTextRobot' : 'invite.shareText', { count: INVITE_REWARD });
  const title = 'CineOracle';
  if (poster) {
    try {
      const { sharePosterInvite } = await import('./invitePoster');
      const route = await sharePosterInvite(i18n.language || 'pt', { title, text: `${text} ${link}`, dialogTitle: i18n.t('invite.shareDialog') }, poster);
      if (route) return route;
    } catch (error) {
      console.error('Convite (cartaz):', error);
    }
  }
  try {
    if (IS_NATIVE_APP) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url: link, dialogTitle: i18n.t('invite.shareDialog') });
      return 'shared';
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url: link });
      return 'shared';
    }
  } catch (error) {
    const name = (error as { name?: string })?.name || '';
    const message = String((error as { message?: string })?.message || '');
    if (name === 'AbortError' || /cancel/i.test(message)) return 'cancelled';
  }
  return (await copyInvite(link)) ? 'copied' : 'failed';
}

export async function copyInvite(link: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = link;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}
