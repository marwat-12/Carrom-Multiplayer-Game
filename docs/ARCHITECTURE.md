# Architecture — Carrom Multiplayer

This document connects the implemented code to the project
[Software Requirements Specification](Carrom_Multiplayer_SRS.pdf) and
[Software Design Document](Carrom_Multiplayer_SDD_Updated.pdf).

## System Overview

Carrom Multiplayer uses the three-layer client-server design described in the SDD:

1. **Client layer** — the browser renders the board and menus, captures striker
   input, plays sound, and displays server updates.
2. **Application layer** — Express routes and services handle accounts,
   rewards, leaderboard data, match rules, and Socket.IO rooms.
3. **Data layer** — MongoDB stores persistent player data when configured;
   the built-in in-memory store provides a zero-config fallback for demos and
   local testing.

```mermaid
flowchart TD
    Browser["Browser client<br/>public/ + Canvas renderer"]
    Static["Static live demo<br/>index.html / offline build"]
    API["Express REST API<br/>server/routes + services"]
    Socket["Socket.IO gateway<br/>server/socket"]
    Manager["Game manager<br/>matchmaking, rooms, turns"]
    Engine["Shared deterministic engine<br/>shared/constants, physics, AI"]
    Store["Data store abstraction<br/>server/repositories"]
    Mongo[("MongoDB")]
    Memory[("In-memory store")]

    Static --> Browser
    Browser --> API
    Browser <--> Socket
    Socket --> Manager
    Browser -. uses .-> Engine
    Manager --> Engine
    API --> Store
    Manager --> Store
    Store --> Mongo
    Store --> Memory
```

## Why the Engine Is Shared

`shared/constants.js`, `shared/physics.js`, and `shared/ai.js` are written as
dual browser/Node modules. The same deterministic simulation can therefore:

- animate and predict shots in the browser;
- calculate AI moves;
- validate online shots on the server;
- produce identical results in automated tests.

Physics runs on a fixed 60 Hz timestep with substeps. The test suite checks
that a predicted shot and the executed shot finish in the same board state.

## Client

| File | Responsibility |
| --- | --- |
| `public/index.html` | Entry, menu, gameplay, waiting, result, rewards, and leaderboard screens |
| `public/css/styles.css` | Responsive royal green/gold interface |
| `public/js/app.js` | Screen flow, match state, HUD, timers, rewards, and leaderboard UI |
| `public/js/renderer.js` | Canvas board rendering and striker slide/pull-back interaction |
| `public/js/api.js` | REST client and offline guest fallback |
| `public/js/onlineClient.js` | Socket.IO connection and ping measurement |
| `public/js/audio.js` | Browser sound effects |

The root `index.html` and `offline/PLAY_OFFLINE_INSTANT.html` package the
client and shared engine into one self-contained file. That is the build used
for the GitHub Pages live demo. Guest/AI play remains available there; account
and online features require the Node.js server.

## Server

| Area | Responsibility |
| --- | --- |
| `server/index.js` | Express app, static hosting, health check, Socket.IO server |
| `server/routes/` | Auth, leaderboard, AI-match result, and reward endpoints |
| `server/services/authService.js` | Guest, registration, login, and guest upgrade |
| `server/services/gameManager.js` | Matchmaking, private rooms, turns, timers, reconnects, results |
| `server/services/rewardService.js` | Milestone evaluation and reward claiming |
| `server/services/leaderboardService.js` | Player ranking |
| `server/socket/socketHandler.js` | Real-time event registration |
| `server/repositories/dataStore.js` | MongoDB and in-memory persistence behind one interface |
| `server/middleware/auth.js` | JWT verification |

## Data Model

The SDD defines seven logical entities, represented by the model files in
`server/models/`:

| Entity | Purpose |
| --- | --- |
| `USERS` | Common identity for guest and registered players |
| `GUEST_SESSIONS` | Temporary guest coins and level |
| `ACCOUNTS` | Saved registered-player coins and level |
| `MATCHES` | Match mode, status, and start information |
| `MATCH_PLAYERS` | The two participant sides; AI is represented without a user record |
| `SCORES` | Match and accumulated score information |
| `REWARDS` | Milestone type, unlock state, and claim state |

## Requirements Traceability

| SRS area | Implementation |
| --- | --- |
| FR-1 to FR-5: account and access | `server/routes/authRoutes.js`, `server/services/authService.js`, `public/js/api.js` |
| FR-6 to FR-9: menu and opponent selection | `public/index.html`, `public/js/app.js`, `server/services/gameManager.js` |
| FR-10 to FR-15: core gameplay | `shared/physics.js`, `shared/constants.js`, `public/js/renderer.js` |
| FR-16 to FR-19: scoring, rewards, leaderboard | `shared/constants.js`, `server/services/rewardService.js`, `server/services/leaderboardService.js` |
| SRS 5.1: performance | Canvas rendering, fixed-timestep physics, Socket.IO events, ping display |
| SRS 5.2: security | bcrypt password hashing, JWT sessions, Helmet, server-side validation |
| SRS 5.4: reliability | Offline guest/AI fallback and online reconnect grace period |
| SRS 5.7: portability | Responsive browser client for desktop and mobile |

## Implementation Notes

- The SDD proposed Phaser. The final client uses a custom Canvas renderer to
  keep the browser build lightweight and self-contained.
- AI matches can continue in the static/offline build. Online matches are
  server-coordinated so turns and results can be validated centrally.
- Without `MONGODB_URI`, data is intentionally temporary. Configure MongoDB
  Atlas for persistent production accounts and leaderboard data.
- A single server instance is recommended for the current in-memory Socket.IO
  room state. Horizontal scaling would require a shared Socket.IO adapter and
  external match-state storage.
