import { posterUrl } from '../../lib/persona';
import type { PersonaWorld } from '../../lib/personaWorld';
import { NO_IMAGES, POSTER_SIZE, SCREEN_SIZE, shrinkCover, type SceneImages } from './draw';

// As imagens de verdade da cena, reduzidas a pixel: a capa do filme da Persona
// (na tela) e os pôsteres do Jackpot (nos quadros da parede). Enquanto não
// chegam, ou se o TMDB não responder, a cena usa os desenhos de reserva.
//
// 14/11/2026 (pedido do Bruno): a tela projeta a CAPA DO FILME, para todo
// mundo. Antes era a "foto do personagem", que para 70 das 84 Personas é uma
// cena larga do filme e para 14 é um pôster: uns estúdios mostravam a capa e
// outros, um recorte de cena. No dele (Contato) o recorte, feito para o cartão
// em pé, pegava mais da metade da cena e mostrava "um homem em pixels" ao lado
// da personagem. O personagem continua no cartão, embaixo da cena.
//
// 14/11/2026 (noite): os quadros da parede são os 4 últimos pôsteres que a
// pessoa ganhou no Poster Jackpot (antes, os títulos de nota 10).
// 11/12/2026: os 4 quadros viraram um pôster grande com os favoritos da
// Coleção (até 24, que se revezam). Cada um entra em 17 × 27, então basta o
// tamanho menor do TMDB (w92).
//
// 11/12/2026, tarde (Bruno: "os favoritos selecionados não estão levando os
// efeitos que tem, holográfico ultra red e negativo"): cada favorito leva o
// efeito dele, como no Jackpot (posterJackpot.css), feito pixel a pixel na
// imagem pequena (posterEffect). O brilho que atravessa o holográfico e o
// dourado é desenhado em cima, a cada quadro (paintFrame).
//
// Fica num arquivo à parte porque a cena (PersonaScene) e a imagem de
// compartilhar (lib/studioCard) usam as mesmas imagens.

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    // sem isto o canvas fica "sujo" e não poderia virar imagem de compartilhar
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

// o que identifica as imagens de uma cena (para não buscar de novo sem precisar)
// as cores do arco-íris do holográfico (as da lâmina do Jackpot)
const FOIL = [
  [255, 64, 160],
  [255, 220, 60],
  [60, 255, 170],
  [60, 180, 255],
  [170, 80, 255],
];
const clamp = (value: number) => (value < 0 ? 0 : value > 255 ? 255 : value);
// O efeito do pôster na imagem de 17 × 27: negativo (as cores ao contrário),
// ultra vermelho (preto e vermelho, como câmera térmica), holográfico (faixas
// de arco-íris na diagonal) e dourado (o tom de ouro velho). Se o navegador não
// deixar ler a imagem, ela fica sem o efeito.
const posterEffect = (canvas: HTMLCanvasElement, effect: string): HTMLCanvasElement => {
  const ctx = canvas.getContext('2d');
  if (!ctx || effect === 'none') return canvas;
  try {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      let out = [r, g, b];
      if (effect === 'negative') out = [r, g, b].map((v) => clamp((127 - v) * 1.08 + 128));
      else if (effect === 'ultra_red') {
        const v = clamp(((l - 128) * 1.45 + 128) * 1.1);
        out = [clamp(v + 22), v * 0.12 + 6, v * 0.18 + 8];
      } else if (effect === 'gold') out = [clamp(l + 46), clamp(l * 0.84 + 20), l * 0.4].map((v, k) => v * 0.55 + [r, g, b][k] * 0.45);
      else if (effect === 'holo') {
        const p = i / 4;
        const foil = FOIL[Math.floor(((p % canvas.width) + Math.floor(p / canvas.width)) / 3) % FOIL.length];
        out = [r, g, b].map((v, k) => clamp(v * 0.7 + foil[k] * 0.36));
      }
      [d[i], d[i + 1], d[i + 2]] = out;
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // a imagem veio sem licença para ser lida (CORS): fica como está
  }
  return canvas;
};

export const sceneImagesKey = (world: PersonaWorld, stage: number): string => {
  const entry = world.persona?.code ? (world.persona.persona ?? null) : null;
  const size = SCREEN_SIZE(stage);
  return [entry?.posterPath ?? '', size.w, size.h, ...world.favPosters.map((poster) => poster.path + poster.effect)].join('|');
};

export async function loadSceneImages(world: PersonaWorld, stage: number): Promise<SceneImages> {
  const entry = world.persona?.code ? (world.persona.persona ?? null) : null;
  const cover = entry ? posterUrl(entry.posterPath, 'w342') : null;
  const size = SCREEN_SIZE(stage);
  const [face, ...frames] = await Promise.all([
    cover ? loadImage(cover) : Promise.resolve(null),
    ...world.favPosters.map((poster) => loadImage(`https://image.tmdb.org/t/p/w92${poster.path}`)),
  ]);
  try {
    return {
      // a capa é em pé e a tela é deitada: entra a faixa de cima do pôster, de ponta a ponta
      portrait: face ? shrinkCover(face, size.w, size.h, 0.5, 0.14, 1) : null,
      posters: frames.map((img, index) => (img ? posterEffect(shrinkCover(img, POSTER_SIZE.w, POSTER_SIZE.h), world.favPosters[index].effect) : null)),
    };
  } catch {
    return NO_IMAGES;
  }
}
