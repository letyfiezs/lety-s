export type Color = "WHITE" | "BLACK";
export type PieceType = "KING" | "QUEEN" | "ROOK" | "BISHOP" | "KNIGHT" | "PAWN";
export type FileChar = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";
export type Square = `${FileChar}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
export type MatchPhase =
  | "WAITING_FOR_PLAYERS"
  | "SETUP"
  | "PLAYING_MOVE"
  | "DECLARE_WINDOW"
  | "GAME_OVER"
  | "REMATCH_VOTING";
export type WinReason =
  | "KING_CAPTURE"
  | "SUCCESSFUL_DECLARE_CHECK"
  | "RESIGNATION"
  | "DRAW_AGREEMENT"
  | "OPPONENT_ABANDONED"
  | "THREEFOLD_REPETITION"
  | "HUNDRED_HALF_MOVES";

export interface Piece {
  id: string;
  publicId: string;
  color: Color;
  type: PieceType;
  square: Square;
  alive: boolean;
  moveCount: number;
  promotedFromPawn?: boolean | undefined;
  publicReveal?: PieceType | undefined;
  notKing?: boolean | undefined;
}

export interface PublicMove {
  moveNo: number;
  color: Color;
  publicId: string;
  from: Square;
  to: Square;
  capturePublicId?: string | undefined;
  revealedCapture?: PieceType | undefined;
  promotion?: boolean | undefined;
  declaration?: "FAILED" | "SUCCESS" | undefined;
}

export interface GameState {
  phase: MatchPhase;
  pieces: Piece[];
  turn: Color;
  moveNo: number;
  halfMovesSinceProgress: number;
  declareTokens: Record<Color, number>;
  declare?: {
    by: Color;
    eligibleTargetIds: string[];
    expiresAt: number;
    actionKey: string;
  } | undefined;
  winner?: Color | "DRAW" | undefined;
  winReason?: WinReason | undefined;
  moves: PublicMove[];
  actionIds: string[];
  repetition: Record<string, number>;
}

export interface PublicPiece {
  id: string;
  publicId: string;
  color: Color;
  square: Square;
  alive: boolean;
  moveCount: number;
  notKing?: boolean | undefined;
  publicReveal?: PieceType | undefined;
  promotedFromPawn?: boolean | undefined;
  ownType?: PieceType | undefined;
}

export interface SerializedState {
  phase: MatchPhase;
  perspective: Color;
  turn: Color;
  moveNo: number;
  declareTokens: Record<Color, number>;
  pieces: PublicPiece[];
  moves: PublicMove[];
  winner?: Color | "DRAW" | undefined;
  winReason?: WinReason | undefined;
  declare?: { by: Color; eligibleTargetIds: string[]; expiresAt: number } | undefined;
}
