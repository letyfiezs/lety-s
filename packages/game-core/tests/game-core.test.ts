import { describe, expect, it } from "vitest";
import {
  assertNoEnemyIdentityLeak,
  declareCheck,
  deduceOpponent,
  initialGameState,
  isLegalMove,
  makeMove,
  serializeForPlayer,
  validateSetup,
  type Piece,
  type Square
} from "../src/index.js";

function piece(id: string, type: Piece["type"], color: Piece["color"], square: Square): Piece {
  return { id, publicId: id, type, color, square, alive: true, moveCount: 0 };
}

describe("movement", () => {
  it("supports core piece movement and rejects obstruction", () => {
    const pieces = [
      piece("WK", "KING", "WHITE", "e1"),
      piece("WQ", "QUEEN", "WHITE", "d1"),
      piece("WR", "ROOK", "WHITE", "a1"),
      piece("WB", "BISHOP", "WHITE", "c1"),
      piece("WN", "KNIGHT", "WHITE", "g1"),
      piece("WP", "PAWN", "WHITE", "e2"),
      piece("BP", "PAWN", "BLACK", "d3")
    ];
    expect(isLegalMove(pieces, "WK", "d2", "WHITE")).toBe(true);
    expect(isLegalMove(pieces, "WN", "f3", "WHITE")).toBe(true);
    expect(isLegalMove(pieces, "WP", "e4", "WHITE")).toBe(true);
    expect(isLegalMove(pieces, "WP", "d3", "WHITE")).toBe(true);
    expect(isLegalMove(pieces, "WP", "d4", "WHITE")).toBe("ILLEGAL_MOVE");
    expect(isLegalMove(pieces, "WR", "a4", "WHITE")).toBe(true);
    expect(isLegalMove([piece("WB", "BISHOP", "WHITE", "c1"), piece("WP", "PAWN", "WHITE", "d2")], "WB", "e3", "WHITE")).toBe("ILLEGAL_MOVE");
    expect(isLegalMove([piece("WB", "BISHOP", "WHITE", "c1"), piece("WP", "PAWN", "WHITE", "d2")], "WB", "d2", "WHITE")).toBe("OWN_PIECE");
  });

  it("promotes pawns and captures kings", () => {
    let state = initialGameState();
    state.pieces = [piece("WP", "PAWN", "WHITE", "a7"), piece("BK", "KING", "BLACK", "h8")];
    state = makeMove(state, "a-1", "WP", "a8");
    expect(state.pieces.find((item) => item.id === "WP")?.type).toBe("QUEEN");
    state = { ...state, phase: "PLAYING_MOVE", turn: "WHITE" };
    state.pieces = [piece("WQ", "QUEEN", "WHITE", "h7"), piece("BK", "KING", "BLACK", "h8")];
    state = makeMove(state, "a-2", "WQ", "h8");
    expect(state.phase).toBe("GAME_OVER");
    expect(state.winReason).toBe("KING_CAPTURE");
  });
});

describe("setup", () => {
  it("validates complete home setup", () => {
    const state = initialGameState();
    const own = state.pieces.filter((item) => item.color === "WHITE");
    const placements = Object.fromEntries(own.map((item, index) => [item.id, `${"abcdefgh"[index % 8]}${index < 8 ? 1 : 2}` as Square]));
    expect(validateSetup(state.pieces, "WHITE", placements)).toEqual([]);
    expect(validateSetup(state.pieces, "WHITE", { ...placements, [own[0]!.id]: "a3" as Square })).toContain("OUT_OF_HOME_ZONE");
  });
});

describe("declare check", () => {
  it("wins on attacked king and marks not-king on failure", () => {
    let state = initialGameState();
    state.pieces = [piece("WR", "ROOK", "WHITE", "a1"), piece("BK", "KING", "BLACK", "a8"), piece("BP", "PAWN", "BLACK", "b8")];
    state = makeMove(state, "m1", "WR", "a7");
    expect(state.phase).toBe("DECLARE_WINDOW");
    state = declareCheck(state, "d1", "BK");
    expect(state.winReason).toBe("SUCCESSFUL_DECLARE_CHECK");

    state = initialGameState();
    state.pieces = [piece("WR", "ROOK", "WHITE", "a1"), piece("BP", "PAWN", "BLACK", "a8")];
    state = makeMove(state, "m2", "WR", "a7");
    state = declareCheck(state, "d2", "BP");
    expect(state.pieces.find((item) => item.id === "BP")?.notKing).toBe(true);
    expect(state.declareTokens.WHITE).toBe(1);
  });
});

describe("deduction and serialization", () => {
  it("deduces knight and avoids identity leaks", () => {
    let state = initialGameState();
    state.pieces = [
      piece("BN", "KNIGHT", "BLACK", "b8"),
      piece("BK", "KING", "BLACK", "a8"),
      piece("BQ", "QUEEN", "BLACK", "c8"),
      piece("BR1", "ROOK", "BLACK", "d8"),
      piece("BR2", "ROOK", "BLACK", "e8"),
      piece("BB1", "BISHOP", "BLACK", "f8"),
      piece("BB2", "BISHOP", "BLACK", "g8"),
      piece("BN2", "KNIGHT", "BLACK", "h8"),
      piece("BP1", "PAWN", "BLACK", "a7"),
      piece("BP2", "PAWN", "BLACK", "b7"),
      piece("BP3", "PAWN", "BLACK", "c7"),
      piece("BP4", "PAWN", "BLACK", "d7"),
      piece("BP5", "PAWN", "BLACK", "e7"),
      piece("BP6", "PAWN", "BLACK", "f7"),
      piece("BP7", "PAWN", "BLACK", "g7"),
      piece("BP8", "PAWN", "BLACK", "h7"),
      piece("WK", "KING", "WHITE", "h1")
    ];
    state.turn = "BLACK";
    state = makeMove(state, "n1", "BN", "c6");
    const result = deduceOpponent("WHITE", state.pieces, state.moves).find((item) => item.publicId === "BN");
    expect(result?.candidates).toEqual(["KNIGHT"]);
    const payload = serializeForPlayer(state, "WHITE");
    expect(assertNoEnemyIdentityLeak(payload, "WHITE")).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('"ownType":"KNIGHT"');
  });

  it("applies global inventory constraints deterministically", () => {
    const pieces = Array.from({ length: 16 }, (_, index) =>
      piece(`B${index}`, index === 0 ? "KING" : index === 1 ? "QUEEN" : "PAWN", "BLACK", `${"abcdefgh"[index % 8]}${index < 8 ? 7 : 8}` as Square)
    );
    const a = deduceOpponent("WHITE", pieces, []);
    const b = deduceOpponent("WHITE", pieces, []);
    expect(a).toEqual(b);
  });
});
