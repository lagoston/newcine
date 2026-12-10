// Os textos de denunciar e bloquear (10/12/2026). Moram aqui, e não em
// locales/*.json, porque a casca do site está no limite do orçamento
// (check:size) e estes textos só são usados em pedaços que já são carregados
// sob demanda (perfil de outra pessoa, resenhas, sussurros, configurações).
import { useTranslation } from 'react-i18next';
import type { ReportKind, ReportReason } from '../../lib/safety';

const pt = {
  report: 'Denunciar',
  reportProfile: 'Denunciar perfil',
  reportAria: 'Denunciar este conteúdo',
  block: 'Bloquear',
  unblock: 'Desbloquear',
  blocked: 'Bloqueado',
  more: 'Mais opções',
  sheetTitle: {
    user: 'Denunciar perfil',
    review: 'Denunciar resenha',
    whisper: 'Denunciar mensagem',
    story_comment: 'Denunciar comentário',
    ai_text: 'Denunciar texto do Oráculo',
  } as Record<ReportKind, string>,
  sheetSubtitle: 'A denúncia é anônima: a outra pessoa não fica sabendo quem denunciou.',
  aiSubtitle: 'Textos do Oráculo são gerados por IA. Conte o que está errado ou ofensivo.',
  whoLabel: (username: string) => `De @${username}`,
  reasonLabel: 'O que está acontecendo?',
  reasons: {
    spam: 'Spam ou propaganda',
    harassment: 'Assédio ou bullying',
    hate: 'Discurso de ódio',
    sexual: 'Conteúdo sexual',
    violence: 'Violência ou ameaça',
    minor_safety: 'Risco a criança ou adolescente',
    impersonation: 'Fingindo ser outra pessoa',
    misinformation: 'Informação falsa ou enganosa',
    other: 'Outro motivo',
  } as Record<ReportReason, string>,
  detailsLabel: 'Quer contar mais? (opcional)',
  detailsPlaceholder: 'O que a moderação precisa saber',
  send: 'Enviar denúncia',
  sending: 'Enviando…',
  cancel: 'Cancelar',
  close: 'Fechar',
  sentTitle: 'Denúncia enviada',
  sentBody: 'Obrigado. A moderação do CineOracle vai olhar e tomar as medidas necessárias.',
  duplicateBody: 'Você já tinha denunciado isto. A denúncia continua na fila da moderação.',
  blockOffer: (username: string) => `Quer também bloquear @${username}?`,
  error: 'Não deu para enviar agora. Tente de novo.',
  limit: 'Você enviou muitas denúncias hoje. Tente de novo amanhã.',
  blockAsk: (username: string) =>
    `Bloquear @${username}? Vocês deixam de ser amigos, nenhum dos dois consegue mandar pedido de amizade ou sussurro, e as resenhas e comentários de um somem para o outro. Dá para desbloquear nas Configurações.`,
  blockDone: (username: string) => `@${username} foi bloqueado.`,
  unblockDone: (username: string) => `@${username} foi desbloqueado.`,
  blockError: 'Não deu para bloquear agora.',
  blockedBanner: (username: string) => `Você bloqueou @${username}.`,
  blockedListTitle: 'Contas bloqueadas',
  blockedListEmpty: 'Você não bloqueou ninguém.',
  blockedListHint: 'Quem você bloqueia não consegue te mandar pedido de amizade nem sussurros, e as resenhas de um somem para o outro.',
};

const en: typeof pt = {
  report: 'Report',
  reportProfile: 'Report profile',
  reportAria: 'Report this content',
  block: 'Block',
  unblock: 'Unblock',
  blocked: 'Blocked',
  more: 'More options',
  sheetTitle: {
    user: 'Report profile',
    review: 'Report review',
    whisper: 'Report message',
    story_comment: 'Report comment',
    ai_text: 'Report Oracle text',
  },
  sheetSubtitle: 'Reports are anonymous: the other person won’t know who reported them.',
  aiSubtitle: 'Oracle texts are AI-generated. Tell us what is wrong or offensive.',
  whoLabel: (username: string) => `By @${username}`,
  reasonLabel: 'What is happening?',
  reasons: {
    spam: 'Spam or advertising',
    harassment: 'Harassment or bullying',
    hate: 'Hate speech',
    sexual: 'Sexual content',
    violence: 'Violence or threats',
    minor_safety: 'Risk to a child or teenager',
    impersonation: 'Pretending to be someone else',
    misinformation: 'False or misleading information',
    other: 'Something else',
  },
  detailsLabel: 'Want to tell us more? (optional)',
  detailsPlaceholder: 'What moderation should know',
  send: 'Send report',
  sending: 'Sending…',
  cancel: 'Cancel',
  close: 'Close',
  sentTitle: 'Report sent',
  sentBody: 'Thank you. CineOracle moderation will review it and take the necessary action.',
  duplicateBody: 'You had already reported this. It is still in the moderation queue.',
  blockOffer: (username: string) => `Do you also want to block @${username}?`,
  error: 'Couldn’t send it right now. Please try again.',
  limit: 'You have sent too many reports today. Try again tomorrow.',
  blockAsk: (username: string) =>
    `Block @${username}? You stop being friends, neither of you can send friend requests or whispers, and each other’s reviews and comments disappear. You can unblock in Settings.`,
  blockDone: (username: string) => `@${username} was blocked.`,
  unblockDone: (username: string) => `@${username} was unblocked.`,
  blockError: 'Couldn’t block right now.',
  blockedBanner: (username: string) => `You blocked @${username}.`,
  blockedListTitle: 'Blocked accounts',
  blockedListEmpty: 'You haven’t blocked anyone.',
  blockedListHint: 'People you block can’t send you friend requests or whispers, and each other’s reviews disappear.',
};

export type SafetyCopy = typeof pt;

export function useSafetyCopy(): SafetyCopy {
  const { i18n } = useTranslation();
  return (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en') ? en : pt;
}

// Os motivos que fazem sentido para cada tipo de conteúdo.
export const REASONS_BY_KIND: Record<ReportKind, ReportReason[]> = {
  user: ['spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'impersonation', 'other'],
  review: ['spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'other'],
  whisper: ['spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'other'],
  story_comment: ['spam', 'harassment', 'hate', 'sexual', 'violence', 'minor_safety', 'other'],
  ai_text: ['misinformation', 'hate', 'sexual', 'violence', 'harassment', 'other'],
};
