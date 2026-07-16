# Hidden Chess — Нууц Шатар

Hidden Chess is a multiplayer hidden-information chess variant. Each player secretly arranges the normal 16 chess pieces in their two home ranks. You see your own identities, but enemy pieces remain mystery tokens until captured, promoted, or revealed after the match.

## Rules

- White moves toward rank 8, Black toward rank 1.
- There is no normal check or checkmate enforcement.
- Kings can be captured.
- Pawns can double-move only if that pawn has never moved.
- Pawns auto-promote to a public Queen on the final rank.
- After a legal move, the server may open a 12-second Declare Check window.
- A correct Declare Check on an attacked hidden King wins.
- A failed declaration consumes one token and permanently marks that piece as Not King.

## Architecture

- `packages/game-core`: pure TypeScript movement, setup validation, turn reducer, serialization, deduction, and bot decisions.
- `apps/server`: Express and Socket.IO authoritative room server.
- `apps/client`: Vite React client with a responsive dark game interface.
- `tests`: Vitest unit/integration tests and Playwright smoke test.

The server serializes a separate private view for each player. Living enemy identities are omitted from public payloads and private opponent views. Rooms are stored in memory for the MVP and disappear after server restart.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Verification

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

## Production

```bash
npm run build
PORT=3000 NODE_ENV=production npm start
```

The Node server serves the built React application and Socket.IO on the same port.

## Docker

```bash
docker build -t hidden-chess .
docker run --rm -p 3000:3000 --env PORT=3000 hidden-chess
```

## Render

Use `render.yaml` or create a Docker web service with health check `/api/health`.

## Railway

Create a new Docker service, set `PORT=3000`, and deploy from the repository.

## VPS / PM2

```bash
npm ci
npm run build
pm2 start "npm start" --name hidden-chess
```

Nginx WebSocket proxy:

```nginx
location /socket.io/ {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
}
location / {
  proxy_pass http://127.0.0.1:3000;
}
```

## Environment

See `.env.example` for `PORT`, `CLIENT_ORIGIN`, room cleanup, disconnect grace, and Declare Window timing.

## Known Limitations

This MVP keeps rooms in memory, has a lightweight bot, and uses a compact UI implementation. A persistent room store, richer animations, and deeper Playwright scenario coverage are natural next improvements.
