import path from "node:path";
import { fileURLToPath } from "node:url";
import compression from "compression";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { Square } from "@hidden-chess/game-core";
import {
  createRoomSchema,
  declareSchema,
  joinRoomSchema,
  moveSchema,
  readySchema,
  reconnectSchema,
  roomActionSchema,
  setupSchema
} from "./contracts.js";
import {
  allRooms,
  cleanupRooms,
  createRoom,
  declare,
  endDeclare,
  findPlayer,
  getRoom,
  joinRoom,
  markReady,
  maybeBotAct,
  leaveRoom,
  move,
  randomizeSetup,
  reconnect,
  resignRoom,
  roomView,
  updateSetup
} from "./rooms.js";

dotenv.config();

const app = express();
const server = createServer(app);
const port = Number(process.env.PORT ?? 3000);
const clientOrigin = process.env.CLIENT_ORIGIN;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const corsOrigin = clientOrigin ? clientOrigin.split(",").map((origin) => origin.trim()) : true;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: "16kb" }));
app.use(rateLimit({ windowMs: 60_000, max: 120 }));
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "hidden-chess-server" }));

const clientDist = path.resolve(__dirname, "../../client/dist");
app.use(express.static(clientDist));
app.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));

const io = new Server(server, {
  cors: { origin: corsOrigin, credentials: true },
  maxHttpBufferSize: 16_384
});

function safeError(error: unknown): string {
  return error instanceof Error ? error.message : "SERVER_ERROR";
}

function emitRoom(roomCode: string): void {
  const room = getRoom(roomCode);
  for (const player of room.players) {
    if (player.socketId) io.to(player.socketId).emit("room:state", roomView(room, player.color));
  }
}

function withRoom<T>(
  socketId: string,
  payload: T,
  parse: (payload: T) => { roomCode: string },
  fn: (roomCode: string) => void
): void {
  try {
    const parsed = parse(payload);
    fn(parsed.roomCode);
    emitRoom(parsed.roomCode);
    const room = getRoom(parsed.roomCode);
    setTimeout(() => {
      maybeBotAct(room);
      emitRoom(parsed.roomCode);
    }, 500 + Math.floor(Math.random() * 400));
  } catch (error) {
    io.to(socketId).emit("room:error", { code: safeError(error) });
  }
}

io.on("connection", (socket) => {
  socket.on("room:create", (payload) => {
    try {
      const { nickname } = createRoomSchema.parse(payload);
      const { room, player } = createRoom(nickname, socket.id);
      socket.emit("room:created", { roomCode: room.code, reconnectToken: player.reconnectToken, color: player.color });
      emitRoom(room.code);
    } catch (error) {
      socket.emit("room:error", { code: safeError(error) });
    }
  });

  socket.on("room:create-bot", (payload) => {
    try {
      const { nickname } = createRoomSchema.parse(payload);
      const { room, player } = createRoom(nickname, socket.id, true);
      socket.emit("room:created", { roomCode: room.code, reconnectToken: player.reconnectToken, color: player.color });
      emitRoom(room.code);
    } catch (error) {
      socket.emit("room:error", { code: safeError(error) });
    }
  });

  socket.on("room:join", (payload) => {
    try {
      const { roomCode, nickname } = joinRoomSchema.parse(payload);
      const { room, player } = joinRoom(roomCode, nickname, socket.id);
      socket.emit("room:joined", { roomCode: room.code, reconnectToken: player.reconnectToken, color: player.color });
      emitRoom(room.code);
    } catch (error) {
      socket.emit("room:error", { code: safeError(error) });
    }
  });

  socket.on("room:reconnect", (payload) => {
    try {
      const { roomCode, reconnectToken } = reconnectSchema.parse(payload);
      const { room, player } = reconnect(roomCode, reconnectToken, socket.id);
      socket.emit("room:joined", { roomCode: room.code, reconnectToken: player.reconnectToken, color: player.color });
      emitRoom(room.code);
    } catch (error) {
      socket.emit("room:error", { code: safeError(error) });
    }
  });

  socket.on("setup:update", (payload) =>
    withRoom(socket.id, payload, (input) => setupSchema.parse(input), (roomCode) => {
      const parsed = setupSchema.parse(payload);
      const room = getRoom(roomCode);
      updateSetup(room, findPlayer(room, socket.id), parsed.placements as Record<string, Square>);
    })
  );

  socket.on("setup:randomize", (payload) =>
    withRoom(socket.id, payload, (input) => readySchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      randomizeSetup(room, findPlayer(room, socket.id).color);
    })
  );

  socket.on("setup:ready", (payload) =>
    withRoom(socket.id, payload, (input) => readySchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      markReady(room, findPlayer(room, socket.id), true);
    })
  );

  socket.on("setup:unready", (payload) =>
    withRoom(socket.id, payload, (input) => readySchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      markReady(room, findPlayer(room, socket.id), false);
    })
  );

  socket.on("game:move", (payload) =>
    withRoom(socket.id, payload, (input) => moveSchema.parse(input), (roomCode) => {
      const parsed = moveSchema.parse(payload);
      const room = getRoom(roomCode);
      move(room, findPlayer(room, socket.id), parsed.actionId, parsed.pieceId, parsed.to as Square);
    })
  );

  socket.on("game:declare-check", (payload) =>
    withRoom(socket.id, payload, (input) => declareSchema.parse(input), (roomCode) => {
      const parsed = declareSchema.parse(payload);
      const room = getRoom(roomCode);
      declare(room, findPlayer(room, socket.id), parsed.actionId, parsed.targetId);
    })
  );

  socket.on("game:end-declare-window", (payload) =>
    withRoom(socket.id, payload, (input) => roomActionSchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      endDeclare(room, findPlayer(room, socket.id));
    })
  );

  socket.on("game:resign", (payload) =>
    withRoom(socket.id, payload, (input) => roomActionSchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      resignRoom(room, findPlayer(room, socket.id));
    })
  );

  socket.on("room:leave", (payload) =>
    withRoom(socket.id, payload, (input) => roomActionSchema.parse(input), (roomCode) => {
      const room = getRoom(roomCode);
      leaveRoom(room, findPlayer(room, socket.id));
    })
  );

  socket.on("disconnect", () => {
    for (const room of allRooms()) {
      const player = room.players.find((entry) => entry.socketId === socket.id);
      if (player) {
        player.connected = false;
        room.updatedAt = Date.now();
        emitRoom(room.code);
      }
    }
  });
});

setInterval(() => cleanupRooms(Number(process.env.ROOM_IDLE_TTL_MINUTES ?? 120)), 60_000).unref();

server.listen(port, () => {
  console.log(`hidden-chess-server listening on ${port}`);
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
