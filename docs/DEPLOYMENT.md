# Deployment Guide — Carrom Multiplayer

Carrom Royal can be published in two forms:

1. **Static live demo** — Guest + AI play from the self-contained HTML build.
2. **Full multiplayer server** — accounts, saved progress, rewards,
   leaderboard, quick match, and private online rooms.

## GitHub Pages Live Demo

The repository root contains `index.html`, the self-contained instant-play
build. The GitHub Actions workflow in `.github/workflows/pages.yml` publishes
that file and the project assets to GitHub Pages:

**https://marwat-12.github.io/Carrom-Multiplayer-Game/**

GitHub Pages is static hosting. It does not run the Node.js API or Socket.IO
server, so online 1v1 and permanent accounts require one of the full-server
options below.

## Local Full Server

Requirements: Node.js 18 or newer.

```bash
git clone https://github.com/marwat-12/Carrom-Multiplayer-Game.git
cd Carrom-Multiplayer-Game
npm install
npm start
```

Open http://localhost:3000 and verify http://localhost:3000/health.

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | HTTP port; defaults to `3000` |
| `NODE_ENV` | No | `development` or `production` |
| `JWT_SECRET` | Yes in production | Long random secret used to sign login tokens |
| `JWT_EXPIRES_IN` | No | Token lifetime; defaults to `7d` |
| `MONGODB_URI` | No | MongoDB Atlas connection string for persistent data |
| `CORS_ORIGIN` | No | Allowed frontend origin; `*` is suitable for same-origin hosting |

Never commit a real `.env` file or production secret. The repository includes
`.env.example` with placeholders only.

Without `MONGODB_URI`, the server uses its built-in in-memory store. This is
ideal for instant testing, but accounts and leaderboard data reset when the
server restarts.

## Render Full Multiplayer

**Live service:** https://carrom-multiplayer-lgvd.onrender.com  
**Health check:** https://carrom-multiplayer-lgvd.onrender.com/health

The included `render.yaml` is a Render Blueprint for the full Node.js server.

1. Push or fork this repository on GitHub.
2. In Render, choose **New → Blueprint**.
3. Select the repository and apply the Blueprint.
4. Render generates `JWT_SECRET` automatically.
5. Optionally add `MONGODB_URI` in the service **Environment** tab for
   persistent accounts and leaderboard data.
6. Wait for the `/health` check to pass, then open the Render service URL.

The Blueprint uses:

- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`
- Runtime: Node.js

## Docker

Build and run the full server in a container:

```bash
docker build -t carrom-multiplayer .
docker run -d \
  --name carrom-multiplayer \
  --restart unless-stopped \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e JWT_SECRET="replace-with-a-long-random-secret" \
  -e MONGODB_URI="" \
  carrom-multiplayer
```

Open http://localhost:3000.

## Windows VPS / RDP

The repository includes a one-click Windows manager designed for a small VPS.

1. Copy the repository to the Windows server, for example `C:\carrom`.
2. Double-click `CLICK_TO_MANAGE_VPS.bat`.
3. Choose **1 — Full 1-Click Auto-Setup**.

The manager can install Node.js 20 LTS when missing, generate a secure `.env`,
install production packages and PM2, configure restart behaviour, and create a
Cloudflare Tunnel HTTPS link. The live link is also saved to `LIVE_URL.txt` on
that server.

Other menu options refresh the temporary tunnel link, connect a permanent
Cloudflare Tunnel token/domain, update the MongoDB URI, and show status or
restart controls.

For ordinary local Windows play, double-click `PLAY_CARROM.bat` instead.

## Linux VPS with Nginx

Run the Node.js app on port 3000 with PM2 or Docker, then use
`nginx.conf.example` as the starting point for the reverse proxy. Replace
`your-domain.com`, enable HTTPS with your certificate provider, and make sure
the proxy forwards WebSocket upgrade headers for Socket.IO.

Example PM2 start:

```bash
npm install --omit=dev
pm2 start ecosystem.config.js
pm2 save
```

Keep one application instance for the current in-memory Socket.IO room state.

## Production Checklist

- [ ] Set a strong, unique `JWT_SECRET`
- [ ] Configure `MONGODB_URI` for persistent data
- [ ] Serve the site over HTTPS/WSS
- [ ] Set `CORS_ORIGIN` to the production frontend origin when hosting separately
- [ ] Verify `/health` returns `status: "ok"`
- [ ] Test guest play, registration, AI match, quick match, and private room join
- [ ] Run `npm test` before deploying a new version
