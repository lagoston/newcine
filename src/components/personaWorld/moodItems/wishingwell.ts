import { disc, pokeFrame, sprite } from '../pixel';
import type { Ctx } from '../pixel';
import type { Kit } from '../studio';
import type { MoodItemArt } from './types';

// O Poço dos Desejos (28/11/2026): o móvel do humor Romântico (💕 Cine Cupid),
// que chega com 50 filmes de amor avaliados. Pedido do Bruno: "Troque a
// 'namoradeira' por um 'Poço dos Desejos'". A namoradeira (o sofá em S de
// 17/11) saiu; o poço entrou no lugar dela, com o mesmo cartão ao toque.
//
// Por dentro o objeto continua se chamando `loveseat` (moodItems/index.ts): é
// o nome que está guardado no arranjo de quem já arrumou o estúdio e o que o
// app antigo conhece. Só o desenho e os textos mudaram.
//
// Como ele é: um poço redondo de pedra (a parede e a borda são desenhadas com
// as elipses do estúdio, para o cilindro ficar certo em isométrico), a água
// azul lá dentro, dois esteios de madeira, a manivela com a corda e o balde
// pendurado, e um telhadinho de duas águas na cor do humor (#FB923C), com o
// coração do Cine Cupid na empena e um pináculo dourado.
//
// Parado: quase nada (a sala já tem muita coisa se mexendo). A água cintila em
// dois pontos alternados e, a cada 8 s, um coraçãozinho sai do pináculo e some.
// Toque: uma moeda dourada faz o arco e cai no poço, a água espirra e acende de
// rosa por um instante, e dois corações sobem flutuando (o desejo atendido).

// meia largura e meia altura da boca do poço (uma roda no chão, vista em isométrico)
const A = 10;
const B = 4;
// a altura da parede de pedra
const WALL = 8;
// do alto da borda até o beiral do telhado
const POST = 14;

const STONE = { top: '#DAD5E6', light: '#CFC9DE', mid: '#A59FBD', dark: '#77719A', mortar: '#4B4468', inside: '#2A2547' };
const WATER = { deep: '#22498C', mid: '#3F86D0', glint: '#B5ECFF' };
const WOOD = { dark: '#6E3B22', light: '#B4703C' };
const GOLD = '#F4C454';
const ROPE = '#E8D9B0';
const SHADOW = 'rgba(8,5,18,0.35)';

// t telha clara (a água da esquerda) · R telha na cor do humor · r telha na sombra ·
// e beiral · g ouro · P p o coração da empena
const ROOF = [
  '..........g..........',
  '.........ggg.........',
  '........ttRRr........',
  '.......tttRRRr.......',
  '......ttttRRRRr......',
  '.....ttttPRPRRRr.....',
  '....tttttPPPRRRRr....',
  '...ttttttRPRRRRRRr...',
  '..ttttttttRRRRRRRRr..',
  '.eeeeeeeeeeeeeeeeeee.',
];
const ROOF_COLORS: Record<string, string> = { t: '#FDAE70', R: '#FB923C', r: '#E8673F', e: '#B8434A', g: GOLD, P: '#F0466E' };
const BUCKET = ['hhhhh', 'hwhwh', 'ggggg', '.hhh.'];
const BUCKET_COLORS: Record<string, string> = { h: WOOD.light, w: WOOD.dark, g: GOLD };
// os coraçõezinhos que sobem
const SMALL = ['PP.PP', 'PPPPP', '.PPP.', '..P..'];
const TINY = ['P.P', 'PPP', '.P.'];
// o coraçãozinho do parado sai a cada 64 quadros (8 s)
const IDLE_EVERY = 64;

// o meio da boca do poço na tela: [coluna, linha da base, linha da borda]
const centerOf = (k: Kit, x: number, y: number): [number, number, number] => {
  const c = k.iso(x + 0.5, y + 0.5);
  const base = Math.round(c[1]) + 1;
  return [Math.round(c[0]), base, base - WALL];
};

// a cor de uma pedra da parede: fiadas de 3 pixels com a junta de argamassa,
// juntas em pé desencontradas de fiada em fiada, mais clara do lado da luz
const stoneAt = (u: number, row: number): string => {
  if (row % 3 === 2) return STONE.mortar;
  const course = Math.floor(row / 3);
  const shifted = u + (course % 2 === 1 ? 3 : 0);
  if (shifted % 5 === 0) return STONE.mortar;
  const brick = Math.floor(shifted / 5) + course * 3;
  const tone = u < 6 ? 0 : u < 14 ? 1 : 2;
  const pick = Math.min(2, Math.max(0, tone + (brick % 3 === 0 ? -1 : brick % 3 === 2 ? 1 : 0)));
  return [STONE.light, STONE.mid, STONE.dark][pick];
};

const draw = (k: Kit, ctx: Ctx, x: number, y: number) => {
  const [cx, base, rim] = centerOf(k, x, y);
  // a sombra no chão
  disc(ctx, cx + 1, base + 2, A + 2, B + 1, SHADOW);
  // a parede de pedra: coluna a coluna, acompanhando a curva da frente
  for (let dx = -A; dx < A; dx += 1) {
    const drop = Math.round(B * Math.sqrt(Math.max(0, 1 - ((dx + 0.5) * (dx + 0.5)) / (A * A))));
    for (let row = 0; row <= WALL; row += 1) {
      ctx.fillStyle = stoneAt(dx + A, row);
      ctx.fillRect(cx + dx, rim + drop + row, 1, 1);
    }
  }
  // a borda, a parede de dentro e a água
  disc(ctx, cx, rim, A, B, STONE.top);
  disc(ctx, cx, rim, A - 2, B - 1, STONE.inside);
  disc(ctx, cx, rim + 1, A - 3, B - 2, WATER.deep);
  ctx.fillStyle = WATER.mid;
  ctx.fillRect(cx - 5, rim + 1, 4, 1);
  ctx.fillRect(cx + 1, rim + 2, 3, 1);
  // os dois esteios, a manivela e a corda
  [cx - A + 1, cx + A - 3].forEach((px) => {
    ctx.fillStyle = WOOD.dark;
    ctx.fillRect(px, rim - POST, 1, POST + 1);
    ctx.fillStyle = WOOD.light;
    ctx.fillRect(px + 1, rim - POST, 1, POST + 1);
  });
  ctx.fillStyle = WOOD.dark;
  ctx.fillRect(cx - A + 3, rim - POST + 3, A * 2 - 6, 1);
  ctx.fillStyle = ROPE;
  ctx.fillRect(cx - 1, rim - POST + 2, 3, 3);
  ctx.fillRect(cx, rim - POST + 5, 1, 3);
  ctx.fillStyle = GOLD;
  ctx.fillRect(cx + A - 1, rim - POST + 3, 2, 1);
  ctx.fillRect(cx + A, rim - POST + 4, 1, 2);
  // o balde pendurado sobre a boca
  sprite(ctx, cx - 2, rim - POST + 8, BUCKET, BUCKET_COLORS);
  // o telhado
  sprite(ctx, cx - 10, rim - POST - ROOF.length + 1, ROOF, ROOF_COLORS);
};

// um coraçãozinho subindo (age = quadros desde que saiu): sobe 1 px por quadro,
// balança de leve e, na segunda metade da vida, vai sumindo
const floatHeart = (ctx: Ctx, x: number, y: number, age: number, life: number, shape = TINY) => {
  if (age < 0 || age >= life) return;
  const fade = age < life / 2 ? 1 : 1 - (age - life / 2) / (life / 2);
  const sway = Math.round(Math.sin(age * 0.9));
  sprite(ctx, x + sway, y - age, shape, { P: `rgba(240,70,110,${fade.toFixed(2)})` });
};

const paint = (k: Kit, ctx: Ctx, x: number, y: number, _env: unknown, tick: number, still: boolean) => {
  // parado de vez (inventário, guia, reduzir movimento): o desenho já está completo
  if (still) return;
  const [cx, , rim] = centerOf(k, x, y);
  const top = rim - POST - ROOF.length;
  const f = pokeFrame('loveseat');
  if (f >= 0) {
    if (f < 6) {
      // a moeda: vem da frente, à direita, faz o arco e cai na água
      const t = f / 5;
      const coinX = Math.round(cx + 13 - 11 * t);
      const coinY = Math.round(rim + 4 - 4 * t - 8 * Math.sin(Math.PI * t));
      ctx.fillStyle = GOLD;
      ctx.fillRect(coinX, coinY, 2, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(coinX, coinY, 1, 1);
    } else if (f < 12) {
      // a água acende de rosa e espirra
      disc(ctx, cx, rim + 1, A - 3, B - 2, f < 9 ? '#F58FB0' : '#7C6FC8');
      if (f < 10) {
        const up = f - 6;
        ctx.fillStyle = WATER.glint;
        ctx.fillRect(cx + 1, rim - 1 - up, 1, 1);
        ctx.fillRect(cx - 2, rim - up, 1, 1);
        ctx.fillRect(cx + 4, rim - up, 1, 1);
      }
    }
    // o desejo atendido: dois corações sobem de dentro do poço
    floatHeart(ctx, cx - 2, rim - 2, f - 8, 14, SMALL);
    floatHeart(ctx, cx + 3, rim - 1, f - 12, 12);
    return;
  }
  // a água cintila em dois pontos, um de cada vez
  ctx.fillStyle = WATER.glint;
  if ((tick >> 3) % 2 === 0) ctx.fillRect(cx - 4, rim + 1, 1, 1);
  else ctx.fillRect(cx + 3, rim + 2, 1, 1);
  // de tempos em tempos, um coraçãozinho sai do pináculo
  floatHeart(ctx, cx - 1, top - 1, tick % IDLE_EVERY, 12);
};

const ART: MoodItemArt = {
  w: 1,
  d: 1,
  // do chão ao pináculo são 31 px a partir do meio do lugar (25 acima do canto
  // de trás); os corações sobem mais uns 9: o toque e o recorte cobrem até lá
  h: 34,
  draw,
  paint,
};

export default ART;
