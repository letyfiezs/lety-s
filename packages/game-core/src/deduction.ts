import { INVENTORY, PIECE_TYPES } from "./constants.js";
import { canPatternMove } from "./movement.js";
import type { Color, Piece, PieceType, PublicMove } from "./types.js";

export interface DeductionPiece {
  publicId: string;
  alive: boolean;
  revealed?: PieceType | undefined;
  notKing?: boolean | undefined;
  candidates: PieceType[];
}

export function movementCandidates(move: PublicMove, color: Color, before: Piece[], movedBefore = 0): PieceType[] {
  return PIECE_TYPES.filter((type) =>
    canPatternMove(
      { type, color, moveCount: movedBefore },
      move.from,
      move.to,
      before,
      Boolean(move.capturePublicId)
    )
  );
}

export function propagateInventory(items: DeductionPiece[]): DeductionPiece[] {
  const fixedCounts = { ...INVENTORY };
  for (const item of items) {
    if (item.revealed) fixedCounts[item.revealed] -= 1;
  }
  const unresolved = items.filter((item) => !item.revealed);
  const memo = new Map<string, boolean>();
  const viable = (index: number, counts: Record<PieceType, number>, forced?: [number, PieceType]): boolean => {
    const key = `${index}|${PIECE_TYPES.map((type) => counts[type]).join(",")}|${forced?.join(":") ?? ""}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    if (index === unresolved.length) {
      const ok = PIECE_TYPES.every((type) => counts[type] === 0);
      memo.set(key, ok);
      return ok;
    }
    const item = unresolved[index];
    if (!item) return false;
    const candidates =
      forced && forced[0] === index ? [forced[1]] : item.candidates.filter((type) => counts[type] > 0);
    for (const type of candidates) {
      if (counts[type] <= 0) continue;
      const next = { ...counts, [type]: counts[type] - 1 };
      if (viable(index + 1, next, forced)) {
        memo.set(key, true);
        return true;
      }
    }
    memo.set(key, false);
    return false;
  };
  return items.map((item) => {
    if (item.revealed) return { ...item, candidates: [item.revealed] };
    const index = unresolved.findIndex((entry) => entry.publicId === item.publicId);
    const candidates = item.candidates.filter((type) => viable(0, { ...fixedCounts }, [index, type]));
    return { ...item, candidates };
  });
}

export function deduceOpponent(observer: Color, pieces: Piece[], moves: PublicMove[]): DeductionPiece[] {
  const hiddenColor = observer === "WHITE" ? "BLACK" : "WHITE";
  let snapshots = pieces.filter((piece) => piece.color === hiddenColor).map((piece) => ({
    publicId: piece.publicId,
    alive: piece.alive,
    revealed: piece.publicReveal || (!piece.alive ? piece.type : undefined),
    notKing: piece.notKing,
    candidates: piece.publicReveal || !piece.alive ? [piece.publicReveal || piece.type] : [...PIECE_TYPES]
  })) satisfies DeductionPiece[];
  const moveCounts = new Map<string, number>();
  for (const move of moves.filter((entry) => entry.color === hiddenColor)) {
    const piece = pieces.find((entry) => entry.publicId === move.publicId);
    if (!piece) continue;
    const pseudoBefore = pieces.map((entry) =>
      entry.publicId === move.publicId ? { ...entry, square: move.from, moveCount: moveCounts.get(entry.publicId) ?? 0 } : entry
    );
    const candidates = movementCandidates(move, hiddenColor, pseudoBefore, moveCounts.get(move.publicId) ?? 0);
    snapshots = snapshots.map((item) =>
      item.publicId === move.publicId
        ? { ...item, candidates: item.candidates.filter((type) => candidates.includes(type)) }
        : item
    );
    moveCounts.set(move.publicId, (moveCounts.get(move.publicId) ?? 0) + 1);
  }
  snapshots = snapshots.map((item) =>
    item.notKing ? { ...item, candidates: item.candidates.filter((type) => type !== "KING") } : item
  );
  return propagateInventory(snapshots).sort((a, b) => a.publicId.localeCompare(b.publicId));
}

export function canBotSeeEnemySecrets(view: unknown): boolean {
  return JSON.stringify(view).includes("\"ownType\"");
}
