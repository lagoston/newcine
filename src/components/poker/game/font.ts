// A letra dos títulos do Pôster Poker.
//
// 30/11/2026: passou a ser a letra de pixel do site (Pixelify Sans, a mesma dos
// títulos do CineOracle), no lugar da Limelight art déco de 03/11. Pedido do
// Bruno: "de uma revisada no design para mantermos o padrão habbo que você vem
// implementando em diversos modais". A fonte já tem preload no index.html; aqui só
// se adianta o peso mais gordo dos títulos, para o letreiro não aparecer primeiro
// na letra reserva. (As regras @font-face moram em src/styles/fonts.css.)
let requested = false;

export function loadPosterPokerFont() {
  if (requested || typeof document === 'undefined') return;
  requested = true;
  document.fonts?.load("600 1em 'Pixelify Sans'").catch(() => undefined);
}
