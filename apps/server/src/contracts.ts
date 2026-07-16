import { z } from "zod";

export const nicknameSchema = z.string().trim().min(1).max(24);
export const roomCodeSchema = z.string().trim().regex(/^[A-Z0-9]{4,8}$/);
export const actionIdSchema = z.string().min(6).max(80);

export const createRoomSchema = z.object({ nickname: nicknameSchema });
export const joinRoomSchema = z.object({ roomCode: roomCodeSchema, nickname: nicknameSchema });
export const reconnectSchema = z.object({ roomCode: roomCodeSchema, reconnectToken: z.string().min(16) });
export const moveSchema = z.object({
  roomCode: roomCodeSchema,
  actionId: actionIdSchema,
  pieceId: z.string(),
  to: z.string().regex(/^[a-h][1-8]$/)
});
export const setupSchema = z.object({
  roomCode: roomCodeSchema,
  actionId: actionIdSchema,
  placements: z.record(z.string(), z.string().regex(/^[a-h][1-8]$/))
});
export const readySchema = z.object({ roomCode: roomCodeSchema, actionId: actionIdSchema });
export const declareSchema = z.object({ roomCode: roomCodeSchema, actionId: actionIdSchema, targetId: z.string() });
export const roomActionSchema = z.object({ roomCode: roomCodeSchema, actionId: actionIdSchema });
