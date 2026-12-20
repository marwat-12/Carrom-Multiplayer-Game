require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');

const { connectDatabase, isMongoConnected } = require('./config/db');
const GameManager = require('./services/gameManager');
const registerSocketHandlers = require('./socket/socketHandler');

const authRoutes = require('./routes/authRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const rewardRoutes = require('./routes/rewardRoutes');
const matchRoutes = require('./routes/matchRoutes');

const PORT = Number(process.env.PORT) || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
const server = http.createServer(app);

// Security & JSON middleware (CSP configured cleanly for self-hosted app + Canvas)
app.use(
  helmet({
    contentSecurityPolicy: false
  })
);
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: '100kb' }));

// Health check endpoint for Render zero-downtime deploys
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'carrom-multiplayer',
    database: isMongoConnected() ? 'mongodb' : 'in-memory',
    uptimeSec: Math.round(process.uptime())
  });
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/rewards', rewardRoutes);
app.use('/api/matches', matchRoutes);

// Serve shared deterministic physics/constants/AI scripts & static frontend
const staticOptions = {
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  }
};
app.use('/shared', express.static(path.join(__dirname, '..', 'shared'), staticOptions));
app.use(express.static(path.join(__dirname, '..', 'public'), staticOptions));

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Socket.IO Server
const io = new Server(server, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST']
  },
  pingInterval: 10000,
  pingTimeout: 20000
});

const gameManager = new GameManager(io);
registerSocketHandlers(io, gameManager);

async function start() {
  await connectDatabase();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Carrom Multiplayer running on http://localhost:${PORT}`);
  });
}

start();

// Graceful shutdown for Render
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received, shutting down gracefully...');
  server.close(() => process.exit(0));
});
