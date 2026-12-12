#!/usr/bin/env node
// check:css — o vigia dos nomes de classe repetidos entre folhas de estilo
// (30/11/2026).
//
// Por que existe: o CSS de uma tela continua na página depois que a pessoa sai
// dela (o site é uma página só; cada rota traz o seu arquivo de estilo e ele
// fica). Se duas telas dão o MESMO nome de classe a coisas diferentes, uma
// estraga a outra, e só para quem passou pelas duas na mesma visita. Abrindo
// uma tela de cada vez (como nos testes) nunca aparece.
//
// Foi o que aconteceu em 30/11/2026: o cabeçalho novo do perfil nasceu com
// classes pf- e o pôquer "Com amigos" já tinha .pf-avatar (redondo, com
// overflow hidden). Quem ia ao pôquer e voltava ao perfil via a foto do
// cabeçalho recortada em círculo, com o selo da câmera cortado; e os rostos da
// mesa de pôquer ganhavam 120 px. O cabeçalho passou a usar idc-.
//
// O que ele faz: lê src/index.css e src/styles/*.css e lista as classes que
// aparecem em seletores de mais de um arquivo. Não é defeito quando:
//   • é um estado (is-…, has-…): cada tela usa sempre junto com a classe dela;
//   • os arquivos são da mesma família (o pôquer e o jackpot dividem peças; as
//     molduras e os banners também; as peças de pixel idem): FAMILIES, abaixo;
//   • é uma classe do Tailwind citada num seletor (rounded-xl, sm:… etc.).
// O que sobra é suspeito e aparece com os arquivos.
//
// Uso:
//   npm run check:css              resumo + os suspeitos (nunca falha)
//   npm run check:css -- --strict  sai com erro se houver suspeito (para CI)
// Roda sozinho antes de `npm run build` (script "prebuild"): só avisa.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STYLES = path.join(ROOT, 'src', 'styles');
const strict = process.argv.includes('--strict');

// Arquivos que dividem classes de propósito.
const FAMILIES = [
  // posterJackpotVault.css (06/12/2026): o cofre da Cobra, fora da abertura da Home; usa o .pj-legend-offer da gaveta
  ['poker.css', 'posterPoker.css', 'pokerEntry.css', 'posterJackpot.css', 'posterJackpotVault.css', 'flyingChip.css', 'posterCuration.css'],
  ['cosmetics.css', 'cosmeticKits.css', 'cosmeticKits.art.css', 'profileCard.css'],
  // personaSkin.css (05/12/2026) pinta a casca de pixel da gaveta "Sua Persona" na cor da prateleira
  // stremio.css (10/12/2026) ajusta o .px-btn e o .px-field só dentro das peças .stx- da página /stremio
  ['pixelUi.css', 'pixelSheet.css', 'profileCard.css', 'ratingSheet.css', 'personaSkin.css', 'stremio.css', 'trilha.css'],
  ['index.css', 'motion.css'],
];
const STATE = /^(is|has)-/;
// classes do Tailwind que aparecem em seletores nossos (a pele das gavetas tira o arredondado delas)
const UTILITY = /^(rounded(-[a-z0-9]+)?|sr-only|group|peer|dark)$/;

const files = [path.join(ROOT, 'src', 'index.css'), ...fs.readdirSync(STYLES).filter((f) => f.endsWith('.css')).map((f) => path.join(STYLES, f))];
const where = new Map();
for (const file of files) {
  const css = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const name = path.basename(file);
  // tudo que vem antes de uma "{": seletores (e cabeçalhos de @media/@container, que não têm ".classe")
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const head = match[1].trim();
    if (/^@(keyframes|font-face|property|layer|tailwind|apply)/.test(head) || /^(from|to|\d+%)/.test(head)) continue;
    for (const cls of head.matchAll(/\.([A-Za-z_][\w-]*)/g)) {
      if (!where.has(cls[1])) where.set(cls[1], new Set());
      where.get(cls[1]).add(name);
    }
  }
}

const sameFamily = (names) => FAMILIES.some((family) => names.every((n) => family.includes(n)));
const shared = [...where.entries()].filter(([, names]) => names.size > 1);
const suspects = shared.filter(([cls, names]) => !STATE.test(cls) && !UTILITY.test(cls) && !sameFamily([...names]));

console.log(`check:css — ${where.size} classes em ${files.length} folhas de estilo; ${shared.length} aparecem em mais de uma; ${suspects.length} suspeitas (fora de família).`);
for (const [cls, names] of suspects.sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`  .${cls}  em ${[...names].sort().join(' + ')}`);
}
if (suspects.length) {
  console.log('  (o CSS de uma tela continua na página depois que se sai dela: dê outro prefixo a uma das duas, ou ponha os arquivos na mesma família em scripts/check-css-names.mjs se a classe for mesmo dividida)');
  if (strict) process.exit(1);
}
