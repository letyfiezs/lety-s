import type { Color, FileChar, Square } from "./types.js";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

export function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

export function toXY(square: Square): { x: number; y: number } {
  return { x: files.indexOf(square[0] as FileChar), y: Number(square[1]) - 1 };
}

export function fromXY(x: number, y: number): Square | null {
  if (x < 0 || x > 7 || y < 0 || y > 7) return null;
  return `${files[x]}${y + 1}` as Square;
}

export function homeSquares(color: Color): Square[] {
  const ranks = color === "WHITE" ? [1, 2] : [7, 8];
  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}` as Square));
}

export function inHome(color: Color, square: Square): boolean {
  return homeSquares(color).includes(square);
}

export function other(color: Color): Color {
  return color === "WHITE" ? "BLACK" : "WHITE";
}
