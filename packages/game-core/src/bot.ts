import { deduceOpponent } from "./deduction.js";
import { legalMovesFor } from "./movement.js";
import { serializeForPlayer } from "./serialization.js";
import type { Color, GameState, Square } from "./types.js";

export interface BotDecision {
  type: "MOVE" | "DECLARE" | "END_DECLARE";
  pieceId?: string;
  to?: Square;
  targetId?: string;
}

export function chooseBotDecision(state: GameState, color: Color): BotDecision {
  const view = serializeForPlayer(state, color);
  if (state.phase === "DECLARE_WINDOW" && state.declare?.by === color) {
    const deductions = deduceOpponent(color, state.pieces, state.moves);
    const target = state.declare.eligibleTargetIds.find((id) => {
      const piece = state.pieces.find((entry) => entry.id === id);
      const result = piece && deductions.find((entry) => entry.publicId === piece.publicId);
      return result?.candidates.length === 1 && result.candidates[0] === "KING";
    });
    return target ? { type: "DECLARE", targetId: target } : { type: "END_DECLARE" };
  }
  const own = state.pieces.filter((piece) => piece.alive && piece.color === color);
  const moves = own.flatMap((piece) => legalMovesFor(state.pieces, piece.id, color).map((to) => ({ piece, to })));
  const capture = moves.find((move) => view.pieces.some((piece) => piece.square === move.to && piece.color !== color));
  const selected = capture ?? moves[0];
  if (!selected) return { type: "END_DECLARE" };
  return { type: "MOVE", pieceId: selected.piece.id, to: selected.to };
}
