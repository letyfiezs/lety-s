import { randomBytes, randomUUID } from "node:crypto";
import {
  applySetup,
  chooseBotDecision,
  createPieces,
  declareCheck,
  expireDeclareWindow,
  finishTurn,
  initialGameState,
  makeMove,
  resign,
  serializeForPlayer,
  type Color,
  type GameState,
  type Square
} from "@hidden-chess/game-core";

export interface PlayerRecord {
  id: string;
  nickname: string;
  color: Color;
  reconnectToken: string;
  socketId?: string;
  connected: boolean;
  ready: boolean;
  isBot?: boolean;
}

export interface Room {
  code: string;
  players: PlayerRecord[];
  state: GameState;
  createdAt: number;
  updatedAt: number;
  drawOfferBy?: Color;
  rematch: Color[];
}

const rooms = new Map<string, Room>();

function token(): string {
  return randomBytes(24).toString("base64url");
}

function code(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export function createRoom(nickname: string, socketId: string, bot = false): { room: Room; player: PlayerRecord } {
  let roomCode = code();
  while (rooms.has(roomCode)) roomCode = code();
  const state = initialGameState();
  state.pieces = [...createPieces("WHITE"), ...createPieces("BLACK")];
  const player: PlayerRecord = {
    id: randomUUID(),
    nickname,
    color: "WHITE",
    reconnectToken: token(),
    socketId,
    connected: true,
    ready: false
  };
  const room: Room = {
    code: roomCode,
    players: [player],
    state: { ...state, phase: bot ? "SETUP" : "WAITING_FOR_PLAYERS" },
    createdAt: Date.now(),
    updatedAt: Date.now(),
    rematch: []
  };
  if (bot) {
    room.players.push({
      id: randomUUID(),
      nickname: "Hidden Bot",
      color: "BLACK",
      reconnectToken: token(),
      connected: true,
      ready: true,
      isBot: true
    });
    randomizeSetup(room, "BLACK");
  }
  rooms.set(roomCode, room);
  return { room, player };
}

export function joinRoom(roomCode: string, nickname: string, socketId: string): { room: Room; player: PlayerRecord } {
  const room = getRoom(roomCode);
  if (room.players.length >= 2) throw new Error("ROOM_FULL");
  if (room.state.phase !== "WAITING_FOR_PLAYERS") throw new Error("MATCH_ALREADY_STARTED");
  const player: PlayerRecord = {
    id: randomUUID(),
    nickname,
    color: "BLACK",
    reconnectToken: token(),
    socketId,
    connected: true,
    ready: false
  };
  room.players.push(player);
  room.state = { ...room.state, phase: "SETUP" };
  room.updatedAt = Date.now();
  return { room, player };
}

export function getRoom(roomCode: string): Room {
  const room = rooms.get(roomCode);
  if (!room) throw new Error("ROOM_NOT_FOUND");
  return room;
}

export function findPlayer(room: Room, socketId: string): PlayerRecord {
  const player = room.players.find((entry) => entry.socketId === socketId);
  if (!player) throw new Error("UNAUTHORIZED");
  return player;
}

export function reconnect(roomCode: string, reconnectToken: string, socketId: string): { room: Room; player: PlayerRecord } {
  const room = getRoom(roomCode);
  const player = room.players.find((entry) => entry.reconnectToken === reconnectToken);
  if (!player) throw new Error("RECONNECT_FAILED");
  player.socketId = socketId;
  player.connected = true;
  room.updatedAt = Date.now();
  return { room, player };
}

export function updateSetup(room: Room, player: PlayerRecord, placements: Record<string, Square>): void {
  if (room.state.phase !== "SETUP") throw new Error("INVALID_PHASE");
  if (player.ready) throw new Error("SETUP_LOCKED");
  room.state = { ...room.state, pieces: applySetup(room.state.pieces, player.color, placements) };
  room.updatedAt = Date.now();
}

export function randomizeSetup(room: Room, color: Color): void {
  const squares = color === "WHITE"
    ? ["a1", "b1", "c1", "d1", "e1", "f1", "g1", "h1", "a2", "b2", "c2", "d2", "e2", "f2", "g2", "h2"]
    : ["a7", "b7", "c7", "d7", "e7", "f7", "g7", "h7", "a8", "b8", "c8", "d8", "e8", "f8", "g8", "h8"];
  const shuffled = [...squares].sort(() => Math.random() - 0.5) as Square[];
  const own = room.state.pieces.filter((piece) => piece.color === color);
  const placements = Object.fromEntries(own.map((piece, index) => [piece.id, shuffled[index] as Square]));
  room.state = { ...room.state, pieces: applySetup(room.state.pieces, color, placements) };
}

export function markReady(room: Room, player: PlayerRecord, ready: boolean): void {
  if (room.state.phase !== "SETUP") throw new Error("INVALID_PHASE");
  player.ready = ready;
  if (room.players.length === 2 && room.players.every((entry) => entry.ready)) {
    room.state = { ...room.state, phase: "PLAYING_MOVE", turn: "WHITE" };
  }
  room.updatedAt = Date.now();
}

export function move(room: Room, player: PlayerRecord, actionId: string, pieceId: string, to: Square): void {
  if (player.color !== room.state.turn) throw new Error("NOT_YOUR_TURN");
  room.state = makeMove(expireDeclareWindow(room.state), actionId, pieceId, to);
  room.updatedAt = Date.now();
}

export function declare(room: Room, player: PlayerRecord, actionId: string, targetId: string): void {
  if (room.state.declare?.by !== player.color) throw new Error("NOT_YOUR_TURN");
  room.state = declareCheck(room.state, actionId, targetId);
}

export function endDeclare(room: Room, player: PlayerRecord): void {
  if (room.state.phase === "DECLARE_WINDOW" && room.state.declare?.by === player.color) {
    room.state = finishTurn(room.state);
  }
}

export function resignRoom(room: Room, player: PlayerRecord): void {
  room.state = resign(room.state, player.color);
}

export function leaveRoom(room: Room, player: PlayerRecord): void {
  player.connected = false;
  player.ready = false;
  delete player.socketId;
  room.updatedAt = Date.now();
}

export function roomView(room: Room, color: Color) {
  return {
    code: room.code,
    players: room.players.map(({ nickname, color: playerColor, connected, ready, isBot }) => ({
      nickname,
      color: playerColor,
      connected,
      ready,
      isBot: Boolean(isBot)
    })),
    state: serializeForPlayer(room.state, color),
    drawOfferBy: room.drawOfferBy
  };
}

export function allRooms(): Room[] {
  return [...rooms.values()];
}

export function cleanupRooms(ttlMinutes: number): void {
  const cutoff = Date.now() - ttlMinutes * 60_000;
  for (const [roomCode, room] of rooms.entries()) {
    if (room.updatedAt < cutoff) rooms.delete(roomCode);
  }
}

export function maybeBotAct(room: Room): void {
  const bot = room.players.find((player) => player.isBot);
  if (!bot || room.state.phase === "GAME_OVER") return;
  if (room.state.phase === "SETUP" && !bot.ready) {
    randomizeSetup(room, bot.color);
    bot.ready = true;
  }
  for (let step = 0; step < 4; step += 1) {
    if (room.state.phase === "GAME_OVER") return;
    if (room.state.turn !== bot.color && room.state.declare?.by !== bot.color) return;
    const decision = chooseBotDecision(room.state, bot.color);
    try {
      if (decision.type === "MOVE" && decision.pieceId && decision.to) {
        room.state = makeMove(room.state, randomUUID(), decision.pieceId, decision.to);
      } else if (decision.type === "DECLARE" && decision.targetId) {
        room.state = declareCheck(room.state, randomUUID(), decision.targetId);
      } else if (decision.type === "END_DECLARE") {
        room.state = finishTurn(room.state);
      }
    } catch {
      if (room.state.phase === "DECLARE_WINDOW") room.state = finishTurn(room.state);
      return;
    }
  }
}
