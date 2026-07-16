import { INVENTORY, PIECE_TYPES } from "./constants.js";
import { homeSquares } from "./coordinates.js";
import type { Color, Piece, PieceType, Square } from "./types.js";

function safeId(): string {
  const maybeCrypto = globalThis.crypto;
  if (maybeCrypto?.randomUUID) return maybeCrypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createPieces(color: Color): Piece[] {
  const pool = PIECE_TYPES.flatMap((type) => Array.from({ length: INVENTORY[type] }, () => type));
  return pool.map((type, index) => ({
    id: safeId(),
    publicId: `${color === "WHITE" ? "W" : "B"}-${safeId().slice(0, 4).toUpperCase()}`,
    color,
    type,
    square: homeSquares(color)[index] as Square,
    alive: true,
    moveCount: 0
  }));
}

export function inventoryPieces(color: Color, idPrefix = color[0]): Piece[] {
  const squares = homeSquares(color);
  const ordered: PieceType[] = [
    "KING",
    "QUEEN",
    "ROOK",
    "ROOK",
    "BISHOP",
    "BISHOP",
    "KNIGHT",
    "KNIGHT",
    "PAWN",
    "PAWN",
    "PAWN",
    "PAWN",
    "PAWN",
    "PAWN",
    "PAWN",
    "PAWN"
  ];
  return ordered.map((type, index) => ({
    id: `${idPrefix}-${index + 1}`,
    publicId: `${idPrefix}${String(index + 1).padStart(2, "0")}`,
    color,
    type,
    square: squares[index] as Square,
    alive: true,
    moveCount: 0
  }));
}
