// O e-mail das Transmissões dos Oráculos (03/12/2026).
//
// Pedido do Bruno: "com a mesma categoria de design que vem implementando, e
// da mesma maneira que programou visualmente os e-mail" (os da conta, em
// supabase/templates/). Por isso o mesmo chão: noite #120D22, cartão de veludo
// #1C1433, letra de pixel nos títulos, o ingresso de papel com o miolo escuro
// e o botão em degradê. E as mesmas defesas contra o modo escuro do Gmail no
// iPhone, que inverte até e-mail escuro (ver confirmar-cadastro.html): todo
// fundo também em background-image, todo texto claro dentro de gm-s/gm-d e
// <body class="body">.
//
// O que é da transmissão:
//   • em cima, a cena da obra (o fundo do TMDB) e o selo "Transmissão #01";
//   • a manchete em pixel e a prévia em itálico, como o olho de uma matéria;
//   • o texto em Georgia, letra de carta, com espaço de leitura;
//   • (desde 03/12/2026, 10h23) um GIF de um momento marcante da obra, entre
//     dois parágrafos, numa moldura de tela, com a legenda embaixo. O Bruno:
//     "não quero abusar muito, apenas um gif de algum momento marcante da série
//     que tenha relação com a transmissão". Um só;
//   • a assinatura do oráculo que transmite (o retrato em pixel e o que ele cuida);
//   • o ingresso da previsão: o pôster da obra, a pergunta e a nota escondida
//     ("?,?"), que só o site revela; o botão abre a obra no CineOracle, no menu
//     do título, onde a previsão aparece;
//   • embaixo, o link de sair da lista ({{{RESEND_UNSUBSCRIBE_URL}}}, que o
//     Resend troca pelo link de cada pessoa) e o crédito do TMDB.
// O essencial (texto, pergunta, botão e o sair) é texto: aparece mesmo com as
// imagens bloqueadas.
//
// Caixa de entrada (03/12/2026, 11h26). O Bruno: "nos meus e-mails registrados
// no CineOracle dos quais recebi as transmissões, ambos caíram no lixo
// eletrônico diretamente". O domínio está autenticado (SPF e DKIM do Resend,
// DMARC p=none); o que dava para mudar no e-mail, mudou, seguindo o guia do
// Resend e o do Gmail ("avoid hidden or manipulative content"):
//   • a prévia escondida perdeu o enchimento de caracteres invisíveis e o
//     texto de 1 px na cor do fundo (ficou só display:none);
//   • o rodapé pede para salvar o remetente nos contatos.
// O resto é reputação (ver claude/transmissoes.md, "Caixa de entrada").
//
// O jornal (03/12/2026, 13h25): a transmissão virou a edição semanal, "algo
// inspirado no estilo do jornal The News". Além da resenha, até 6 seções
// (notícia da semana, homenagem, extra; jornalShared.ts). Com seções, o e-mail
// ganha o "Nesta edição" (o índice, com o tempo de leitura) logo abaixo do olho
// da matéria, e as seções entram depois do ingresso da previsão, cada uma com o
// seu rótulo de emoji. O rodapé leva à edição no site (/jornal/NN).
//
// Citações e transmissões cruzadas (04/12/2026). O Bruno: "Adicionar
// referencia de transmissão anterior, que quando citada de uma maneira
// específica a torna clicavel para acessar a transmissão referida e uma
// transmissão cruzada, que permite conectar duas obras em uma mesma
// transmissão".
//   • "Transmissão #01" no texto (da resenha ou das seções) vira link para
//     /jornal/1, quando a #01 está em refs (a tela passa as anteriores
//     enviadas ou agendadas); no texto puro, o endereço vai entre parênteses;
//   • cruzada: o selo diz "Transmissão cruzada #02"; em cima, as cenas das
//     duas obras lado a lado com um × no meio; a linha das obras, o carimbo de
//     spoiler e o "Nesta edição" citam as duas; o ingresso mostra os dois
//     pôsteres, cada um com o seu "?,?", e a pergunta no plural; o botão (o
//     mesmo texto) leva à edição no site, onde cada um vê as duas previsões.
//
// Função pura: a tela do Diretor monta a prévia e o e-mail final com ela, e o
// banco guarda o resultado (a função de borda só entrega ao Resend).

import { SECTION_META, crossTitle, jornalUrl, linkHost, readingMinutes, refRegex, sectionFilled, sectionHeading, type JornalSection, type RefMap } from './jornalShared';

export type TransmissionOracle = 'bogart' | 'fincher' | 'cypher';
export type TransmissionMedia = 'movie' | 'tv';

// a segunda obra da transmissão cruzada (04/12/2026)
export interface CrossContent {
  mediaType: TransmissionMedia;
  tmdbId: number;
  titleName: string | null;
  titleYear: number | null;
  posterPath: string | null;
  backdropPath: string | null;
}

export interface TransmissionContent {
  number: number;
  headline: string;
  preview: string;
  body: string;
  mediaType: TransmissionMedia | null;
  tmdbId: number | null;
  titleName: string | null;
  titleYear: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  oracle: TransmissionOracle;
  // 03/12/2026 (pedido do Bruno: "Na versão do e-mail, a pergunta sempre será
  // [...] e o botão "Ver a previsão no CineOracle →""): a pergunta e o botão
  // do e-mail são fixos; os campos deixaram de existir no editor.
  // O carimbo de spoiler: a edição conta o que acontece na obra.
  spoiler?: boolean;
  // o GIF: o endereço da imagem, depois de qual parágrafo (1 = depois do
  // primeiro; maior que o total = no fim do texto), a legenda e o tamanho
  gifUrl?: string | null;
  gifAfter?: number | null;
  gifCaption?: string | null;
  gifWidth?: number | null;
  gifHeight?: number | null;
  // 04/12/2026, 17h28 (o Bruno: "faça com que o formato dos gifs introduzidos
  // nas transmissões sejam editáveis podendo redimensiona-los" e "adicione um
  // adicionador de leves filtros de cor rosa, roxo e dourado, apenas para poder
  // dar uma diferenciada quando repetir títulos"): o GIF em 30 a 100% da
  // largura do texto (centralizado) e o filtro de cor da cena da obra
  gifScale?: number | null;
  heroTint?: 'rosa' | 'roxo' | 'dourado' | null;
  // as seções do jornal, depois da resenha
  sections?: JornalSection[] | null;
  // a segunda obra da transmissão cruzada (04/12/2026)
  cross?: CrossContent | null;
  // as edições que podem ser citadas com link: número → manchete (04/12/2026)
  refs?: RefMap | null;
}


export const UNSUBSCRIBE = '{{{RESEND_UNSUBSCRIBE_URL}}}';
// quem manda (o padrão da função director-mail; o rodapé pede para salvar nos contatos)
const SENDER = 'oraculos@cineoracle.com';
const SITE = 'https://cineoracle.com';
export const TMDB_IMG = 'https://image.tmdb.org/t/p';

export const ORACLES: Record<TransmissionOracle, { name: string; animal: string; image: string; role: string }> = {
  bogart: { name: 'Bogart', animal: 'o sapo', image: `${SITE}/oracles/bogart-v1.png`, role: 'O cinema de 2000 para cá' },
  fincher: { name: 'Fincher', animal: 'a raposa', image: `${SITE}/oracles/fincher-v1.png`, role: 'Os clássicos, do cinema mudo até 1999' },
  cypher: { name: 'Cypher', animal: 'a cobra', image: `${SITE}/oracles/cypher-v1.png`, role: 'O mundo inteiro e as joias escondidas' },
};

export const pad2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
export const subjectOf = (c: Pick<TransmissionContent, 'number' | 'headline'>) => `Transmissão #${pad2(c.number)}: ${c.headline.trim()}`;

// O link do botão: a página inicial com o menu da obra aberto (o mesmo endereço
// que o site mostra com o menu aberto; no Android, abre o app; lib/appLinks.ts).
export function titleUrl(c: Pick<TransmissionContent, 'mediaType' | 'tmdbId'>): string {
  if (!c.mediaType || !c.tmdbId) return SITE;
  return `${SITE}/?o=title.${c.mediaType}.${c.tmdbId}`;
}

// A pergunta e o botão do e-mail, sempre os mesmos (03/12/2026). Para série, a
// pergunta diz "nessa série".
export const defaultQuestion = (media: TransmissionMedia | null) => (media === 'tv' ? 'Qual nota o Oráculo prevê para você nessa série?' : 'Qual nota o Oráculo prevê para você nesse filme?');
// na cruzada (04/12/2026), no plural: "nesses filmes", "nessas séries" ou "nessas obras"
export const crossQuestion = (a: TransmissionMedia | null, b: TransmissionMedia | null) =>
  `Quais notas o Oráculo prevê para você ${a === 'movie' && b === 'movie' ? 'nesses filmes' : a === 'tv' && b === 'tv' ? 'nessas séries' : 'nessas obras'}?`;
export const EMAIL_CTA = 'Ver a previsão no CineOracle →';

// O oráculo que combina com a obra (só a sugestão; o Diretor escolhe): antes de
// 2000, Fincher; depois, Bogart. (Cypher, para o que vem de longe, fica a
// critério de quem escreve.)
export const suggestOracle = (year: number | null): TransmissionOracle => (year && year < 2000 ? 'fincher' : 'bogart');

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

// O texto: uma linha em branco separa os parágrafos; *itálico* e **negrito**.
export function paragraphs(body: string): string[] {
  return body
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// a citação que vira link (04/12/2026): letra creme sublinhada (cor quase
// neutra: o Gmail escuro troca texto colorido pela cor oposta)
function withRefs(html: string, refs: RefMap | null | undefined): string {
  if (!refs) return html;
  return html.replace(refRegex(), (m: string, n: string) => {
    const headline = refs[Number(n)];
    if (headline === undefined) return m;
    return `<a href="${jornalUrl(Number(n))}" title="${escapeHtml(headline)}" style="color:#F3EAD3;font-weight:700;text-decoration:underline;">${m}</a>`;
  });
}

function inline(text: string, refs?: RefMap | null): string {
  return withRefs(
    escapeHtml(text)
      .replace(/\*\*([^*\n]+?)\*\*/g, '<strong style="font-weight:700;color:#F3EAD3;">$1</strong>')
      .replace(/\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, '<em>$1</em>'),
    refs,
  ).replace(/\n/g, '<br>');
}
// no texto puro, a citação leva o endereço entre parênteses
const plainInline = (text: string, refs?: RefMap | null) =>
  text
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
    .replace(/\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, '$1')
    .replace(refRegex(), (m: string, n: string) => (refs && refs[Number(n)] !== undefined ? `${m} (${jornalUrl(Number(n))})` : m));

// texto claro dentro das duas camadas que desfazem a inversão do Gmail
const gm = (inner: string) => `<div class="gm-s"><div class="gm-d">${inner}</div></div>`;
const gmInline = (inner: string) => `<span class="gm-s" style="display:inline-block;"><span class="gm-d" style="display:inline-block;">${inner}</span></span>`;

const SANS = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const PIXEL = "'Pixelify Sans','Trebuchet MS',Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',Times,serif";
const bg = (c: string) => `background-color:${c};background-image:linear-gradient(${c},${c});`;

// largura do texto no cartão (560 − 2 × 36) e a da imagem dentro da moldura
const TEXT_W = 488;
const GIF_W = TEXT_W - 12;

// Onde o GIF entra: depois do parágrafo n (1 a total); sem parágrafo, nada.
export function gifSlot(after: number | null | undefined, total: number): number | null {
  if (!total) return null;
  const n = Math.round(Number(after) || 0);
  return Math.min(Math.max(n || Math.ceil(total / 2), 1), total);
}

// Uma imagem numa moldura de tela (o GIF da resenha, a imagem da notícia e do
// extra), com a legenda embaixo. A altura sai da proporção medida pela tela.
// os filtros de cor da cena da obra (04/12/2026): rosa, roxo e dourado
export const HERO_TINTS = { rosa: '#FF4FA0', roxo: '#8B5CF6', dourado: '#F5B630' } as const;

// scale (04/12/2026): o GIF em 30 a 100% da largura do texto, centralizado
export const clampScale = (scale: number | null | undefined) => Math.min(100, Math.max(30, Math.round(scale || 100)));

function framedImage(src: string, alt: string, caption: string, w: number | null | undefined, h: number | null | undefined, margin: string, scale = 100): string {
  const pct = clampScale(scale);
  const width = Math.round((GIF_W * pct) / 100);
  const height = w && h ? Math.round((width * h) / w) : null;
  // menor que a coluna: centralizado (a margem dos lados vira auto)
  const m = pct < 100 ? margin.replace(/^(\S+) 0 (\S+)$/, '$1 auto $2') : margin;
  return `<table role="presentation"${pct < 100 ? ' align="center"' : ''} width="${pct}%" cellpadding="0" cellspacing="0" border="0" style="margin:${m};">
              <tr>
                <td bgcolor="#2B1A4A" style="${bg('#2B1A4A')}border-radius:14px;padding:6px;font-size:0;line-height:0;">
                  <img src="${escapeHtml(src)}" width="${width}"${height ? ` height="${height}"` : ''} alt="${escapeHtml(alt)}" style="display:block;border:0;width:100%;max-width:${width}px;height:auto;border-radius:9px;color:#BDB4D6;font:14px Arial,sans-serif;">
                </td>
              </tr>${
                caption
                  ? `
              <tr>
                <td style="padding:10px 4px 0;">${gm(`<p style="margin:0;font-family:${SERIF};font-style:italic;font-size:14px;line-height:1.5;color:#A39BBD;">${escapeHtml(caption)}</p>`)}</td>
              </tr>`
                  : ''
              }
            </table>`;
}

const sectionParas = (body: string, refs?: RefMap | null) =>
  paragraphs(body)
    .map((p, i, all) => gm(`<p style="margin:0 0 ${i === all.length - 1 ? 0 : 16}px;font-family:${SERIF};font-size:17px;line-height:1.7;color:#E2DCEC;">${inline(p, refs)}</p>`))
    .join('\n');

// Uma seção do jornal: o tracejado, o rótulo, o título, a imagem, o texto e a fonte.
function sectionHtml(sec: JornalSection, refs?: RefMap | null): string {
  const meta = SECTION_META[sec.kind];
  const label = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr><td bgcolor="${meta.ink}" style="${bg(meta.ink)}border-radius:8px;padding:5px 10px 5px 9px;white-space:nowrap;">${gmInline(`<span style="font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:13px;line-height:1.3;color:#F3EAD3;">${meta.emoji}&nbsp; ${meta.pt}</span>`)}</td></tr></table>`;
  const divider = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:34px 0 26px;"><tr><td height="2" style="height:2px;font-size:0;line-height:0;background-image:repeating-linear-gradient(90deg,#3A2F5C 0 6px,rgba(0,0,0,0) 6px 12px);">&nbsp;</td></tr></table>`;
  const title = sec.title.trim();
  const body = sec.body.trim() ? sectionParas(sec.body, refs) : '';
  if (sec.kind === 'tribute') {
    const name = (sec.person_name || title).trim();
    const photo = sec.image_url
      ? `<td width="96" valign="top" style="padding:0 16px 0 0;"><img src="${escapeHtml(sec.image_url)}" width="96" alt="${escapeHtml(name)}" style="display:block;border:0;width:96px;height:auto;border-radius:10px;color:#BDB4D6;font:12px Arial,sans-serif;"></td>`
      : '';
    return `${divider}
            ${label}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 ${body ? 18 : 0}px;">
              <tr>
                ${photo}
                <td valign="middle">
                  ${gm(`<h2 style="margin:0;font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:24px;line-height:1.2;color:#F3EAD3;">${escapeHtml(name)}</h2>`)}
                  ${sec.person_years ? gm(`<p style="margin:6px 0 0;font-size:14px;line-height:1.4;color:#A39BBD;">${escapeHtml(sec.person_years)}</p>`) : ''}
                  ${title && sec.person_name ? gm(`<p style="margin:8px 0 0;font-family:${SERIF};font-style:italic;font-size:15px;line-height:1.5;color:#BDB4D6;">${escapeHtml(title)}</p>`) : ''}
                </td>
              </tr>
            </table>
            ${body}`;
  }
  const image = sec.image_url ? framedImage(sec.image_url, sec.caption || title || meta.pt, sec.caption || '', sec.image_w, sec.image_h, `0 0 ${body ? 18 : 0}px`) : '';
  const source = sec.link_url
    ? gm(
        `<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#A39BBD;">Fonte: <a href="${escapeHtml(sec.link_url)}" style="color:#E2DCEC;font-weight:700;text-decoration:underline;">${escapeHtml(sec.link_label || linkHost(sec.link_url) || 'o link')}</a></p>`,
      )
    : '';
  return `${divider}
            ${label}
            ${title ? gm(`<h2 style="margin:0 0 14px;font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:24px;line-height:1.2;color:#F3EAD3;">${escapeHtml(title)}</h2>`) : ''}
            ${image}
            ${body}
            ${source}`;
}

// O carimbo de spoiler (03/12/2026): uma faixa vinho com a letra creme logo
// acima da manchete (fundo em degradê, que o Gmail escuro não vira).
function spoilerPill(name: string | null): string {
  const what = name ? `Contém spoilers de ${escapeHtml(name)}` : 'Contém spoilers da obra';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr><td bgcolor="#6B1D2A" style="${bg('#6B1D2A')}border-radius:8px;padding:6px 11px 6px 10px;border:1px solid #A8434F;">${gmInline(`<span style="font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:14px;line-height:1.3;color:#F3EAD3;">⚠️&nbsp; ${what}</span>`)}</td></tr></table>`;
}

export interface RenderOptions {
  // a prévia da tela troca o link de sair por um link inofensivo
  unsubscribeUrl?: string;
}

export function renderTransmission(c: TransmissionContent, options: RenderOptions = {}): { subject: string; html: string; text: string } {
  const unsubscribe = options.unsubscribeUrl ?? UNSUBSCRIBE;
  const subject = subjectOf(c);
  const oracle = ORACLES[c.oracle] ?? ORACLES.bogart;
  const url = titleUrl(c);
  // a cruzada (04/12/2026): a segunda obra
  const x = c.cross && c.cross.tmdbId ? c.cross : null;
  const refs = c.refs ?? null;
  const media = c.mediaType === 'movie' ? 'Filme' : c.mediaType === 'tv' ? 'Série' : '';
  const titleLine = [c.titleName, c.titleYear ? String(c.titleYear) : null].filter(Boolean).join(' · ');
  const xMedia = x ? (x.mediaType === 'movie' ? 'Filme' : 'Série') : '';
  const xTitleLine = x ? [x.titleName, x.titleYear ? String(x.titleYear) : null].filter(Boolean).join(' · ') : '';
  // "Westworld (2016) × Ex Machina (2014)"
  const withYear = (name: string | null, year: number | null) => (name ? `${name}${year ? ` (${year})` : ''}` : '');
  const bothNames = x ? crossTitle(c.titleName, x.titleName) : c.titleName ?? '';
  const paras = paragraphs(c.body);
  const question = x ? crossQuestion(c.mediaType, x.mediaType) : defaultQuestion(c.mediaType);
  const cta = EMAIL_CTA;
  const kicker = x ? `Transmissão cruzada #${pad2(c.number)}` : `Transmissão #${pad2(c.number)}`;
  const sections = (c.sections ?? []).filter(sectionFilled);
  const minutes = readingMinutes([c.headline, c.preview, c.body, ...sections.flatMap((sec) => [sec.title, sec.body, sec.person_name])]);
  const editionUrl = jornalUrl(c.number);
  // o botão: na cruzada, a edição no site (lá cada um vê as duas previsões)
  const ctaUrl = x ? editionUrl : url;
  const xUrl = x ? titleUrl(x) : url;

  // "Nesta edição": o índice do jornal, só quando há seções além da resenha
  const indexBox = sections.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#120D22" style="${bg('#120D22')}border-radius:12px;margin:0 0 24px;">
              <tr>
                <td style="padding:14px 16px 15px;">
                  ${gm(`<p style="margin:0 0 6px;font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:15px;line-height:1.3;color:#F3EAD3;">Nesta edição <span style="font-family:${SANS};font-weight:400;font-size:12px;color:#7E7699;">&nbsp;· ${minutes} min de leitura</span></p>`)}
                  ${[
                    `🎬&nbsp; A resenha${bothNames ? `: ${escapeHtml(bothNames)}` : ''}`,
                    ...sections.map((sec) => `${SECTION_META[sec.kind].emoji}&nbsp; ${escapeHtml(sectionHeading(sec) || SECTION_META[sec.kind].pt)}`),
                  ]
                    .map((line) => gm(`<p style="margin:0;font-size:14px;line-height:1.75;color:#E2DCEC;">${line}</p>`))
                    .join('\n                  ')}
                </td>
              </tr>
            </table>`
    : '';

  // a cruzada com as duas cenas: lado a lado, com o × no meio
  // o filtro de cor (04/12/2026): a cena a 78% sobre a cor, uma lavada leve.
  // Onde o leitor de e-mail não entende opacidade, a cena sai sem filtro.
  const tint = c.heroTint ? HERO_TINTS[c.heroTint] : null;
  const tintCell = (radius: string) => (tint ? ` bgcolor="${tint}"` : '') + ` style="${tint ? bg(tint) : ''}padding:0;font-size:0;line-height:0;border-radius:${radius};"`;
  const tintImg = tint ? 'opacity:0.78;' : '';
  const heroImg = (src: string, href: string, alt: string, radius: string) =>
    `<a href="${href}" style="text-decoration:none;"><img src="${TMDB_IMG}/w780${escapeHtml(src)}" width="265" alt="${escapeHtml(alt)}" style="display:block;border:0;width:100%;max-width:265px;height:auto;border-radius:${radius};${tintImg}color:#BDB4D6;font:12px Arial,sans-serif;"></a>`;
  const hero = x && c.backdropPath && x.backdropPath
    ? `<tr><td style="padding:0;font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1C1433" style="${bg('#1C1433')}border-radius:20px 20px 0 0;"><tr>
          <td width="47%" valign="middle"${tintCell('20px 0 0 0')}>${heroImg(c.backdropPath, url, c.titleName ?? '', '20px 0 0 0')}</td>
          <td width="6%" align="center" valign="middle" style="padding:0 2px;">${gmInline(`<span style="font-family:${PIXEL};font-weight:700;font-size:24px;line-height:1;color:#F5C451;">×</span>`)}</td>
          <td width="47%" valign="middle"${tintCell('0 20px 0 0')}>${heroImg(x.backdropPath, xUrl, x.titleName ?? '', '0 20px 0 0')}</td>
        </tr></table></td></tr>`
    : c.backdropPath
    ? `<tr><td${tintCell('20px 20px 0 0')}><a href="${url}" style="text-decoration:none;"><img src="${TMDB_IMG}/w780${escapeHtml(c.backdropPath)}" width="560" alt="${escapeHtml(c.titleName ?? '')}" style="display:block;border:0;width:100%;max-width:560px;height:auto;border-radius:20px 20px 0 0;${tintImg}color:#BDB4D6;font:14px Arial,sans-serif;"></a></td></tr>`
    : `<tr><td style="padding:0;font-size:0;line-height:0;"><img src="${SITE}/email/oraculos-v1.jpg" width="560" alt="Bogart, Fincher e Cypher, os oráculos do CineOracle" style="display:block;border:0;width:100%;max-width:560px;height:auto;border-radius:20px 20px 0 0;"></td></tr>`;

  // O GIF: uma tela (moldura escura em degradê, que o Gmail escuro não vira) com
  // a imagem e a legenda embaixo. A altura sai da proporção medida pela tela
  // (o Outlook guarda o espaço certo); sem medida, a imagem decide.
  const gifUrl = c.gifUrl?.trim() || null;
  const slot = gifUrl ? gifSlot(c.gifAfter, paras.length) : null;
  const caption = c.gifCaption?.trim() || '';
  const gifBlock = gifUrl
    ? framedImage(
        gifUrl,
        caption || (c.titleName ? `Uma cena de ${c.titleName}` : 'Uma cena da obra'),
        caption,
        c.gifWidth,
        c.gifHeight,
        `${slot === paras.length ? 26 : 22}px 0 ${slot === paras.length ? 0 : 26}px`,
        c.gifScale ?? 100,
      )
    : '';

  const body = paras
    .map((p, i) => {
      const last = i === paras.length - 1;
      // antes do GIF o parágrafo não leva a margem de baixo (a moldura tem a dela)
      const gap = last || slot === i + 1 ? 0 : 20;
      const para = gm(`<p style="margin:0 0 ${gap}px;font-family:${SERIF};font-size:${i === 0 ? 19 : 17}px;line-height:1.7;color:${i === 0 ? '#F3EAD3' : '#E2DCEC'};">${inline(p, refs)}</p>`);
      return slot === i + 1 ? `${para}\n${gifBlock}` : para;
    })
    .join('\n');

  const poster = c.posterPath
    ? `<td width="88" valign="top" style="padding:0 16px 0 0;"><a href="${url}" style="text-decoration:none;"><img src="${TMDB_IMG}/w185${escapeHtml(c.posterPath)}" width="88" alt="" style="display:block;border:0;width:88px;height:auto;border-radius:8px;"></a></td>`
    : '';

  // o ingresso da cruzada: a pergunta em cima e os dois pôsteres, cada um com
  // o nome e o seu "?,?", com o × no meio
  const ticketCol = (posterPath: string | null, href: string, line: string) => `<td width="46%" align="center" valign="top">
                              ${posterPath ? `<a href="${href}" style="text-decoration:none;"><img src="${TMDB_IMG}/w185${escapeHtml(posterPath)}" width="84" alt="" style="display:block;border:0;width:84px;height:auto;border-radius:8px;margin:0 auto;"></a>` : ''}
                              ${line ? gm(`<p style="margin:8px 0 0;font-size:13px;line-height:1.35;color:#BDB4D6;text-align:center;">${escapeHtml(line)}</p>`) : ''}
                              ${gm(`<p style="margin:6px 0 0;font-family:'Courier Prime','Courier New',Courier,monospace;font-weight:700;font-size:34px;line-height:1;letter-spacing:1px;color:#FFFFFF;text-align:center;">?,?</p>`)}
                            </td>`;
  const crossTicket = x
    ? `${gm(`<p style="margin:0 0 14px;font-family:${SERIF};font-size:18px;line-height:1.4;color:#F3EAD3;text-align:center;">${escapeHtml(question)}</p>`)}
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            ${ticketCol(c.posterPath, url, titleLine)}
                            <td width="8%" align="center" valign="middle">${gmInline(`<span style="font-family:${PIXEL};font-weight:700;font-size:22px;line-height:1;color:#F5C451;">×</span>`)}</td>
                            ${ticketCol(x.posterPath, xUrl, xTitleLine)}
                          </tr>
                        </table>`
    : '';

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(subject)}</title>
<style>
  @font-face { font-family: 'Pixelify Sans'; font-style: normal; font-weight: 400 700; font-display: swap; src: url(${SITE}/fonts/pixelify-sans-latin-wght-normal.woff2) format('woff2'); }
  @font-face { font-family: 'Courier Prime'; font-style: normal; font-weight: 700; font-display: swap; src: url(${SITE}/fonts/courier-prime-latin-700-normal.woff2) format('woff2'); }
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body { margin: 0; padding: 0; background: #120D22; }
  a { color: #C4B5FD; }
  u + .body .gm-s { background: #000000; mix-blend-mode: screen; }
  u + .body .gm-d { background: #000000; mix-blend-mode: difference; }
  @media (max-width: 600px) {
    .co-px { padding-left: 22px !important; padding-right: 22px !important; }
    .co-h1 { font-size: 27px !important; }
    .co-btn a { display: block !important; }
  }
</style>
</head>
<body class="body" style="margin:0;padding:0;${bg('#120D22')}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(c.preview.trim())}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#120D22" style="${bg('#120D22')}">
  <tr>
    <td align="center" style="padding:28px 12px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
        <tr>
          <td align="center" style="padding:0 0 18px;">
            <a href="${SITE}" style="text-decoration:none;"><img src="${SITE}/email/cineoracle-v1.png" width="160" height="32" alt="CineOracle" style="display:block;border:0;width:160px;height:32px;color:#F3EAD3;font:700 20px Arial,sans-serif;"></a>
          </td>
        </tr>
        ${hero}
        <tr>
          <td class="co-px" bgcolor="#1C1433" style="${bg('#1C1433')}padding:28px 36px 32px;font-family:${SANS};">
            <!-- o selo: a luz vermelha de "no ar" e o número (fundos em degradê: o Gmail escuro não mexe) -->
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 ${x ? 10 : 16}px;">
              <tr>
                <td valign="middle" style="white-space:nowrap;">
                  <!-- o selo numa tabela própria: se a linha da obra quebrar no celular, ele não estica junto -->
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#3A2A12" style="${bg('#3A2A12')}border-radius:8px;padding:6px 11px 6px 10px;white-space:nowrap;">
                  <span style="display:inline-block;width:8px;height:8px;border-radius:4px;${bg('#FF5A5F')}vertical-align:middle;"></span>&nbsp;${gmInline(`<span style="font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-feature-settings:'liga' 0,'clig' 0;font-size:14px;line-height:1.2;color:#F3EAD3;vertical-align:middle;">${kicker}</span>`)}
                  </td></tr></table>
                </td>
                ${!x && media ? `<td valign="middle" style="padding:0 0 0 10px;">${gm(`<span style="font-size:13px;line-height:1.3;color:#A39BBD;">${escapeHtml(media)}${titleLine ? `: ${escapeHtml(titleLine)}` : ''}</span>`)}</td>` : ''}
              </tr>
            </table>
            ${
              // na cruzada, as duas obras numa linha própria, embaixo do selo
              x
                ? gm(`<p style="margin:0 0 16px;font-size:14px;line-height:1.4;color:#BDB4D6;">${escapeHtml(withYear(c.titleName, c.titleYear))} <span style="color:#F5C451;font-weight:700;">&nbsp;×&nbsp;</span> ${escapeHtml(withYear(x.titleName, x.titleYear))}</p>`)
                : ''
            }
            ${c.spoiler ? spoilerPill(x ? [c.titleName, x.titleName].filter(Boolean).join(' e ') : c.titleName) : ''}
            ${gm(`<h1 class="co-h1" style="margin:0 0 12px;font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-feature-settings:'liga' 0,'clig' 0;font-size:32px;line-height:1.15;color:#F3EAD3;">${escapeHtml(c.headline.trim())}</h1>`)}
            ${c.preview.trim() ? gm(`<p style="margin:0 0 24px;font-family:${SERIF};font-style:italic;font-size:18px;line-height:1.55;color:#BDB4D6;">${escapeHtml(c.preview.trim())}</p>`) : ''}
            ${indexBox}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr><td height="2" style="height:2px;font-size:0;line-height:0;background-image:repeating-linear-gradient(90deg,#3A2F5C 0 6px,rgba(0,0,0,0) 6px 12px);">&nbsp;</td></tr></table>
            ${body}
            <!-- quem transmite -->
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:30px 0 0;">
              <tr>
                <td width="56" valign="middle" style="padding:0 14px 0 0;"><img src="${oracle.image}" width="56" height="56" alt="${oracle.name}" style="display:block;border:0;width:56px;height:56px;border-radius:28px;border:2px solid #F5C451;"></td>
                <td valign="middle">
                  ${gm(`<p style="margin:0;font-family:${PIXEL};font-weight:600;font-variant-ligatures:none;font-size:17px;line-height:1.25;color:#F3EAD3;">Transmitido por ${oracle.name}</p>`)}
                  ${gm(`<p style="margin:2px 0 0;font-size:13px;line-height:1.4;color:#A39BBD;">${escapeHtml(oracle.role)}</p>`)}
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="co-px" bgcolor="#1C1433" style="${bg('#1C1433')}border-radius:0 0 20px 20px;padding:0 36px 34px;font-family:${SANS};">
            <!-- a previsão, impressa num ingresso -->
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3EAD3" style="${bg('#F3EAD3')}border-radius:14px;">
              <tr>
                <td style="padding:7px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#2B1A4A" style="${bg('#2B1A4A')}border:2px dashed #8C82A8;border-radius:9px;">
                    <tr>
                      <td style="padding:18px 18px 20px;">
                        ${x ? crossTicket : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            ${poster}
                            <td valign="top">
                              ${gm(`<p style="margin:0 0 10px;font-family:${SERIF};font-size:18px;line-height:1.4;color:#F3EAD3;">${escapeHtml(question)}</p>`)}
                              ${gm(`<p style="margin:0;font-family:'Courier Prime','Courier New',Courier,monospace;font-weight:700;font-size:40px;line-height:1;letter-spacing:1px;color:#FFFFFF;">?,?</p>`)}
                              ${titleLine ? gm(`<p style="margin:8px 0 0;font-size:13px;line-height:1.4;color:#BDB4D6;">${escapeHtml(titleLine)}</p>`) : ''}
                            </td>
                          </tr>
                        </table>`}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="co-btn" style="margin:22px auto 0;">
              <tr>
                <td align="center" bgcolor="#7C3AED" style="border-radius:12px;background:#7C3AED;background-image:linear-gradient(90deg,#7C3AED,#C026D3);">
                  <a href="${ctaUrl}" style="display:inline-block;padding:15px 26px;font-family:${SANS};font-size:16px;font-weight:700;line-height:1.3;color:#FFFFFF;text-decoration:none;border-radius:12px;text-align:center;">${gmInline(escapeHtml(cta))}</a>
                </td>
              </tr>
            </table>
            ${sections.map((sec) => sectionHtml(sec, refs)).join('\n            ')}
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 18px 0;font-family:${SANS};font-size:13px;line-height:1.6;color:#A39BBD;">
            ${gm(`<a href="${editionUrl}" style="color:#D6D0E4;text-decoration:underline;">Ler esta edição no site</a><br>Transmissões dos Oráculos, o jornal do CineOracle.<br>Para elas chegarem na caixa de entrada, salve ${SENDER} nos seus contatos.<br>Você recebe porque tem conta no CineOracle. <a href="${unsubscribe}" style="color:#D6D0E4;text-decoration:underline;">Sair da lista</a><br><a href="${SITE}" style="color:#A39BBD;text-decoration:underline;">cineoracle.com</a>`)}
            ${c.backdropPath || c.posterPath ? gm(`<p style="margin:10px 0 0;font-size:11px;line-height:1.5;color:#7E7699;">Imagens de filmes e séries: TMDB.</p>`) : ''}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    kicker + (x ? ` (${media}: ${titleLine} × ${xMedia}: ${xTitleLine})` : titleLine ? ` (${media}: ${titleLine})` : ''),
    c.spoiler ? `[Contém spoilers${bothNames ? ` de ${x ? [c.titleName, x.titleName].filter(Boolean).join(' e ') : bothNames}` : ''}]` : '',
    '',
    c.headline.trim(),
    c.preview.trim() ? `\n${c.preview.trim()}` : '',
    '',
    ...paras.map((p, i) => `${plainInline(p, refs)}\n${slot === i + 1 && gifUrl ? `\n[GIF${caption ? `: ${caption}` : ''}] ${gifUrl}\n` : ''}`),
    `Transmitido por ${oracle.name} (${oracle.role.toLowerCase()})`,
    '',
    question,
    `${cta.replace(/\s*→\s*$/, '')}: ${ctaUrl}`,
    '',
    ...sections.flatMap((sec) => [
      '* * *',
      '',
      `${SECTION_META[sec.kind].emoji} ${SECTION_META[sec.kind].pt}`,
      sec.kind === 'tribute' ? [sec.person_name || sec.title, sec.person_years].filter(Boolean).join(', ') : sec.title,
      sec.kind === 'tribute' && sec.person_name && sec.title ? sec.title : '',
      '',
      ...paragraphs(sec.body).map((p) => `${plainInline(p, refs)}\n`),
      sec.image_url && sec.kind !== 'tribute' ? `[Imagem${sec.caption ? `: ${sec.caption}` : ''}] ${sec.image_url}\n` : '',
      sec.link_url ? `Fonte: ${sec.link_label || linkHost(sec.link_url)} (${sec.link_url})\n` : '',
    ]),
    '--',
    `Ler esta edição no site: ${editionUrl}`,
    'Transmissões dos Oráculos, o jornal do CineOracle.',
    `Para elas chegarem na caixa de entrada, salve ${SENDER} nos seus contatos.`,
    `Você recebe porque tem conta no CineOracle. Sair da lista: ${unsubscribe}`,
  ]
    .filter((line, i, all) => !(line === '' && all[i - 1] === ''))
    .join('\n');

  return { subject, html, text };
}
