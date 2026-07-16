import type { Color, GameState, SerializedState } from "./types.js";

export function serializeForPlayer(state: GameState, perspective: Color): SerializedState {
  return {
    phase: state.phase,
    perspective,
    turn: state.turn,
    moveNo: state.moveNo,
    declareTokens: state.declareTokens,
    pieces: state.pieces.map((piece) => ({
      id: piece.id,
      publicId: piece.publicId,
      color: piece.color,
      square: piece.square,
      alive: piece.alive,
      moveCount: piece.moveCount,
      ...(piece.notKing ? { notKing: true } : {}),
      ...(piece.publicReveal ? { publicReveal: piece.publicReveal } : {}),
      ...(piece.promotedFromPawn ? { promotedFromPawn: true } : {}),
      ...(piece.color === perspective || state.phase === "GAME_OVER" ? { ownType: piece.type } : {})
    })),
    moves: state.moves,
    ...(state.winner ? { winner: state.winner } : {}),
    ...(state.winReason ? { winReason: state.winReason } : {}),
    ...(state.declare
      ? {
          declare: {
            by: state.declare.by,
            eligibleTargetIds: state.declare.by === perspective ? state.declare.eligibleTargetIds : [],
            expiresAt: state.declare.expiresAt
          }
        }
      : {})
  };
}

export function assertNoEnemyIdentityLeak(payload: SerializedState, perspective: Color): boolean {
  return payload.pieces.every((piece) => piece.color === perspective || payload.phase === "GAME_OVER" || !piece.ownType);
}
