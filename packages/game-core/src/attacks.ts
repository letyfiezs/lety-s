import { canPatternMove, pieceAt } from "./movement.js";
import type { Color, Piece } from "./types.js";

export function attackersOf(pieces: Piece[], targetId: string, by: Color): Piece[] {
  const target = pieces.find((piece) => piece.id === targetId && piece.alive);
  if (!target) return [];
  return pieces.filter(
    (piece) =>
      piece.alive &&
      piece.color === by &&
      canPatternMove(piece, piece.square, target.square, pieces, true)
  );
}

export function attackedTargets(pieces: Piece[], by: Color): Piece[] {
  return pieces.filter((piece) => piece.alive && piece.color !== by && attackersOf(pieces, piece.id, by).length > 0);
}

export function isSquareOccupiedByEnemy(pieces: Piece[], square: string, color: Color): boolean {
  const occupant = pieceAt(pieces, square as never);
  return Boolean(occupant && occupant.color !== color);
}
