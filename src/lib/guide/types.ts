// Os tipos do Guia dos Oráculos (01/12/2026). Ver claude/guia-dos-oraculos.md.

import type { MoodKey } from '../moods';

export type GuideWho = 'bogart' | 'fincher' | 'cypher';

export type TipId =
  | 'chegada'
  | 'chegada-volta'
  | 'titulo'
  | 'nota'
  | 'watch'
  | 'duvida'
  | 'ovo'
  | 'olho'
  | 'letras'
  | 'cobra'
  | 'raposa'
  | 'biblioteca'
  | 'importar'
  | 'quarto'
  | 'maquina'
  | 'palpite'
  | 'comunidade'
  | 'perfil'
  | 'fora'
  | 'humores'
  // 02/12/2026: o pergaminho de boas-vindas e a dica da busca demonstrada
  | 'boasvindas'
  | 'busca'
  // 02/12/2026, 15h: a reação ao humor escolhido no Acervo e "nós três" (trocar de oráculo)
  | 'humor'
  | 'trocar';

export interface GuideLines {
  tips: Record<TipId, string>;
  formatura: [string, string, string];
  bye: Record<GuideWho, string>;
  names: Record<GuideWho, string>;
  ui: { show: string; ok: string; later: string; enough: string; bye: string; region: string };
  // o pergaminho de boas-vindas (02/12/2026)
  welcome: { title: string; lead: string; roles: Record<GuideWho, string>; start: string; skip: string };
  // o que o Sapo digita na busca para mostrar como ela funciona
  demo: string;
  // a reação ao humor tocado no Acervo, dita pelo oráculo da aba (uma por humor)
  humor: Record<MoodKey, string>;
  // "nós três": o oráculo da aba diz o que guarda e pede um toque nos outros
  trocar: Record<GuideWho, string>;
}

// o que get_guide_state devolve
export interface GuideState {
  rated: number;
  watch: number;
  shelf: number;
  moods: number;
  persona: boolean;
  createdAt: string | null;
  seen: string[];
  off: boolean;
  done: boolean;
  firstAt: string | null;
}
