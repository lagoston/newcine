// Os textos da trilha da semana (10/12/2026). Moram aqui, e não em
// locales/*.json, porque a casca do site está no limite do orçamento
// (check:size) e a trilha só aparece na gaveta do Jackpot, que já é carregada
// sob demanda.
import { useTranslation } from 'react-i18next';
import type { PullChip, TrailPrize } from '../../lib/posterJackpot';

const pt = {
  title: 'Trilha da semana',
  weekOf: (week: number) => `Semana ${week} de 4`,
  listAria: (week: number) => `Trilha da semana ${week}: os 7 dias`,
  stepAria: (day: number, state: 'done' | 'today' | 'next') =>
    `Dia ${day}: ${state === 'done' ? 'feito' : state === 'today' ? 'hoje' : 'por vir'}`,
  prizeAria: (prize: string) => `Dia 7: ${prize}`,
  prize: (p: TrailPrize) =>
    p.kind === 'legend' ? 'uma ficha lendária' : p.amount === 1 ? '1 ficha especial' : `${p.amount} fichas especiais`,
  progress: (done: number) => (done === 0 ? 'Nenhum dia ainda nesta semana.' : done === 1 ? '1 de 7 dias seguidos.' : `${done} de 7 dias seguidos.`),
  seventh: (prize: string) => `No 7º dia, no lugar da ficha comum: ${prize}.`,
  next: (week: number, prize: string) => `Depois, a semana ${week} dá ${prize}.`,
  broken: 'Um dia passou sem a ficha do dia: a semana recomeçou do dia 1.',
  todayDone: 'A ficha de hoje já está na trilha. Amanhã tem outra.',
  claimToday: 'Pegar a ficha de hoje',
  rule: 'Pegue a ficha do dia em 7 dias seguidos. Perdeu um dia? A semana recomeça do dia 1, mas a semana liberada continua.',
  claimError: 'Não deu para pegar a ficha agora. Tente de novo.',
  // a recompensa do 7º dia, no topo da aba Missões
  rewardTitle: (kind: PullChip, amount: number) =>
    kind === 'legend' ? 'Ficha lendária!' : amount === 1 ? 'Ficha especial!' : `${amount} fichas especiais!`,
  rewardBody: (week: number | undefined) =>
    week ? `Você completou a semana ${week} da trilha. A próxima já está liberada.` : 'Você completou a semana da trilha. A próxima já está liberada.',
  rewardCount: (kind: PullChip, count: number) =>
    kind === 'legend'
      ? count === 1 ? 'Agora você tem 1 ficha lendária' : `Agora são ${count} fichas lendárias`
      : count === 1 ? 'Agora você tem 1 ficha especial' : `Agora são ${count} fichas especiais`,
};

type TrailCopy = typeof pt;

const en: TrailCopy = {
  title: 'Weekly trail',
  weekOf: (week) => `Week ${week} of 4`,
  listAria: (week) => `Week ${week} trail: the 7 days`,
  stepAria: (day, state) => `Day ${day}: ${state === 'done' ? 'done' : state === 'today' ? 'today' : 'to come'}`,
  prizeAria: (prize) => `Day 7: ${prize}`,
  prize: (p) => (p.kind === 'legend' ? 'a legendary chip' : p.amount === 1 ? '1 special chip' : `${p.amount} special chips`),
  progress: (done) => (done === 0 ? 'No days yet this week.' : `${done} of 7 days in a row.`),
  seventh: (prize) => `On day 7, instead of the regular chip: ${prize}.`,
  next: (week, prize) => `Then week ${week} gives ${prize}.`,
  broken: 'A day went by without the daily chip: the week started over from day 1.',
  todayDone: "Today's chip is already on the trail. Another one tomorrow.",
  claimToday: "Get today's chip",
  rule: 'Grab the daily chip 7 days in a row. Missed a day? The week starts over from day 1, but the unlocked week stays unlocked.',
  claimError: "Couldn't get the chip right now. Try again.",
  rewardTitle: (kind, amount) => (kind === 'legend' ? 'Legendary chip!' : amount === 1 ? 'Special chip!' : `${amount} special chips!`),
  rewardBody: (week) =>
    week ? `You finished week ${week} of the trail. The next one is already unlocked.` : 'You finished the week of the trail. The next one is already unlocked.',
  rewardCount: (kind, count) =>
    kind === 'legend'
      ? count === 1 ? 'You now have 1 legendary chip' : `You now have ${count} legendary chips`
      : count === 1 ? 'You now have 1 special chip' : `You now have ${count} special chips`,
};

export function useTrailCopy(): TrailCopy {
  const { i18n } = useTranslation();
  return (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en') ? en : pt;
}
