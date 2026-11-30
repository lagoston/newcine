import React from 'react';
import { deckLook, tableLookById } from './looks';

// Prévias do verso do baralho e do pano (a vitrine dos conjuntos na Coleção do
// pôquer e o cartaz de um prêmio antigo). A mesa de verdade usa
// pokerCosmetics() direto em looks.ts.

// Uma carta virada no verso escolhido.
export const CardBack: React.FC<{ deckId?: string | null; className?: string; style?: React.CSSProperties }> = ({ deckId, className = '', style }) => {
  const deck = deckLook(deckId);
  return (
    <span
      aria-hidden
      className={`block aspect-[5/7] rounded-[7%/5%] ${className}`}
      style={{ ...deck.back, boxShadow: `0 0 0 1px ${deck.edge}55, 0 10px 18px -10px rgba(0,0,0,0.9)`, ...style }}
    />
  );
};

// Um pedaço do pano, com a borda. `children` fica por cima (ex.: duas cartas).
// 30/11/2026: o pano vem pelo id do visual (looks.ts); o que estava por cima do
// pano (sangue, estrela-do-mar) aparece junto.
export const FeltSwatch: React.FC<{
  tableId?: string | null;
  className?: string;
  children?: React.ReactNode;
}> = ({ tableId, className = '', children }) => {
  const table = tableLookById(tableId);
  return (
    <span aria-hidden className={`relative block overflow-hidden ${className}`} style={{ ...table.felt, ...table.rim }}>
      {table.decor && <span className="absolute inset-0 block" style={table.decor} />}
      {children}
    </span>
  );
};
