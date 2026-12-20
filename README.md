<div align="center">

<img src="assets/banner.svg" alt="Carrom Royal — Carrom Multiplayer Game" width="100%" />

# 🎯 Carrom Multiplayer Game

### Carrom Royal — a real-time, web-based Carrom experience with AI, online 1v1, accounts, rewards, and a leaderboard.

[![Play Online Multiplayer](https://img.shields.io/badge/🌐_PLAY_ONLINE_MULTIPLAYER-Render-047857?style=for-the-badge)](https://carrom-multiplayer-sg.onrender.com)
[![Play Live Demo](https://img.shields.io/badge/▶_INSTANT_AI_DEMO-GitHub_Pages-2563eb?style=for-the-badge)](https://marwat-12.github.io/Carrom-Multiplayer-Game/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Real--time_1v1-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Tests](https://img.shields.io/badge/Core_Tests-9_Passing-2563eb?style=for-the-badge)](tests/runTests.js)

**[🌐 Play online multiplayer](https://carrom-multiplayer-sg.onrender.com)** ·
**[▶ Instant AI demo](https://marwat-12.github.io/Carrom-Multiplayer-Game/)** ·
**[📄 SRS](docs/Carrom_Multiplayer_SRS.pdf)** ·
**[🏗️ SDD](docs/Carrom_Multiplayer_SDD_Updated.pdf)** ·
**[🚀 Deployment Guide](docs/DEPLOYMENT.md)** ·
**[🧭 Architecture](docs/ARCHITECTURE.md)**

</div>

> **Play online:** The full Node.js + Socket.IO server is live on Render at **[carrom-multiplayer-sg.onrender.com](https://carrom-multiplayer-sg.onrender.com)** for Quick Match, private rooms, accounts, rewards, and leaderboard. GitHub Pages also hosts the static instant-play build for **Guest + Play vs AI** with no installation. The free Render service may take a short while to wake after inactivity.

---

## 🎬 Watch the Trailer

<div align="center">

[![Carrom Royal trailer preview — pocket the queen and cover with your coin](assets/trailer-preview.gif)](assets/trailer.mp4)

**[▶ Watch the full 25-second Carrom Royal trailer](assets/trailer.mp4)** — slide the striker, line up your shot, pocket the queen, and cover with your coin for +50 bonus points.

</div>

---

## 📸 Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/02-main-menu.png" alt="Carrom Royal main menu with Play vs AI and Play Online" width="100%" />
      <br /><strong>Main Menu</strong><br />AI difficulty, quick online match, private rooms, rewards, and leaderboard.
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/04-aiming.png" alt="Aiming the striker on the Carrom board" width="100%" />
      <br /><strong>Drag, Aim &amp; Shoot</strong><br />Position the striker on the baseline, pull back, and release.
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/05-break-shot.png" alt="Coins scattering after the opening break shot" width="100%" />
      <br /><strong>Deterministic Physics</strong><br />The opening break, simulated with the shared game engine.
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/01-entry.png" alt="Carrom Royal entry screen with guest play, login, and registration" width="100%" />
      <br /><strong>Guest or Account</strong><br />Jump in instantly as a guest, or register to save coins and level.
    </td>
  </tr>
</table>

<div align="center">
  <img src="assets/screenshots/03-gameplay.png" alt="Full Carrom board at the start of a match" width="82%" />
  <br /><em>Full-board gameplay — 9 white coins, 9 black coins, and the red queen.</em>
</div>

---

## ✨ Highlights

- **▶ Instant live play** — open the demo, choose **Play as Guest**, and start an AI match in two clicks.
- **🤖 Three AI levels** — Easy, Medium, and Hard opponents powered by the shared shot-planning AI.
- **🌐 Real-time online 1v1** — quick-match queue, private room codes, turn timers, ping display, and reconnect support through Socket.IO.
- **🎯 Deterministic physics engine** — fixed-timestep simulation shared by browser and server, so prediction and authoritative results stay in sync.
- **👑 Complete Carrom rules** — queen cover, striker fouls, extra turns, opponent-coin scoring, win detection, and turn timeouts.
- **👤 Guest + registered accounts** — JWT authentication, bcrypt password hashing, guest-to-account upgrade, and saved coins/level.
- **🏆 Rewards & leaderboard** — five milestone rewards, claim flow, accumulated score, wins, and player ranking.
- **📱 Responsive board** — full-viewport Canvas rendering designed for desktop and mobile, with sound and fullscreen controls.
- **🗄️ Zero-config or MongoDB** — runs immediately with the built-in in-memory store, or persists data in MongoDB Atlas when `MONGODB_URI` is configured.
- **🚀 Multiple deployment paths** — GitHub Pages live demo, Render Blueprint, Docker, PM2/VPS, Nginx, and one-click Windows launchers.

---

## 🎮 How to Play

1. Open the **[online multiplayer game](https://carrom-multiplayer-sg.onrender.com)** for Quick Match and private rooms, or the **[instant AI demo](https://marwat-12.github.io/Carrom-Multiplayer-Game/)**.
2. Click **Play as Guest**.
3. Choose **Easy**, **Medium**, or **Hard**, then click **Start Match**.
4. Drag the striker left or right along your baseline to position it.
5. Pull back to aim and control power, then release to shoot.
6. Pocket your coins, cover the queen, avoid striker fouls, and outscore your opponent.

### Scoring

| Event | Points / Result |
| --- | ---: |
| Pocket your own coin | **+20** and keep the turn |
| Pocket an opponent coin | **+10** |
| Pocket and cover the queen | **+50 queen bonus** |
| Queen not covered on the next shot | Queen returns to the board |
| Striker foul | **−10**, one pocketed own coin returns, turn switches |
| Match win | **+100 coins** |
| Match loss | **+20 coins** |
| Turn limit | **15 seconds** |

### Reward Milestones

| Reward | Unlock condition | Bonus |
| --- | --- | ---: |
| 🥇 First Victory | Win your first match | 100 coins |
| 🎯 Sharp Shooter | Reach 150 accumulated score | 150 coins |
| 👑 Queen Master | Reach 400 accumulated score | 300 coins |
| 🏆 Carrom Champion | Reach 1,000 accumulated score | 500 coins |
| 🌟 Grand Master | Reach Level 5 | 750 coins |

---

## 🧩 Game Modes

| Mode | Where it runs | What you get |
| --- | --- | --- |
| **Live Demo / Offline** | GitHub Pages or [`offline/PLAY_OFFLINE_INSTANT.html`](offline/PLAY_OFFLINE_INSTANT.html) | Guest entry and full AI gameplay in one self-contained HTML file |
| **Play vs AI** | Browser + optional server account | Easy/Medium/Hard AI, scoring, rewards, saved progress |
| **Online Quick Match** | Node.js + Socket.IO server | Real-time 1v1 matchmaking against another player |
| **Private Room** | Node.js + Socket.IO server | Create a room, share the 6-character code, and play a friend |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Player["🎮 Player Browser<br/>HTML5 Canvas UI"] -->|"REST: auth, rewards,<br/>leaderboard"| API["⚙️ Node.js + Express API"]
    Player <-->|"Socket.IO<br/>real-time match events"| Game["🏆 Game Manager<br/>rooms, turns, validation"]
    Player -.->|"shared deterministic<br/>physics + AI"| Shared["🎯 Shared Engine<br/>constants • physics • AI"]
    Game --> Shared
    API --> Store["🗄️ Data Store"]
    Game --> Store
    Store --> Memory["In-memory<br/>zero-config mode"]
    Store --> Mongo["MongoDB Atlas<br/>persistent mode"]
```

The browser and server use the same files in [`shared/`](shared/) for board constants, physics, and AI. That design keeps the client responsive while allowing the server to validate online moves, turns, scoring, and match results instead of trusting the client.

More detail: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

---

## 🛠️ Technology Stack

| Layer | Technology |
| --- | --- |
| Game client | HTML5, CSS3, Vanilla JavaScript, Canvas 2D |
| Backend | Node.js, Express |
| Real-time multiplayer | Socket.IO over WebSockets |
| Authentication | JWT, bcryptjs password hashing |
| Database | MongoDB / Mongoose, with in-memory fallback |
| Security | Helmet, CORS, server-side move and score validation |
| Testing | Node.js core-engine test suite |
| Deployment | GitHub Pages, Render, Docker, PM2, Nginx, Cloudflare Tunnel option |

> The SDD originally proposed Phaser for the client. The implemented game uses a custom HTML5 Canvas renderer, which keeps the live build lightweight and dependency-free in the browser.

---

## 🚀 Run the Full Multiplayer Server Locally

### Prerequisites

- Node.js 18 or newer
- npm

```bash
git clone https://github.com/marwat-12/Carrom-Multiplayer-Game.git
cd Carrom-Multiplayer-Game
npm install
npm start
```

Then open **http://localhost:3000**.

Check the server health endpoint:

```text
http://localhost:3000/health
```

### Environment Variables

Copy `.env.example` to `.env` and adjust the values:

```env
PORT=3000
NODE_ENV=development
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
MONGODB_URI=
CORS_ORIGIN=*
```

Leave `MONGODB_URI` empty for instant zero-config testing. Add a MongoDB Atlas connection string when accounts, rewards, and leaderboard data must survive server restarts.

### Windows / macOS Launchers

- Windows: double-click [`PLAY_CARROM.bat`](PLAY_CARROM.bat)
- macOS/Linux: run [`PLAY_CARROM.command`](PLAY_CARROM.command)
- No Node.js installed? Open [`offline/PLAY_OFFLINE_INSTANT.html`](offline/PLAY_OFFLINE_INSTANT.html) for instant AI play.

---

## ☁️ Deployment

| Target | Best for | Guide |
| --- | --- | --- |
| **GitHub Pages** | Public live demo, Guest + AI | Automatic from this repository |
| **Render** | **[Live full online multiplayer](https://carrom-multiplayer-sg.onrender.com)** with the included `render.yaml` | [Deployment Guide](docs/DEPLOYMENT.md#render-full-multiplayer) |
| **Docker** | Portable full-server deployment | [Deployment Guide](docs/DEPLOYMENT.md#docker) |
| **Windows VPS / RDP** | PM2, auto-start, and Cloudflare Tunnel link | [Deployment Guide](docs/DEPLOYMENT.md#windows-vps--rdp) |
| **Linux VPS + Nginx** | Custom domain and reverse proxy | [Deployment Guide](docs/DEPLOYMENT.md#linux-vps-with-nginx) |

---

## 📚 Project Documentation

This project was developed for **Software Design & Architecture (SDA)** and includes the complete requirements and design documents:

| Document | Description |
| --- | --- |
| 📄 **[Software Requirements Specification (SRS)](docs/Carrom_Multiplayer_SRS.pdf)** | Functional requirements FR-1 to FR-19, non-functional requirements, use-case, class, activity, sequence, state-machine, and timing diagrams |
| 🏗️ **[Software Design Document (SDD)](docs/Carrom_Multiplayer_SDD_Updated.pdf)** | Three-layer architecture, technology stack, seven-entity data model, SRS mapping, security constraints, and design decisions |
| 🧭 **[Architecture Notes](docs/ARCHITECTURE.md)** | How the implemented code maps to the SRS/SDD |
| 🚀 **[Deployment Guide](docs/DEPLOYMENT.md)** | Render, Docker, VPS, Nginx, and environment setup |

### Requirements at a Glance

- Guest, registration, login, guest upgrade, and saved progress — **FR-1 to FR-5**
- Main menu, AI selection, and online opponent selection — **FR-6 to FR-9**
- Standard rack, striker shooting, pocket detection, queen cover, turns, and winner — **FR-10 to FR-15**
- Scoring, reward unlock/claim, and leaderboard — **FR-16 to FR-19**
- Performance, security, usability, reliability, scalability, maintainability, and portability targets in SRS Section 5

---

## 🗂️ Repository Structure

```text
Carrom-Multiplayer-Game/
├── index.html                    # GitHub Pages live demo (self-contained)
├── assets/
│   ├── banner.svg
│   └── screenshots/              # Real gameplay screenshots
├── public/                       # Full web client served by Express
│   ├── index.html
│   ├── css/styles.css
│   └── js/                       # App, renderer, API, audio, online client
├── server/                       # Express API + Socket.IO multiplayer server
│   ├── config/                   # Database connection
│   ├── middleware/               # JWT authentication
│   ├── models/                   # Seven data entities from the SDD
│   ├── repositories/             # MongoDB / in-memory data store
│   ├── routes/                   # Auth, leaderboard, matches, rewards
│   ├── services/                 # Game manager, auth, rewards, leaderboard
│   └── socket/                   # Real-time match events
├── shared/                       # Deterministic engine used by client + server
│   ├── constants.js
│   ├── physics.js
│   └── ai.js
├── offline/                      # Instant offline HTML build + guide
├── docs/                         # SRS, SDD, architecture, deployment
├── tests/runTests.js             # Core engine tests
├── render.yaml                   # Render Blueprint
├── Dockerfile                    # Container deployment
├── PLAY_CARROM.bat               # Windows launcher
├── CLICK_TO_MANAGE_VPS.bat       # Windows VPS manager launcher
└── vps-manager.ps1               # Automated VPS setup/management
```

---

## ✅ Testing

Run the core engine tests:

```bash
npm test
```

The suite currently verifies **9 behaviours**, including:

- Correct opening rack: 9 white, 9 black, and 1 queen
- Deterministic break-shot physics
- Own-coin scoring and extra turn
- Queen pending-cover, return, and covered-bonus rules
- Striker foul penalty and coin return
- Valid AI moves on Easy, Medium, and Hard
- Shot-predictor accuracy against live physics
- 15-second turn timeout handling

---

## 🔌 API & Real-Time Events

### REST API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/guest` | Start a guest session |
| `POST` | `/api/auth/register` | Create an account |
| `POST` | `/api/auth/login` | Log in |
| `POST` | `/api/auth/upgrade` | Upgrade a guest while keeping progress |
| `GET` | `/api/auth/me` | Current player profile |
| `GET` | `/api/leaderboard` | Ranked players |
| `GET` | `/api/rewards` | Reward milestones and states |
| `POST` | `/api/rewards/:milestoneType/claim` | Claim an unlocked reward |
| `POST` | `/api/matches/ai-complete` | Record an AI match result |
| `GET` | `/health` | Deployment health check |

### Socket.IO Events

`join_queue`, `leave_queue`, `create_room`, `join_room`, `reconnect_match`, `position_striker`, `shoot`, `forfeit_match`, and `ping_check`.

---

## 👥 Project Team

| Member | Roll No. |
| --- | --- |
| **Mudassir Ghazi** | 41015 |
| **Shamas Ahmed** | 41151 |

**Course:** Software Design & Architecture (SDA)  
**Instructor:** Ma'am Maria Manzoor

---

## 🛣️ Future Roadmap

- Local two-player mode on one device
- In-match chat
- Tournament brackets
- Persistent match history and player statistics
- Seasonal leaderboards and additional reward milestones

These items are recorded as future considerations in the SRS and are outside Version 1.0 scope.

---

<div align="center">

### ⭐ If you enjoyed the game, consider starring the repository.

**[🌐 Play Carrom Royal Online](https://carrom-multiplayer-sg.onrender.com)** · **[▶ Instant AI Demo](https://marwat-12.github.io/Carrom-Multiplayer-Game/)**

Made with JavaScript, Canvas, Node.js, and Socket.IO.

</div>
