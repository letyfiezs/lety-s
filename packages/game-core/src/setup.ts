import { INVENTORY } from "./constants.js";
import { inHome, isSquare } from "./coordinates.js";
import type { Color, Piece, Square } from "./types.js";

export function validateSetup(pieces: Piece[], color: Color, placements: Record<string, Square>): string[] {
  const errors: string[] = [];
  const own = pieces.filter((piece) => piece.color === color);
  const ids = new Set(own.map((piece) => piece.id));
  const placedIds = Object.keys(placements);
  if (placedIds.length !== 16) errors.push("SETUP_REQUIRES_16_PIECES");
  for (const id of placedIds) {
    if (!ids.has(id)) errors.push("FORGED_PIECE");
    const square = placements[id];
    if (!square || !isSquare(square)) errors.push("INVALID_SQUARE");
    else if (!inHome(color, square)) errors.push("OUT_OF_HOME_ZONE");
  }
  if (new Set(Object.values(placements)).size !== placedIds.length) errors.push("DUPLICATE_SQUARE");
  for (const piece of own) {
    if (!(piece.id in placements)) errors.push("MISSING_PIECE");
  }
  for (const [type, count] of Object.entries(INVENTORY)) {
    if (own.filter((piece) => piece.type === type).length !== count) errors.push("INVALID_INVENTORY");
  }
  return [...new Set(errors)];
}

export function applySetup(pieces: Piece[], color: Color, placements: Record<string, Square>): Piece[] {
  const errors = validateSetup(pieces, color, placements);
  if (errors.length) throw new Error(errors[0]);
  return pieces.map((piece) =>
    piece.color === color ? { ...piece, square: placements[piece.id] as Square } : piece
  );
}
