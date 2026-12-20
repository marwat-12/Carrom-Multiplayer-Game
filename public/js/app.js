/**
 * Carrom Royal — Main Frontend Application Controller
 * Full-screen minimal UI, zero-text gameplay mode, authentic 2-stage striker placement & shoot.
 */
(function () {
  'use strict';

  const C = window.CarromConstants;
  const { CarromGame } = window.CarromEngine;
  const { AIOpponent } = window.CarromAI;
  const API = window.CarromAPI;
  const AudioFX = window.CarromAudio;

  const state = {
    user: null,
    mode: 'AI',
    aiDifficulty: 'medium',
    game: null,
    ai: new AIOpponent('medium'),
    yourSide: 0,
    players: [
      { side: 0, username: 'White', color: 'white' },
      { side: 1, username: 'AI', color: 'black' }
    ],
    pendingAuthoritativeState: null,
    pendingOnlineMatchOver: null,
    predictedOwnShot: false,
    inOnlineMatch: false,
    rafId: null,
    aiTimeoutId: null,
    predictorEnabled: false,
    turnDeadlineMs: null,
    pendingTurnDeadline: null,
    turnTimerInterval: null
  };

  const $ = (id) => document.getElementById(id);

  function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $(screenId).classList.add('active');
    if (screenId === 'screen-game' && renderer) {
      setTimeout(() => renderer.resize(), 30);
    }
  }

  function showModal(id) { $(id).hidden = false; }
  function hideModal(id) { $(id).hidden = true; }

  function toast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    $('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  // Initialize upgraded renderer with 2-stage baseline slide callback
  let lastStrikerEmitAt = 0;
  let pendingStrikerEmit = null;
  const renderer = new window.CarromRenderer($('carrom-canvas'), {
    onShoot: handleLocalShoot,
    onStrikerSlide: (logicalX, isValid) => {
      if (state.mode !== 'ONLINE' || !isValid) return;
      // Throttle to ~25 updates/sec with a trailing send, so dragging the
      // striker does not flood the socket with a packet per pointermove.
      const now = performance.now();
      const send = () => {
        lastStrikerEmitAt = performance.now();
        pendingStrikerEmit = null;
        online.emit('position_striker', { strikerX: logicalX });
      };
      if (now - lastStrikerEmitAt >= 40) {
        if (pendingStrikerEmit) { clearTimeout(pendingStrikerEmit); pendingStrikerEmit = null; }
        send();
      } else if (!pendingStrikerEmit) {
        pendingStrikerEmit = setTimeout(send, 40 - (now - lastStrikerEmitAt));
      }
    }
  });

  const online = new window.OnlineClient({
    onConnect() {
      if (state.inOnlineMatch) online.emit('reconnect_match');
    },
    onDisconnect() {
      if (state.inOnlineMatch) {
        $('reconnect-title').textContent = '...';
        $('reconnect-msg').textContent = '';
        $('reconnect-overlay').hidden = false;
      }
    },
    onError(msg) {
      hideModal('modal-waiting');
      toast(msg);
    },
    queue_joined() {
      $('waiting-title').textContent = 'Finding Opponent...';
      $('waiting-subtitle').textContent = '';
      $('waiting-room-code-box').hidden = true;
      showModal('modal-waiting');
    },
    room_created({ roomCode }) {
      $('waiting-title').textContent = 'Room Code';
      $('waiting-subtitle').textContent = '';
      $('waiting-room-code').textContent = roomCode;
      $('waiting-room-code-box').hidden = false;
      showModal('modal-waiting');
    },
    match_started(payload) {
      hideModal('modal-waiting');
      $('reconnect-overlay').hidden = true;
      startOnlineMatch(payload);
    },
    match_reconnected(payload) {
      $('reconnect-overlay').hidden = true;
      startOnlineMatch(payload);
    },
    opponent_striker_move({ strikerX }) {
      if (state.game && state.game.status === 'AIMING') {
        state.game.striker.x = strikerX;
      }
    },
    shot_executed({ shot, authoritativeState, turnDeadline }) {
      if (!state.game) return;
      stopTurnTimer();
      renderer.setInteractive(false);
      const isOwnPredictedShot = state.predictedOwnShot && shot.side === state.yourSide;
      state.predictedOwnShot = false;
      if (isOwnPredictedShot && state.game.status === 'SIMULATING') {
        // Own shot already animating locally (client prediction); the
        // authoritative snapshot is applied when the animation resolves.
        state.pendingAuthoritativeState = authoritativeState;
        state.pendingTurnDeadline = turnDeadline || null;
        return;
      }
      if (isOwnPredictedShot) {
        // Local animation finished before the server replied: reconcile now.
        state.pendingAuthoritativeState = null;
        state.pendingTurnDeadline = null;
        state.game.loadState(authoritativeState);
        syncGameHUD();
        startTurnTimer(turnDeadline || null);
        return;
      }
      state.pendingAuthoritativeState = authoritativeState;
      state.pendingTurnDeadline = turnDeadline || null;
      state.game.placeStrikerSafely(shot.strikerX);
      state.game.shoot(shot.strikerX, shot.angle, shot.power);
    },
    turn_timeout({ timedOutSide, authoritativeState, turnDeadline }) {
      if (!state.game) return;
      state.pendingAuthoritativeState = null;
      state.pendingTurnDeadline = null;
      state.game.loadState(authoritativeState);
      renderer.setInteractive(false);
      AudioFX.playFoul();
      toast(timedOutSide === state.yourSide ? "Time's up!" : "Opponent time's up!");
      syncGameHUD();
      startTurnTimer(turnDeadline);
    },
    opponent_disconnected({ graceMs }) {
      $('reconnect-title').textContent = `${Math.round(graceMs / 1000)}s`;
      $('reconnect-msg').textContent = '';
      $('reconnect-overlay').hidden = false;
    },
    opponent_reconnected() {
      $('reconnect-overlay').hidden = true;
    },
    match_over(payload) {
      $('reconnect-overlay').hidden = true;
      state.inOnlineMatch = false;
      if (payload.profile) {
        state.user = payload.profile;
        API.setSession(API.getToken(), state.user);
        syncMenuProfile();
      }
      if (state.game && state.game.status === 'SIMULATING') {
        state.pendingOnlineMatchOver = payload;
      } else {
        presentMatchResult(payload);
      }
    },
    match_error({ message }) {
      hideModal('modal-waiting');
      toast(message || 'Error');
    }
  });

  function syncMenuProfile() {
    if (!state.user) return;
    $('menu-username').textContent = state.user.username;
    $('menu-coins').textContent = state.user.coins;
    $('menu-level').textContent = state.user.level;

    const isGuest = state.user.userType === 'GUEST';
    const badge = $('menu-badge');
    badge.textContent = isGuest ? 'GUEST' : 'PRO';
    badge.className = `badge ${isGuest ? 'badge-guest' : 'badge-pro'}`;
    $('guest-upgrade-banner').hidden = !isGuest || Boolean(state.user.offline);

    refreshRewardsBadge();
  }

  async function refreshRewardsBadge() {
    if (!API.getToken()) return;
    try {
      const rewards = await API.getRewards();
      const avail = rewards.filter((r) => r.state === 'AVAILABLE').length;
      const dot = $('rewards-badge');
      dot.textContent = String(avail);
      dot.hidden = avail === 0;
    } catch {}
  }

  function startAIMatch() {
    clearTimeout(state.aiTimeoutId);
    state.mode = 'AI';
    state.inOnlineMatch = false;
    state.yourSide = 0;
    state.ai = new AIOpponent(state.aiDifficulty);
    state.game = new CarromGame({ mode: 'AI' });
    state.pendingAuthoritativeState = null;
    state.pendingOnlineMatchOver = null;

    state.players = [
      { side: 0, username: state.user ? state.user.username : 'You', color: 'white' },
      { side: 1, username: `AI`, color: 'black' }
    ];

    renderer.setFlipped(false);
    $('reconnect-overlay').hidden = true;
    showScreen('screen-game');
    syncGameHUD();
    startGameLoop();
    startPingMonitor();
    startTurnTimer();
  }

  function startOnlineMatch({ yourSide, players, state: snapshot, turnDeadline }) {
    clearTimeout(state.aiTimeoutId);
    state.mode = 'ONLINE';
    state.inOnlineMatch = true;
    state.yourSide = yourSide;
    state.players = players;
    state.game = new CarromGame({ mode: 'ONLINE' });
    state.game.loadState(snapshot);
    state.pendingAuthoritativeState = null;
    state.pendingOnlineMatchOver = null;

    renderer.setFlipped(yourSide === 1);
    showScreen('screen-game');
    syncGameHUD();
    startGameLoop();
    startPingMonitor();
    startTurnTimer(turnDeadline);
  }

  function startGameLoop() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    let lastFrameAt = performance.now();
    let physicsAccumulatorMs = 0;
    const PHYSICS_STEP_MS = 1000 / 60;

    const tick = () => {
      if (!state.game) return;
      const now = performance.now();
      physicsAccumulatorMs = Math.min(physicsAccumulatorMs + (now - lastFrameAt), PHYSICS_STEP_MS * 4);
      lastFrameAt = now;

      while (state.game.status === 'SIMULATING' && physicsAccumulatorMs >= PHYSICS_STEP_MS) {
        physicsAccumulatorMs -= PHYSICS_STEP_MS;
        const step = state.game.stepFrame();
        handlePhysicsFX(step.events);

        if (step.turnResolved) {
          if (state.mode === 'ONLINE' && state.pendingAuthoritativeState) {
            state.game.loadState(state.pendingAuthoritativeState);
            state.pendingAuthoritativeState = null;
          }
          syncGameHUD();

          if (state.game.status === 'FINISHED') {
            stopTurnTimer();
            if (state.mode === 'AI') {
              handleAIMatchFinished();
            } else if (state.pendingOnlineMatchOver) {
              const p = state.pendingOnlineMatchOver;
              state.pendingOnlineMatchOver = null;
              presentMatchResult(p);
            }
          } else if (state.game.status === 'AIMING') {
            const nextDeadline = state.mode === 'ONLINE' ? state.pendingTurnDeadline : null;
            state.pendingTurnDeadline = null;
            startTurnTimer(nextDeadline);
            if (state.mode === 'AI' && state.game.turn === 1) {
              scheduleAITurn();
            }
          }
        }
      }

      renderer.render(state.game);
      state.rafId = requestAnimationFrame(tick);
    };

    state.rafId = requestAnimationFrame(tick);
  }

  

  // Shift+H: Toggle 100% Deterministic Trajectory Predictor & bottom-left green light
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && e.key && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      state.predictorEnabled = !state.predictorEnabled;
      renderer.setPredictorEnabled(state.predictorEnabled);
      const light = $('predictor-light');
      if (light) light.hidden = !state.predictorEnabled;
    }
  });


  // ---------------- 15s TURN TIMER (BOTH PLAYERS) ----------------
  function stopTurnTimer() {
    if (state.turnTimerInterval) {
      clearInterval(state.turnTimerInterval);
      state.turnTimerInterval = null;
    }
    state.turnDeadlineMs = null;
    const topEl = $('top-turn-timer');
    const botEl = $('bottom-turn-timer');
    if (topEl) { topEl.hidden = true; topEl.classList.remove('timer-urgent'); }
    if (botEl) { botEl.hidden = true; botEl.classList.remove('timer-urgent'); }
  }

  function updateTurnTimerDisplay() {
    if (!state.game || state.game.status !== 'AIMING' || !state.turnDeadlineMs) {
      stopTurnTimer();
      return;
    }
    const remainingMs = state.turnDeadlineMs - Date.now();
    const secs = Math.max(0, Math.ceil(remainingMs / 1000));
    const isMyTurn = state.game.turn === state.yourSide;

    const topEl = $('top-turn-timer');
    const botEl = $('bottom-turn-timer');
    if (topEl && botEl) {
      const activeEl = isMyTurn ? botEl : topEl;
      const idleEl = isMyTurn ? topEl : botEl;
      idleEl.hidden = true;
      idleEl.classList.remove('timer-urgent');

      activeEl.hidden = false;
      activeEl.textContent = `${secs}s`;
      activeEl.classList.toggle('timer-urgent', secs <= 5);
    }

    if (remainingMs <= 0) {
      if (state.mode === 'AI') {
        clearTimeout(state.aiTimeoutId);
        const res = state.game.handleTurnTimeout();
        if (res.ok) {
          renderer.setInteractive(false);
          AudioFX.playFoul();
          toast(res.timedOutSide === state.yourSide ? "Time's up!" : "AI time's up!");
          syncGameHUD();
          startTurnTimer();
          if (state.game.turn === 1) {
            scheduleAITurn();
          }
        }
      } else {
        if (isMyTurn) renderer.setInteractive(false);
      }
    }
  }

  function startTurnTimer(serverDeadlineMs = null) {
    stopTurnTimer();
    if (!state.game || state.game.status !== 'AIMING') return;
    const limitMs = (C && C.TURN_TIME_LIMIT_MS) || 15000;
    if (serverDeadlineMs && Number.isFinite(serverDeadlineMs)) {
      const delta = Math.max(1000, Math.min(limitMs, serverDeadlineMs - Date.now()));
      state.turnDeadlineMs = Date.now() + delta;
    } else {
      state.turnDeadlineMs = Date.now() + limitMs;
    }
    updateTurnTimerDisplay();
    state.turnTimerInterval = setInterval(updateTurnTimerDisplay, 200);
  }

  // ---------------- LIVE PING MONITOR ----------------
  let pingTimerId = null;

  function renderPingUI(ms, modeLabel) {
    const dot = $('ping-dot');
    const val = $('ping-value');
    if (!dot || !val) return;
    dot.classList.remove('ping-mid', 'ping-bad');

    if (modeLabel === 'LOCAL') {
      val.textContent = 'LOCAL';
      return;
    }
    if (ms === null || !Number.isFinite(ms)) {
      dot.classList.add('ping-bad');
      val.textContent = 'OFFLINE';
      return;
    }
    val.textContent = `${ms} ms`;
    if (ms > 160) dot.classList.add('ping-bad');
    else if (ms > 80) dot.classList.add('ping-mid');
  }

  async function samplePingOnce() {
    if (window.location.protocol === 'file:') {
      renderPingUI(0, 'LOCAL');
      return;
    }
    // Prefer live WebSocket RTT when connected via Socket.IO
    if (online && online.isConnected()) {
      const wsMs = await online.measurePing();
      if (wsMs !== null) {
        renderPingUI(wsMs);
        return;
      }
    }
    // Fallback to fast HTTP /health RTT measurement
    try {
      const t0 = performance.now();
      const res = await fetch('/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('bad status');
      const ms = Math.max(1, Math.round(performance.now() - t0));
      renderPingUI(ms);
    } catch {
      renderPingUI(null);
    }
  }

  function startPingMonitor() {
    stopPingMonitor();
    samplePingOnce();
    pingTimerId = setInterval(samplePingOnce, 2500);
  }

  function stopPingMonitor() {
    if (pingTimerId) {
      clearInterval(pingTimerId);
      pingTimerId = null;
    }
  }

  function stopGameLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    clearTimeout(state.aiTimeoutId);
    stopPingMonitor();
    stopTurnTimer();
  }

  function handlePhysicsFX(events = []) {
    if (!events.length) return;
    renderer.triggerEvents(events);
    for (const ev of events) {
      if (ev.type === 'piece_hit') AudioFX.playPieceHit(ev.intensity, ev.involvesStriker);
      else if (ev.type === 'wall_hit') AudioFX.playWallHit(ev.intensity);
      else if (ev.type === 'coin_pocketed') AudioFX.playPocket(ev.coinType === 'queen');
      else if (ev.type === 'striker_foul') AudioFX.playFoul();
    }
  }

  function handleLocalShoot({ strikerX, angle, power }) {
    if (!state.game || state.game.status !== 'AIMING') return;
    if (state.game.turn !== state.yourSide) return;

    if (state.mode === 'ONLINE') {
      renderer.setInteractive(false);
      online.emit('shoot', { strikerX, angle, power });
      // Client-side prediction: animate instantly with the same deterministic
      // physics instead of waiting a full network round-trip to the server.
      // The server snapshot still reconciles the final state.
      const predicted = state.game.shoot(strikerX, angle, power);
      state.predictedOwnShot = Boolean(predicted && predicted.ok);
      if (state.predictedOwnShot) {
        stopTurnTimer();
        syncGameHUD();
      }
      return;
    }

    const res = state.game.shoot(strikerX, angle, power);
    if (res.ok) {
      stopTurnTimer();
      renderer.setInteractive(false);
      syncGameHUD();
    }
  }

  function scheduleAITurn() {
    clearTimeout(state.aiTimeoutId);
    state.aiTimeoutId = setTimeout(() => {
      if (!state.game || state.mode !== 'AI' || state.game.status !== 'AIMING' || state.game.turn !== 1) return;
      const move = state.ai.calculateMove(state.game, 1);
      state.game.placeStrikerSafely(move.strikerX);
      state.aiTimeoutId = setTimeout(() => {
        if (!state.game || state.game.status !== 'AIMING') return;
        stopTurnTimer();
        state.game.shoot(move.strikerX, move.angle, move.power);
        syncGameHUD();
      }, 360);
    }, 560);
  }

  async function handleAIMatchFinished() {
    const winnerSide = state.game.winner;
    const didWin = winnerSide === 0;
    const coinsEarned = didWin ? C.SCORING.WIN_COINS_BONUS : C.SCORING.LOSS_COINS_BONUS;
    let newlyUnlockedRewards = [];

    if (API.getToken()) {
      try {
        const res = await API.recordAIMatch({
          playerScore: state.game.scores[0],
          aiScore: state.game.scores[1],
          winnerSide
        });
        if (res.user) {
          state.user = res.user;
          syncMenuProfile();
        }
        newlyUnlockedRewards = res.newlyUnlockedRewards || [];
      } catch {
        if (state.user) {
          state.user.coins = (state.user.coins || 100) + coinsEarned;
          state.user.level = Math.max(state.user.level || 1, 1 + Math.floor(state.user.coins / C.SCORING.COINS_PER_LEVEL));
          API.setSession(API.getToken(), state.user);
          syncMenuProfile();
        }
      }
    } else if (state.user) {
      state.user.coins = (state.user.coins || 100) + coinsEarned;
      state.user.level = Math.max(state.user.level || 1, 1 + Math.floor(state.user.coins / C.SCORING.COINS_PER_LEVEL));
      API.setSession(null, state.user);
      syncMenuProfile();
    }

    presentMatchResult({
      winnerSide,
      winnerName: state.players[winnerSide].username,
      scores: state.game.scores,
      coinsEarned,
      newlyUnlockedRewards
    });
  }

  function presentMatchResult({ winnerSide, winnerName, scores, coinsEarned, newlyUnlockedRewards = [] }) {
    const didWin = winnerSide === state.yourSide;
    if (didWin) AudioFX.playVictory();

    $('result-crown').textContent = didWin ? '🏆' : '🎯';
    $('result-title').textContent = didWin ? 'Victory!' : 'Game Over';
    $('result-subtitle').textContent = '';

    $('res-p0-name').textContent = state.players[0].username;
    $('res-p0-score').textContent = scores[0];
    $('res-p1-name').textContent = state.players[1].username;
    $('res-p1-score').textContent = scores[1];

    const bonus = coinsEarned !== undefined ? coinsEarned : didWin ? C.SCORING.WIN_COINS_BONUS : C.SCORING.LOSS_COINS_BONUS;
    $('result-bonus').textContent = `🪙 +${bonus}`;

    const rwBox = $('result-rewards');
    if (newlyUnlockedRewards.length > 0) {
      rwBox.hidden = false;
      rwBox.textContent = `🎉 ${newlyUnlockedRewards.map((r) => r.title).join(', ')}`;
    } else {
      rwBox.hidden = true;
    }

    showModal('modal-result');
  }

  function syncGameHUD() {
    if (!state.game) return;
    const mySide = state.yourSide;
    const oppSide = 1 - mySide;
    const counts = state.game.getRemainingCounts();

    $('bottom-player-score').textContent = state.game.scores[mySide];
    $('bottom-coins-left').textContent = `${mySide === 0 ? counts.white : counts.black}`;

    $('top-player-score').textContent = state.game.scores[oppSide];
    $('top-coins-left').textContent = `${oppSide === 0 ? counts.white : counts.black}`;

    $('bottom-avatar').className = `coin-avatar ${mySide === 0 ? 'coin-white' : 'coin-black'}`;
    $('top-avatar').className = `coin-avatar ${oppSide === 0 ? 'coin-white' : 'coin-black'}`;

    const isMyTurn = state.game.turn === mySide && state.game.status === 'AIMING';
    $('hud-bottom').classList.toggle('active-turn', state.game.turn === mySide);
    $('hud-top').classList.toggle('active-turn', state.game.turn === oppSide);

    const qPill = $('queen-pill');
    qPill.hidden = state.game.queenState === 'ON_BOARD';

    renderer.isValidPlacement = state.game.isStrikerPositionValid(state.game.striker.x, state.game.turn);
    renderer.setInteractive(isMyTurn);


  }

  // Auth tabs
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.authTab;
      $('form-login').classList.toggle('active', target === 'login');
      $('form-register').classList.toggle('active', target === 'register');
    });
  });

  // Guest play
  $('btn-guest-play').addEventListener('click', async () => {
    const res = await API.startGuest();
    state.user = res.user;
    syncMenuProfile();
    showScreen('screen-menu');
  });

  $('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('login-error');
    errEl.hidden = true;
    try {
      const res = await API.login({ username: $('login-username').value, password: $('login-password').value });
      state.user = res.user;
      syncMenuProfile();
      showScreen('screen-menu');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  $('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('reg-error');
    errEl.hidden = true;
    try {
      const res = await API.register({
        username: $('reg-username').value,
        email: $('reg-email').value,
        password: $('reg-password').value
      });
      state.user = res.user;
      syncMenuProfile();
      showScreen('screen-menu');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  $('btn-open-upgrade').addEventListener('click', () => {
    $('upg-error').hidden = true;
    showModal('modal-upgrade');
  });

  $('form-upgrade').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('upg-error');
    errEl.hidden = true;
    try {
      const res = await API.upgradeGuest({
        username: $('upg-username').value,
        email: $('upg-email').value,
        password: $('upg-password').value
      });
      state.user = res.user;
      syncMenuProfile();
      hideModal('modal-upgrade');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  $('btn-logout').addEventListener('click', () => {
    online.disconnect();
    API.clearSession();
    state.user = null;
    showScreen('screen-entry');
  });

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.aiDifficulty = btn.dataset.diff;
    });
  });

  $('btn-start-ai').addEventListener('click', startAIMatch);

  function ensureOnlineSocket() {
    const token = API.getToken();
    if (!token) {
      toast('Online server unavailable');
      return false;
    }
    try {
      online.connect(token);
      return true;
    } catch (err) {
      toast(err.message);
      return false;
    }
  }

  $('btn-quick-online').addEventListener('click', () => {
    if (!ensureOnlineSocket()) return;
    if (online.socket.connected) online.emit('join_queue');
    else online.socket.once('connect', () => online.emit('join_queue'));
  });

  $('btn-create-room').addEventListener('click', () => {
    if (!ensureOnlineSocket()) return;
    if (online.socket.connected) online.emit('create_room');
    else online.socket.once('connect', () => online.emit('create_room'));
  });

  $('btn-join-room').addEventListener('click', () => {
    const code = $('input-room-code').value.trim().toUpperCase();
    if (code.length < 4) return;
    if (!ensureOnlineSocket()) return;
    if (online.socket.connected) online.emit('join_room', { roomCode: code });
    else online.socket.once('connect', () => online.emit('join_room', { roomCode: code }));
  });

  $('btn-cancel-wait').addEventListener('click', () => {
    online.emit('leave_queue');
    hideModal('modal-waiting');
  });



  // Fullscreen toggle
  $('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen && document.exitFullscreen().catch(() => {});
    }
  });

  function toggleAudio() {
    const muted = AudioFX.toggleMute();
    const icon = muted ? '🔇' : '🔊';
    $('btn-sound-menu').textContent = icon;
    $('btn-sound-game').textContent = icon;
  }
  $('btn-sound-menu').addEventListener('click', toggleAudio);
  $('btn-sound-game').addEventListener('click', toggleAudio);

  $('btn-leave-match').addEventListener('click', () => {
    if (state.mode === 'ONLINE' && state.inOnlineMatch) {
      online.emit('forfeit_match');
      state.inOnlineMatch = false;
    }
    stopGameLoop();
    showScreen('screen-menu');
  });

  $('btn-play-again').addEventListener('click', () => {
    hideModal('modal-result');
    if (state.mode === 'AI') startAIMatch();
    else {
      showScreen('screen-menu');
      if (ensureOnlineSocket()) online.emit('join_queue');
    }
  });

  $('btn-result-menu').addEventListener('click', () => {
    hideModal('modal-result');
    stopGameLoop();
    showScreen('screen-menu');
  });

  $('btn-open-trailer').addEventListener('click', () => {
    showModal('modal-trailer');
    const video = $('trailer-video');
    if (video) {
      video.muted = false;
      video.volume = 1;
      video.currentTime = 0;
      video.play().catch(() => {});
    }
  });

  $('btn-close-trailer').addEventListener('click', () => {
    const video = $('trailer-video');
    if (video) video.pause();
    hideModal('modal-trailer');
  });

  $('btn-open-leaderboard').addEventListener('click', async () => {
    const list = $('leaderboard-list');
    list.innerHTML = '';
    showModal('modal-leaderboard');
    try {
      const rows = await API.getLeaderboard();
      list.innerHTML = rows.length
        ? rows.map((r) => `
          <div class="lb-row">
            <div class="lb-rank">#${r.rank}</div>
            <div class="lb-info"><strong>${escapeHTML(r.username)}</strong><small>Lvl ${r.level} • ${r.wins}W</small></div>
            <div class="lb-score">${r.accumulatedScore}</div>
          </div>`).join('')
        : '<p style="color:var(--text-muted);text-align:center;">No entries yet</p>';
    } catch (err) {
      list.innerHTML = `<p class="form-error">${escapeHTML(err.message)}</p>`;
    }
  });

  async function loadRewardsModal() {
    const list = $('rewards-list');
    list.innerHTML = '';
    showModal('modal-rewards');
    try {
      const rewards = await API.getRewards();
      list.innerHTML = rewards.map((r) => {
        let actionHtml = `<span class="state-pill state-locked">LOCKED</span>`;
        if (r.state === 'AVAILABLE') actionHtml = `<button class="btn btn-gold btn-sm" data-claim="${r.milestoneType}">Claim</button>`;
        else if (r.state === 'CLAIMED') actionHtml = `<span class="state-pill state-claimed">✓</span>`;
        return `
          <div class="reward-row">
            <div class="reward-info">
              <h4>${escapeHTML(r.title)}</h4>
              <p>${escapeHTML(r.description)}</p>
              <div class="reward-coins">🪙 +${r.rewardCoins}</div>
            </div>
            <div>${actionHtml}</div>
          </div>`;
      }).join('');

      list.querySelectorAll('[data-claim]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            const res = await API.claimReward(btn.dataset.claim);
            if (res.user) { state.user = res.user; syncMenuProfile(); }
            AudioFX.playVictory();
            loadRewardsModal();
          } catch (err) {
            toast(err.message);
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      list.innerHTML = `<p class="form-error">${escapeHTML(err.message)}</p>`;
    }
  }
  $('btn-open-rewards').addEventListener('click', loadRewardsModal);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => hideModal(btn.dataset.closeModal));
  });

  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  (async function init() {
    const token = API.getToken();
    if (token) {
      try {
        state.user = await API.getMe();
        syncMenuProfile();
        showScreen('screen-menu');
        return;
      } catch {
        API.clearSession();
      }
    }
    showScreen('screen-entry');
  })();
})();
