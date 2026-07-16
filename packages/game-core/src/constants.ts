import type { PieceType } from "./types.js";

export const INVENTORY: Record<PieceType, number> = {
  KING: 1,
  QUEEN: 1,
  ROOK: 2,
  BISHOP: 2,
  KNIGHT: 2,
  PAWN: 8
};

export const PIECE_TYPES = Object.keys(INVENTORY) as PieceType[];
export const DECLARE_TOKENS = 2;
export const DECLARE_WINDOW_MS = 12_000;
