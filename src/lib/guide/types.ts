// Os tipos do Guia dos Oráculos (01/12/2026). Ver claude/guia-dos-oraculos.md.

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
  | 'busca';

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
