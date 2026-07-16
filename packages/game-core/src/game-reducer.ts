import { DECLARE_TOKENS, DECLARE_WINDOW_MS } from "./constants.js";
import { attackedTargets } from "./attacks.js";
import { other } from "./coordinates.js";
import { isLegalMove, pieceAt } from "./movement.js";
import { inventoryPieces } from "./pieces.js";
import type { Color, GameState, PublicMove, Square } from "./types.js";

export function initialGameState(): GameState {
  const pieces = [...inventoryPieces("WHITE", "W"), ...inventoryPieces("BLACK", "B")];
  return {
    phase: "PLAYING_MOVE",
    pieces,
    turn: "WHITE",
    moveNo: 1,
    halfMovesSinceProgress: 0,
    declareTokens: { WHITE: DECLARE_TOKENS, BLACK: DECLARE_TOKENS },
    moves: [],
    actionIds: [],
    repetition: {}
  };
}

export function rememberAction(state: GameState, actionId: string): GameState | "DUPLICATE_ACTION" {
  if (state.actionIds.includes(actionId)) return "DUPLICATE_ACTION";
  return { ...state, actionIds: [...state.actionIds.slice(-99), actionId] };
}

export function makeMove(state: GameState, actionId: string, pieceId: string, to: Square, now = Date.now()): GameState {
  const remembered = rememberAction(state, actionId);
  if (remembered === "DUPLICATE_ACTION") return state;
  state = remembered;
  if (state.phase !== "PLAYING_MOVE") throw new Error("INVALID_PHASE");
  const legal = isLegalMove(state.pieces, pieceId, to, state.turn);
  if (legal !== true) throw new Error(legal);
  const piece = state.pieces.find((entry) => entry.id === pieceId && entry.alive);
  if (!piece) throw new Error("PIECE_NOT_FOUND");
  const captured = pieceAt(state.pieces, to);
  const from = piece.square;
  const nextPieces = state.pieces.map((entry) => {
    if (captured && entry.id === captured.id) return { ...entry, alive: false };
    if (entry.id === piece.id) {
      const promotes = entry.type === "PAWN" && ((entry.color === "WHITE" && to[1] === "8") || (entry.color === "BLACK" && to[1] === "1"));
      return {
        ...entry,
        square: to,
        moveCount: entry.moveCount + 1,
        type: promotes ? "QUEEN" : entry.type,
        publicReveal: promotes ? "QUEEN" : entry.publicReveal,
        promotedFromPawn: promotes || entry.promotedFromPawn
      };
    }
    return entry;
  });
  const move: PublicMove = {
    moveNo: state.moveNo,
    color: state.turn,
    publicId: piece.publicId,
    from,
    to,
    ...(captured ? { capturePublicId: captured.publicId, revealedCapture: captured.type } : {}),
    ...(piece.type === "PAWN" && (to[1] === "8" || to[1] === "1") ? { promotion: true } : {})
  };
  if (captured?.type === "KING") {
    return {
      ...state,
      phase: "GAME_OVER",
      pieces: nextPieces,
      moves: [...state.moves, move],
      winner: state.turn,
      winReason: "KING_CAPTURE"
    };
  }
  const eligible = attackedTargets(nextPieces, state.turn).filter(
    (target) => !target.notKing && target.publicReveal !== "QUEEN"
  );
  if (state.declareTokens[state.turn] > 0 && eligible.length > 0) {
    return {
      ...state,
      phase: "DECLARE_WINDOW",
      pieces: nextPieces,
      moves: [...state.moves, move],
      declare: {
        by: state.turn,
        eligibleTargetIds: eligible.map((target) => target.id),
        expiresAt: now + DECLARE_WINDOW_MS,
        actionKey: actionId
      }
    };
  }
  return finishTurn({ ...state, pieces: nextPieces, moves: [...state.moves, move] });
}

export function finishTurn(state: GameState): GameState {
  const next = other(state.turn);
  return {
    ...state,
    phase: "PLAYING_MOVE",
    turn: next,
    moveNo: next === "WHITE" ? state.moveNo + 1 : state.moveNo,
    declare: undefined
  };
}

export function declareCheck(state: GameState, actionId: string, targetId: string): GameState {
  const remembered = rememberAction(state, actionId);
  if (remembered === "DUPLICATE_ACTION") return state;
  state = remembered;
  if (state.phase !== "DECLARE_WINDOW" || !state.declare) throw new Error("INVALID_PHASE");
  if (state.declareTokens[state.declare.by] <= 0) throw new Error("NO_DECLARE_TOKENS");
  if (!state.declare.eligibleTargetIds.includes(targetId)) throw new Error("TARGET_NOT_ATTACKED");
  const target = state.pieces.find((piece) => piece.id === targetId && piece.alive);
  if (!target) throw new Error("TARGET_NOT_FOUND");
  const by = state.declare.by;
  const tokens = { ...state.declareTokens, [by]: state.declareTokens[by] - 1 };
  const last = state.moves.at(-1);
  if (target.type === "KING") {
    return {
      ...state,
      phase: "GAME_OVER",
      declareTokens: tokens,
      winner: by,
      winReason: "SUCCESSFUL_DECLARE_CHECK",
      moves: last ? [...state.moves.slice(0, -1), { ...last, declaration: "SUCCESS" }] : state.moves
    };
  }
  return finishTurn({
    ...state,
    declareTokens: tokens,
    pieces: state.pieces.map((piece) => (piece.id === targetId ? { ...piece, notKing: true } : piece)),
    moves: last ? [...state.moves.slice(0, -1), { ...last, declaration: "FAILED" }] : state.moves
  });
}

export function expireDeclareWindow(state: GameState, now = Date.now()): GameState {
  if (state.phase !== "DECLARE_WINDOW" || !state.declare || state.declare.expiresAt > now) return state;
  return finishTurn(state);
}

export function resign(state: GameState, color: Color): GameState {
  return { ...state, phase: "GAME_OVER", winner: other(color), winReason: "RESIGNATION" };
}
