import { fromXY, toXY } from "./coordinates.js";
import type { Color, Piece, Square } from "./types.js";

export function pieceAt(pieces: Piece[], square: Square): Piece | undefined {
  return pieces.find((piece) => piece.alive && piece.square === square);
}

export function pathClear(pieces: Piece[], from: Square, to: Square): boolean {
  const a = toXY(from);
  const b = toXY(to);
  const stepX = Math.sign(b.x - a.x);
  const stepY = Math.sign(b.y - a.y);
  let x = a.x + stepX;
  let y = a.y + stepY;
  while (x !== b.x || y !== b.y) {
    const square = fromXY(x, y);
    if (square && pieceAt(pieces, square)) return false;
    x += stepX;
    y += stepY;
  }
  return true;
}

export function canPatternMove(
  piece: Pick<Piece, "type" | "color" | "moveCount">,
  from: Square,
  to: Square,
  pieces: Piece[],
  isCapture: boolean
): boolean {
  if (from === to) return false;
  const a = toXY(from);
  const b = toXY(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  switch (piece.type) {
    case "KING":
      return adx <= 1 && ady <= 1;
    case "QUEEN":
      return (dx === 0 || dy === 0 || adx === ady) && pathClear(pieces, from, to);
    case "ROOK":
      return (dx === 0 || dy === 0) && pathClear(pieces, from, to);
    case "BISHOP":
      return adx === ady && pathClear(pieces, from, to);
    case "KNIGHT":
      return (adx === 1 && ady === 2) || (adx === 2 && ady === 1);
    case "PAWN": {
      const forward = piece.color === "WHITE" ? 1 : -1;
      if (isCapture) return adx === 1 && dy === forward;
      if (dx !== 0) return false;
      if (dy === forward) return true;
      if (dy === 2 * forward && piece.moveCount === 0) {
        const mid = fromXY(a.x, a.y + forward);
        return Boolean(mid && !pieceAt(pieces, mid) && !pieceAt(pieces, to));
      }
      return false;
    }
  }
}

export function isLegalMove(pieces: Piece[], pieceId: string, to: Square, active: Color): string | true {
  const piece = pieces.find((item) => item.id === pieceId && item.alive);
  if (!piece) return "PIECE_NOT_FOUND";
  if (piece.color !== active) return "NOT_YOUR_PIECE";
  const target = pieceAt(pieces, to);
  if (target?.color === piece.color) return "OWN_PIECE";
  return canPatternMove(piece, piece.square, to, pieces, Boolean(target)) ? true : "ILLEGAL_MOVE";
}

export function legalMovesFor(pieces: Piece[], pieceId: string, active: Color): Square[] {
  const squares: Square[] = [];
  for (const file of ["a", "b", "c", "d", "e", "f", "g", "h"] as const) {
    for (let rank = 1; rank <= 8; rank += 1) {
      const square = `${file}${rank}` as Square;
      if (isLegalMove(pieces, pieceId, square, active) === true) squares.push(square);
    }
  }
  return squares;
}
