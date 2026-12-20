/**
 * Socket.IO Real-Time Online Client Wrapper with Live WebSocket Ping Measurement
 */
(function (root) {
  'use strict';

  class OnlineClient {
    constructor(handlers = {}) {
      this.socket = null;
      this.handlers = handlers;
    }

    connect(token) {
      if (this.socket && this.socket.connected) return this.socket;
      if (typeof root.io !== 'function') {
        throw new Error('Real-time server is currently unavailable.');
      }

      this.disconnect();
      this.socket = root.io({
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 12,
        reconnectionDelay: 1200
      });

      this.socket.on('connect', () => {
        this.handlers.onConnect && this.handlers.onConnect();
      });

      this.socket.on('disconnect', (reason) => {
        this.handlers.onDisconnect && this.handlers.onDisconnect(reason);
      });

      this.socket.on('connect_error', (err) => {
        this.handlers.onError && this.handlers.onError(err.message || 'Connection error');
      });

      const forwardEvents = [
        'queue_joined',
        'queue_left',
        'room_created',
        'match_started',
        'match_reconnected',
        'reconnect_none',
        'opponent_striker_move',
        'shot_executed',
        'turn_timeout',
        'opponent_disconnected',
        'opponent_reconnected',
        'match_over',
        'match_error'
      ];

      for (const ev of forwardEvents) {
        this.socket.on(ev, (payload) => {
          const fn = this.handlers[ev];
          if (fn) fn(payload);
        });
      }

      return this.socket;
    }

    isConnected() {
      return Boolean(this.socket && this.socket.connected);
    }

    measurePing() {
      return new Promise((resolve) => {
        if (!this.isConnected()) return resolve(null);
        const start = performance.now();
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) { settled = true; resolve(null); }
        }, 3000);
        this.socket.emit('ping_check', start, () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(Math.max(1, Math.round(performance.now() - start)));
          }
        });
      });
    }

    emit(event, payload) {
      if (this.socket && this.socket.connected) {
        this.socket.emit(event, payload);
      }
    }

    disconnect() {
      if (this.socket) {
        this.socket.removeAllListeners();
        this.socket.disconnect();
        this.socket = null;
      }
    }
  }

  root.OnlineClient = OnlineClient;
})(window);
