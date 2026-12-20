const crypto = require('crypto');
const C = require('../../shared/constants');
const { CarromGame } = require('../../shared/physics');
const dataStore = require('../repositories/dataStore');
const authService = require('./authService');
const rewardService = require('./rewardService');

/**
 * Server-Authoritative Online Match Manager
 * Implements SRS 6.4.3 (Play Online Carrom Match) & 6.5.3 (Online State Machine with Reconnecting)
 */
class GameManager {
  constructor(io) {
    this.io = io;
    this.queue = [];            // [{ socketId, userID, username, level }]
    this.rooms = new Map();     // roomCode -> Room
    this.userToRoom = new Map();// userID -> roomCode
  }

  _genRoomCode() {
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  getRoomByUser(userID) {
    const code = this.userToRoom.get(String(userID));
    return code ? this.rooms.get(code) : null;
  }

  leaveQueue(socketId) {
    this.queue = this.queue.filter((q) => q.socketId !== socketId);
  }

  /**
   * Public matchmaking queue (FR-9)
   */
  joinQueue(socket, user) {
    // Check if user already has an active room to reconnect to
    const existing = this.getRoomByUser(user.userID);
    if (existing && existing.status !== 'FINISHED') {
      return this.reconnectPlayer(socket, user);
    }

    // Prevent duplicate queueing
    this.leaveQueue(socket.id);
    this.queue = this.queue.filter((q) => q.userID !== user.userID);

    if (this.queue.length > 0) {
      const opponent = this.queue.shift();
      const oppSocket = this.io.sockets.sockets.get(opponent.socketId);
      if (!oppSocket) {
        return this.joinQueue(socket, user);
      }
      const room = this._createMatchRoom(
        { socketId: opponent.socketId, userID: opponent.userID, username: opponent.username, level: opponent.level },
        { socketId: socket.id, userID: user.userID, username: user.username, level: user.level || 1 }
      );
      oppSocket.join(room.code);
      socket.join(room.code);
      this._broadcastMatchStart(room);
      return { matched: true, roomCode: room.code };
    }

    this.queue.push({
      socketId: socket.id,
      userID: user.userID,
      username: user.username,
      level: user.level || 1
    });
    socket.emit('queue_joined', { message: 'Searching for an online opponent...' });
    return { matched: false };
  }

  /**
   * Create a private room with a 6-char invite code
   */
  createPrivateRoom(socket, user) {
    this.leaveQueue(socket.id);
    const code = this._genRoomCode();
    const room = {
      code,
      status: 'WAITING',
      game: new CarromGame({ mode: 'ONLINE' }),
      startTime: new Date(),
      turnTimer: null,
      turnDeadline: null,
      players: [
        {
          side: 0,
          userID: user.userID,
          username: user.username,
          level: user.level || 1,
          socketId: socket.id,
          connected: true,
          disconnectTimer: null
        },
        null
      ]
    };
    this.rooms.set(code, room);
    this.userToRoom.set(String(user.userID), code);
    socket.join(code);
    socket.emit('room_created', { roomCode: code });
    return room;
  }

  /**
   * Join an existing private room by code
   */
  joinPrivateRoom(socket, user, rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      socket.emit('match_error', { message: 'Room not found. Check the code and try again.' });
      return null;
    }
    if (room.status !== 'WAITING' || room.players[1]) {
      socket.emit('match_error', { message: 'Room is already full or in progress.' });
      return null;
    }
    if (room.players[0].userID === user.userID) {
      socket.emit('match_error', { message: 'You are already in this room.' });
      return null;
    }

    room.players[1] = {
      side: 1,
      userID: user.userID,
      username: user.username,
      level: user.level || 1,
      socketId: socket.id,
      connected: true,
      disconnectTimer: null
    };
    room.status = 'IN_PROGRESS';
    room.startTime = new Date();
    this.userToRoom.set(String(user.userID), code);
    socket.join(code);
    this._broadcastMatchStart(room);
    return room;
  }

  _createMatchRoom(p0, p1) {
    const code = this._genRoomCode();
    const room = {
      code,
      status: 'IN_PROGRESS',
      game: new CarromGame({ mode: 'ONLINE' }),
      startTime: new Date(),
      turnTimer: null,
      turnDeadline: null,
      players: [
        { side: 0, ...p0, connected: true, disconnectTimer: null },
        { side: 1, ...p1, connected: true, disconnectTimer: null }
      ]
    };
    this.rooms.set(code, room);
    this.userToRoom.set(String(p0.userID), code);
    this.userToRoom.set(String(p1.userID), code);
    return room;
  }

  _clearTurnTimer(room) {
    if (room && room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    if (room) room.turnDeadline = null;
  }

  _startTurnTimer(room, extraDelayMs = 0) {
    this._clearTurnTimer(room);
    if (!room || room.status !== 'IN_PROGRESS' || room.game.status !== 'AIMING') return;
    const baseMs = C.TURN_TIME_LIMIT_MS || 15000;
    const totalMs = baseMs + Math.max(0, extraDelayMs);
    room.turnDeadline = Date.now() + totalMs;
    room.turnTimer = setTimeout(() => {
      this._onTurnTimeout(room);
    }, totalMs);
  }

  _onTurnTimeout(room) {
    if (!room || room.status !== 'IN_PROGRESS' || room.game.status !== 'AIMING') return;
    const res = room.game.handleTurnTimeout();
    if (!res.ok) return;

    this._startTurnTimer(room, 0);
    this.io.to(room.code).emit('turn_timeout', {
      timedOutSide: res.timedOutSide,
      nextTurn: res.nextTurn,
      queenReturned: res.queenReturned,
      turnDeadline: room.turnDeadline,
      turnDurationMs: C.TURN_TIME_LIMIT_MS || 15000,
      authoritativeState: room.game.serialize()
    });
  }

  _broadcastMatchStart(room) {
    this._startTurnTimer(room, 0);
    const state = room.game.serialize();
    const playersInfo = room.players.map((p) => ({
      side: p.side,
      userID: p.userID,
      username: p.username,
      level: p.level,
      color: p.side === 0 ? 'white' : 'black'
    }));

    for (const p of room.players) {
      if (!p) continue;
      this.io.to(p.socketId).emit('match_started', {
        roomCode: room.code,
        yourSide: p.side,
        players: playersInfo,
        state,
        turnDeadline: room.turnDeadline,
        turnDurationMs: C.TURN_TIME_LIMIT_MS || 15000
      });
    }
  }

  /**
   * Live striker positioning preview broadcast to opponent
   */
  handlePositionStriker(socket, user, strikerX) {
    const room = this.getRoomByUser(user.userID);
    if (!room || room.status !== 'IN_PROGRESS') return;
    const player = room.players.find((p) => p && p.userID === user.userID);
    if (!player || room.game.turn !== player.side) return;

    if (room.game.setStrikerX(strikerX)) {
      socket.to(room.code).emit('opponent_striker_move', {
        side: player.side,
        strikerX: room.game.striker.x
      });
    }
  }

  /**
   * Authoritative shot execution & broadcast (SRS 5.2 Security & 5.1 <300ms sync)
   */
  async handleShoot(socket, user, { strikerX, angle, power }) {
    const room = this.getRoomByUser(user.userID);
    if (!room || room.status !== 'IN_PROGRESS') {
      return socket.emit('match_error', { message: 'No active online match.' });
    }
    const player = room.players.find((p) => p && p.userID === user.userID);
    if (!player || room.game.turn !== player.side) {
      return socket.emit('match_error', { message: 'Not your turn.' });
    }

    // 1. Validate & initiate shot
    const shotResult = room.game.shoot(strikerX, Number(angle), Number(power));
    if (!shotResult.ok) {
      return socket.emit('match_error', { message: shotResult.error });
    }

    // 2. Clear current turn timer & run authoritative physics simulation
    this._clearTurnTimer(room);
    const simResult = room.game.simulateShotToCompletion();
    const finalState = room.game.serialize();
    if (room.game.status === 'AIMING') {
      const animDelayMs = Math.min(4500, Math.round((simResult.frames || 0) * (1000 / 60)));
      this._startTurnTimer(room, animDelayMs);
    }

    // 3. Emit both the exact shot impulse (so clients animate smoothly at 60 FPS)
    //    AND the authoritative post-shot state snapshot to guarantee 100% sync.
    this.io.to(room.code).emit('shot_executed', {
      shot: shotResult.shot,
      authoritativeState: finalState,
      resolution: simResult.resolution,
      turnDeadline: room.turnDeadline,
      turnDurationMs: C.TURN_TIME_LIMIT_MS || 15000
    });

    // 4. If match finished, persist match, scores, coins, and check reward milestones
    if (room.game.status === 'FINISHED') {
      await this._finalizeMatch(room, room.game.winner, 'NORMAL');
    }
  }

  /**
   * SRS 5.4 & 6.5.3: Hold match state on disconnect & allow reconnection within grace window
   */
  handleDisconnect(socket, user) {
    this.leaveQueue(socket.id);
    if (!user) return;
    const room = this.getRoomByUser(user.userID);
    if (!room) return;

    if (room.status === 'WAITING') {
      this._cleanupRoom(room);
      return;
    }
    if (room.status !== 'IN_PROGRESS') return;

    const player = room.players.find((p) => p && p.userID === user.userID);
    if (!player || player.socketId !== socket.id) return;

    player.connected = false;
    socket.to(room.code).emit('opponent_disconnected', {
      username: player.username,
      graceMs: C.RECONNECT_GRACE_MS
    });

    player.disconnectTimer = setTimeout(async () => {
      if (!player.connected && room.status === 'IN_PROGRESS') {
        const winnerSide = 1 - player.side;
        await this._finalizeMatch(room, winnerSide, 'DISCONNECT_TIMEOUT');
      }
    }, C.RECONNECT_GRACE_MS);
  }

  /**
   * Reconnect player to held match state
   */
  reconnectPlayer(socket, user) {
    const room = this.getRoomByUser(user.userID);
    if (!room || room.status === 'FINISHED') {
      socket.emit('reconnect_none');
      return { reconnected: false };
    }
    const player = room.players.find((p) => p && p.userID === user.userID);
    if (!player) return { reconnected: false };

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    player.connected = true;
    player.socketId = socket.id;
    socket.join(room.code);

    const playersInfo = room.players.filter(Boolean).map((p) => ({
      side: p.side,
      userID: p.userID,
      username: p.username,
      level: p.level,
      color: p.side === 0 ? 'white' : 'black'
    }));

    socket.emit('match_reconnected', {
      roomCode: room.code,
      yourSide: player.side,
      players: playersInfo,
      state: room.game.serialize(),
      turnDeadline: room.turnDeadline,
      turnDurationMs: C.TURN_TIME_LIMIT_MS || 15000
    });
    socket.to(room.code).emit('opponent_reconnected', { username: player.username });
    return { reconnected: true, roomCode: room.code };
  }

  async handleForfeit(socket, user) {
    const room = this.getRoomByUser(user.userID);
    if (!room || room.status !== 'IN_PROGRESS') return;
    const player = room.players.find((p) => p && p.userID === user.userID);
    if (!player) return;
    await this._finalizeMatch(room, 1 - player.side, 'FORFEIT');
  }

  async _finalizeMatch(room, winnerSide, reason) {
    if (room.status === 'FINISHED') return;
    this._clearTurnTimer(room);
    room.status = 'FINISHED';
    room.game.status = 'FINISHED';
    room.game.winner = winnerSide;

    const p0 = room.players[0];
    const p1 = room.players[1];
    const winnerPlayer = room.players[winnerSide];

    try {
      const matchDoc = await dataStore.recordCompletedMatch({
        selectedMode: 'ONLINE',
        winnerUserID: winnerPlayer ? winnerPlayer.userID : null,
        winnerSide,
        startTime: room.startTime,
        participants: [
          {
            userID: p0.userID,
            side: 'WHITE',
            participantType: 'USER',
            finalScore: room.game.scores[0]
          },
          {
            userID: p1.userID,
            side: 'BLACK',
            participantType: 'USER',
            finalScore: room.game.scores[1]
          }
        ]
      });

      const unlockedMap = {};
      for (const p of [p0, p1]) {
        const didWin = p.side === winnerSide;
        const matchScore = room.game.scores[p.side];
        const coinsDelta = didWin ? C.SCORING.WIN_COINS_BONUS : C.SCORING.LOSS_COINS_BONUS;

        await dataStore.addScore(p.userID, matchDoc.matchID, matchScore);
        await authService.creditUserProgress(p.userID, {
          coinsDelta,
          didWin,
          matchCompleted: true
        });
        unlockedMap[p.userID] = await rewardService.evaluateAndUnlockMilestones(p.userID);
      }

      for (const p of [p0, p1]) {
        const profile = await authService.buildUserProfile(await dataStore.findUserById(p.userID));
        this.io.to(p.socketId).emit('match_over', {
          winnerSide,
          winnerName: winnerPlayer ? winnerPlayer.username : 'Winner',
          reason,
          scores: room.game.scores,
          newlyUnlockedRewards: unlockedMap[p.userID] || [],
          profile
        });
      }
    } catch (err) {
      console.error('[GameManager] Failed to persist match result:', err);
    }

    this._cleanupRoom(room);
  }

  _cleanupRoom(room) {
    this._clearTurnTimer(room);
    for (const p of room.players) {
      if (!p) continue;
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      this.userToRoom.delete(String(p.userID));
    }
    this.rooms.delete(room.code);
  }
}

module.exports = GameManager;
