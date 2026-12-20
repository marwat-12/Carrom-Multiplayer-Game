const { verifyToken } = require('../middleware/auth');
const dataStore = require('../repositories/dataStore');
const authService = require('../services/authService');

function registerSocketHandlers(io, gameManager) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication token required'));
      const decoded = verifyToken(token);
      const userDoc = await dataStore.findUserById(decoded.userID);
      if (!userDoc) return next(new Error('Session user not found'));
      socket.user = await authService.buildUserProfile(userDoc);
      next();
    } catch (err) {
      next(new Error('Invalid or expired session token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;

    // Lightweight WebSocket RTT ping measurement
    socket.on('ping_check', (clientTs, ack) => {
      if (typeof ack === 'function') ack(clientTs);
    });

    socket.on('join_queue', () => {
      gameManager.joinQueue(socket, user);
    });

    socket.on('leave_queue', () => {
      gameManager.leaveQueue(socket.id);
      socket.emit('queue_left');
    });

    socket.on('create_room', () => {
      gameManager.createPrivateRoom(socket, user);
    });

    socket.on('join_room', ({ roomCode } = {}) => {
      gameManager.joinPrivateRoom(socket, user, roomCode);
    });

    socket.on('reconnect_match', () => {
      gameManager.reconnectPlayer(socket, user);
    });

    socket.on('position_striker', ({ strikerX } = {}) => {
      gameManager.handlePositionStriker(socket, user, strikerX);
    });

    socket.on('shoot', (payload = {}) => {
      gameManager.handleShoot(socket, user, payload);
    });

    socket.on('forfeit_match', () => {
      gameManager.handleForfeit(socket, user);
    });

    socket.on('disconnect', () => {
      gameManager.handleDisconnect(socket, user);
    });
  });
}

module.exports = registerSocketHandlers;
