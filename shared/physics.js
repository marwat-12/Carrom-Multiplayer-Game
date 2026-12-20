/**
 * Shared Deterministic 2D Carrom Physics & Rules Engine (Dual Node.js + Browser UMD)
 * Implements SRS Class Diagram domain concepts:
 *   Game, Board, Striker, Coin, Queen, Pocket, Score
 * Runs identically on Node.js (server-authoritative Online mode) and Browser (AI mode & smooth replay).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./constants'));
  } else {
    root.CarromEngine = factory(root.CarromConstants);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  /**
   * Standard 19-coin hexagonal Carrom rack (9 white, 9 black, 1 red Queen at center)
   */
  function createInitialCoins() {
    const coins = [];
    const r = C.COIN_RADIUS;
    const spacing = r * 2.04;

    // Center: Queen
    coins.push({
      id: 'queen',
      type: 'queen',
      x: C.CENTER,
      y: C.CENTER,
      vx: 0,
      vy: 0,
      radius: r,
      mass: C.COIN_MASS,
      pocketed: false,
      pocketId: null
    });

    // Inner ring: 6 alternating coins (W, B, W, B, W, B)
    let wCount = 0;
    let bCount = 0;
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 - Math.PI / 2;
      const type = i % 2 === 0 ? 'white' : 'black';
      const id = type === 'white' ? `w${++wCount}` : `b${++bCount}`;
      coins.push({
        id,
        type,
        x: C.CENTER + Math.cos(angle) * spacing,
        y: C.CENTER + Math.sin(angle) * spacing,
        vx: 0,
        vy: 0,
        radius: r,
        mass: C.COIN_MASS,
        pocketed: false,
        pocketId: null
      });
    }

    // Outer ring: 12 coins forming the classic Y-shape white arrangement
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6 - Math.PI / 2;
      const isCorner = i % 2 === 0;
      const dist = isCorner ? spacing * 2 : spacing * Math.sqrt(3);
      // Corner indices 0, 4, 8 are white (forming the classic Y); others alternate cleanly
      const type = (i % 4 === 0 || i === 2 || i === 6 || i === 10) ? 'white' : 'black';
      const finalType =
        type === 'white' && wCount < 9
          ? 'white'
          : bCount < 9
            ? 'black'
            : 'white';
      const id = finalType === 'white' ? `w${++wCount}` : `b${++bCount}`;
      coins.push({
        id,
        type: finalType,
        x: C.CENTER + Math.cos(angle) * dist,
        y: C.CENTER + Math.sin(angle) * dist,
        vx: 0,
        vy: 0,
        radius: r,
        mass: C.COIN_MASS,
        pocketed: false,
        pocketId: null
      });
    }

    return coins;
  }

  function createStriker(side) {
    const baseline = C.BASELINES[side] || C.BASELINES[0];
    return {
      id: 'striker',
      type: 'striker',
      x: C.CENTER,
      y: baseline.y,
      vx: 0,
      vy: 0,
      radius: C.STRIKER_RADIUS,
      mass: C.STRIKER_MASS,
      pocketed: false
    };
  }

  /**
   * Game class encapsulating complete Carrom match state & authoritative rules
   */
  class CarromGame {
    constructor(options = {}) {
      this.mode = options.mode || 'AI'; // 'AI' | 'ONLINE'
      this.reset();
    }

    reset() {
      this.coins = createInitialCoins();
      this.turn = 0; // 0 = Player 1 (White, bottom), 1 = Player 2 / AI (Black, top)
      this.striker = createStriker(this.turn);
      this.scores = [0, 0];
      this.queenState = 'ON_BOARD'; // 'ON_BOARD' | 'PENDING_COVER' | 'COVERED'
      this.queenHolder = null;      // 0 or 1 when PENDING_COVER or COVERED
      this.status = 'AIMING';       // 'AIMING' | 'SIMULATING' | 'FINISHED'
      this.winner = null;           // 0 | 1 | null
      this.turnCount = 0;
      this.lastTurnEvents = [];
      this.shotPocketed = [];       // Coins pocketed during current shot
      this.strikerFouled = false;
      this.placeStrikerSafely(C.CENTER);
    }

    getSideColor(side) {
      return side === 0 ? 'white' : 'black';
    }

    /**
     * Finds a valid non-overlapping striker X position on the active player's baseline
     */
    isStrikerPositionValid(x, side = this.turn) {
      const bl = C.BASELINES[side];
      if (x < bl.minX || x > bl.maxX) return false;
      for (const c of this.coins) {
        if (c.pocketed) continue;
        const dx = c.x - x;
        const dy = c.y - bl.y;
        const minDist = c.radius + C.STRIKER_RADIUS + 1.5;
        if (dx * dx + dy * dy < minDist * minDist) return false;
      }
      return true;
    }

    placeStrikerSafely(preferredX) {
      const bl = C.BASELINES[this.turn];
      const clamped = Math.max(bl.minX, Math.min(bl.maxX, preferredX));
      this.striker.y = bl.y;
      this.striker.vx = 0;
      this.striker.vy = 0;
      this.striker.pocketed = false;

      if (this.isStrikerPositionValid(clamped)) {
        this.striker.x = clamped;
        return clamped;
      }
      // Search outward from preferredX
      for (let offset = 6; offset <= bl.maxX - bl.minX; offset += 6) {
        if (clamped + offset <= bl.maxX && this.isStrikerPositionValid(clamped + offset)) {
          this.striker.x = clamped + offset;
          return this.striker.x;
        }
        if (clamped - offset >= bl.minX && this.isStrikerPositionValid(clamped - offset)) {
          this.striker.x = clamped - offset;
          return this.striker.x;
        }
      }
      this.striker.x = clamped;
      return clamped;
    }

    setStrikerX(x) {
      if (this.status !== 'AIMING') return false;
      const bl = C.BASELINES[this.turn];
      const clamped = Math.max(bl.minX, Math.min(bl.maxX, Number(x)));
      if (!Number.isFinite(clamped)) return false;
      if (!this.isStrikerPositionValid(clamped)) return false;
      this.striker.x = clamped;
      this.striker.y = bl.y;
      return true;
    }

    /**
     * Initiate a shot with angle (radians) and normalized power (0..1)
     */
    shoot(strikerX, angle, powerNormalized) {
      if (this.status !== 'AIMING') {
        return { ok: false, error: 'Not in aiming state' };
      }
      if (!Number.isFinite(angle) || !Number.isFinite(powerNormalized)) {
        return { ok: false, error: 'Invalid shot parameters' };
      }

      if (strikerX !== undefined && strikerX !== null) {
        this.placeStrikerSafely(Number(strikerX));
      }

      const clampedPower = Math.max(0.08, Math.min(1.0, powerNormalized));
      const speed =
        C.PHYSICS.MIN_SHOT_POWER +
        clampedPower * (C.PHYSICS.MAX_SHOT_POWER - C.PHYSICS.MIN_SHOT_POWER);

      this.striker.vx = Math.cos(angle) * speed;
      this.striker.vy = Math.sin(angle) * speed;
      this.striker.pocketed = false;
      this.shotPocketed = [];
      this.strikerFouled = false;
      this.lastTurnEvents = [];
      this.status = 'SIMULATING';
      this.turnCount++;

      return {
        ok: true,
        shot: {
          side: this.turn,
          strikerX: this.striker.x,
          angle,
          power: clampedPower
        }
      };
    }

    /**
     * Advances physics by one 60Hz frame (with substeps for tunnel-free collisions).
     * Returns collision/pocket events emitted during this frame for audio & particles.
     */
    stepFrame() {
      if (this.status !== 'SIMULATING') {
        return { moving: false, events: [] };
      }

      const frameEvents = [];
      const substeps = C.PHYSICS.SUBSTEPS;
      const invSub = 1 / substeps;

      const activePieces = this.coins.filter((c) => !c.pocketed);
      if (!this.striker.pocketed) {
        activePieces.push(this.striker);
      }

      for (let s = 0; s < substeps; s++) {
        // Integrate positions
        for (const p of activePieces) {
          if (p.pocketed) continue;
          p.x += p.vx * invSub;
          p.y += p.vy * invSub;

          // Check pockets BEFORE rail bounce so corner shots drop cleanly
          for (const pocket of C.POCKETS) {
            const dx = p.x - pocket.x;
            const dy = p.y - pocket.y;
            const captureDist = C.POCKET_RADIUS - p.radius * 0.22;
            if (dx * dx + dy * dy <= captureDist * captureDist) {
              p.pocketed = true;
              p.vx = 0;
              p.vy = 0;
              if (p.type === 'striker') {
                this.strikerFouled = true;
                frameEvents.push({ type: 'striker_foul', x: pocket.x, y: pocket.y, pocketId: pocket.id });
              } else {
                p.pocketId = pocket.id;
                this.shotPocketed.push(p);
                frameEvents.push({
                  type: 'coin_pocketed',
                  coinId: p.id,
                  coinType: p.type,
                  x: pocket.x,
                  y: pocket.y,
                  pocketId: pocket.id
                });
              }
              break;
            }
          }
          if (p.pocketed) continue;

          // Rail bounces
          const minBound = C.PLAY_MIN + p.radius;
          const maxBound = C.PLAY_MAX - p.radius;
          let hitWall = false;
          let impactSpeed = 0;

          if (p.x < minBound) {
            p.x = minBound;
            impactSpeed = Math.abs(p.vx);
            p.vx = Math.abs(p.vx) * C.PHYSICS.WALL_RESTITUTION;
            hitWall = true;
          } else if (p.x > maxBound) {
            p.x = maxBound;
            impactSpeed = Math.abs(p.vx);
            p.vx = -Math.abs(p.vx) * C.PHYSICS.WALL_RESTITUTION;
            hitWall = true;
          }

          if (p.y < minBound) {
            p.y = minBound;
            impactSpeed = Math.max(impactSpeed, Math.abs(p.vy));
            p.vy = Math.abs(p.vy) * C.PHYSICS.WALL_RESTITUTION;
            hitWall = true;
          } else if (p.y > maxBound) {
            p.y = maxBound;
            impactSpeed = Math.max(impactSpeed, Math.abs(p.vy));
            p.vy = -Math.abs(p.vy) * C.PHYSICS.WALL_RESTITUTION;
            hitWall = true;
          }

          if (hitWall && impactSpeed > 1.2) {
            frameEvents.push({ type: 'wall_hit', x: p.x, y: p.y, intensity: Math.min(1, impactSpeed / 22) });
          }
        }

        // Elastic circle-circle collisions
        for (let i = 0; i < activePieces.length; i++) {
          const a = activePieces[i];
          if (a.pocketed) continue;
          for (let j = i + 1; j < activePieces.length; j++) {
            const b = activePieces[j];
            if (b.pocketed) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.radius + b.radius;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist && distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;

              // Positional correction (separate overlap)
              const overlap = minDist - dist;
              const invMassA = 1 / a.mass;
              const invMassB = 1 / b.mass;
              const invMassSum = invMassA + invMassB;

              a.x -= nx * overlap * (invMassA / invMassSum);
              a.y -= ny * overlap * (invMassA / invMassSum);
              b.x += nx * overlap * (invMassB / invMassSum);
              b.y += ny * overlap * (invMassB / invMassSum);

              // Relative velocity along normal
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;

              if (velAlongNormal < 0) {
                const e = C.PHYSICS.PIECE_RESTITUTION;
                const impulse = (-(1 + e) * velAlongNormal) / invMassSum;

                a.vx -= impulse * invMassA * nx;
                a.vy -= impulse * invMassA * ny;
                b.vx += impulse * invMassB * nx;
                b.vy += impulse * invMassB * ny;

                const impact = Math.abs(velAlongNormal);
                if (impact > 0.8) {
                  frameEvents.push({
                    type: 'piece_hit',
                    x: (a.x + b.x) * 0.5,
                    y: (a.y + b.y) * 0.5,
                    intensity: Math.min(1, impact / 20),
                    involvesStriker: a.type === 'striker' || b.type === 'striker'
                  });
                }
              }
            }
          }
        }
      }

      // Apply surface friction & check if any piece is still moving
      let anyMoving = false;
      for (const p of activePieces) {
        if (p.pocketed) continue;
        p.vx *= C.PHYSICS.FRICTION_DECAY;
        p.vy *= C.PHYSICS.FRICTION_DECAY;

        const speed = Math.hypot(p.vx, p.vy);
        if (speed <= C.PHYSICS.STOP_THRESHOLD) {
          p.vx = 0;
          p.vy = 0;
        } else {
          const reduced = Math.max(0, speed - C.PHYSICS.LINEAR_DRAG);
          const scale = reduced / speed;
          p.vx *= scale;
          p.vy *= scale;
          if (reduced > C.PHYSICS.STOP_THRESHOLD) {
            anyMoving = true;
          } else {
            p.vx = 0;
            p.vy = 0;
          }
        }
      }

      if (!anyMoving) {
        const resolution = this.resolveTurn();
        frameEvents.push(...resolution.events);
        return { moving: false, turnResolved: true, resolution, events: frameEvents };
      }

      return { moving: true, turnResolved: false, events: frameEvents };
    }

    /**
     * Runs full simulation synchronously (used by server-authoritative validation)
     */
    simulateShotToCompletion() {
      let frames = 0;
      let lastRes = null;
      while (this.status === 'SIMULATING' && frames < C.PHYSICS.MAX_SIM_FRAMES) {
        const step = this.stepFrame();
        frames++;
        if (step.turnResolved) {
          lastRes = step.resolution;
          break;
        }
      }
      if (this.status === 'SIMULATING') {
        // Force halt if exceeded safety cap
        for (const c of this.coins) { c.vx = 0; c.vy = 0; }
        this.striker.vx = 0;
        this.striker.vy = 0;
        lastRes = this.resolveTurn();
      }
      return { frames, resolution: lastRes };
    }

    /**
     * Return a coin (Queen or penalty coin) safely near the center of the board
     */
    returnCoinToCenter(coin) {
      coin.pocketed = false;
      coin.pocketId = null;
      coin.vx = 0;
      coin.vy = 0;

      // Spiral outward from center until non-overlapping
      const stepR = 4;
      for (let dist = 0; dist < 180; dist += stepR) {
        const samples = dist === 0 ? 1 : 12;
        for (let k = 0; k < samples; k++) {
          const a = (k / samples) * Math.PI * 2;
          const cx = C.CENTER + Math.cos(a) * dist;
          const cy = C.CENTER + Math.sin(a) * dist;
          let overlaps = false;
          for (const other of this.coins) {
            if (other === coin || other.pocketed) continue;
            const d = Math.hypot(other.x - cx, other.y - cy);
            if (d < coin.radius + other.radius + 1.5) {
              overlaps = true;
              break;
            }
          }
          if (!overlaps) {
            coin.x = cx;
            coin.y = cy;
            return;
          }
        }
      }
      coin.x = C.CENTER;
      coin.y = C.CENTER;
    }

    /**
     * Applies official Carrom rules after all pieces settle:
     * - Own & opponent coin scoring (FR-16)
     * - Queen + immediate cover rule (FR-13)
     * - Foul penalty (striker pocketed)
     * - Turn alternation / extra turn on valid pocket (FR-14)
     * - Winner detection (FR-15)
     */
    resolveTurn() {
      const currentSide = this.turn;
      const oppSide = 1 - currentSide;
      const ownColor = this.getSideColor(currentSide);
      const oppColor = this.getSideColor(oppSide);
      const events = [];

      const ownPocketed = this.shotPocketed.filter((c) => c.type === ownColor);
      const oppPocketed = this.shotPocketed.filter((c) => c.type === oppColor);
      const queenPocketedThisShot = this.shotPocketed.find((c) => c.type === 'queen');

      let keepTurn = false;

      // 1. Score pocketed coins
      if (ownPocketed.length > 0) {
        const pts = ownPocketed.length * C.SCORING.OWN_COIN_POINTS;
        this.scores[currentSide] += pts;
        events.push({ type: 'callout', text: `+${pts}`, tone: 'good' });
      }
      if (oppPocketed.length > 0) {
        const pts = oppPocketed.length * C.SCORING.OPPONENT_COIN_POINTS;
        this.scores[oppSide] += pts;
      }

      // 2. Handle Foul (Striker pocketed)
      if (this.strikerFouled) {
        this.scores[currentSide] = Math.max(0, this.scores[currentSide] - C.SCORING.FOUL_PENALTY);
        events.push({ type: 'callout', text: `FOUL! -${C.SCORING.FOUL_PENALTY}`, tone: 'bad' });

        // Return one of current player's pocketed coins as penalty if any exist
        const penaltyCoin = this.coins.find((c) => c.type === ownColor && c.pocketed);
        if (penaltyCoin) {
          this.returnCoinToCenter(penaltyCoin);
          events.push({ type: 'coin_returned', coinId: penaltyCoin.id });
        }

        // If Queen was pending or pocketed on this foul shot, return Queen to board
        if (queenPocketedThisShot || (this.queenState === 'PENDING_COVER' && this.queenHolder === currentSide)) {
          const queen = this.coins.find((c) => c.type === 'queen');
          if (queen) {
            this.returnCoinToCenter(queen);
            this.queenState = 'ON_BOARD';
            this.queenHolder = null;
            events.push({ type: 'callout', text: 'QUEEN RETURNED', tone: 'warn' });
          }
        }
        keepTurn = false;
      } else {
        // 3. Handle Queen & Cover Rule (FR-13)
        if (this.queenState === 'PENDING_COVER' && this.queenHolder === currentSide) {
          if (ownPocketed.length > 0) {
            this.queenState = 'COVERED';
            this.scores[currentSide] += C.SCORING.QUEEN_POINTS;
            events.push({ type: 'callout', text: `QUEEN COVERED! +${C.SCORING.QUEEN_POINTS}`, tone: 'gold' });
            keepTurn = true;
          } else {
            const queen = this.coins.find((c) => c.type === 'queen');
            if (queen) this.returnCoinToCenter(queen);
            this.queenState = 'ON_BOARD';
            this.queenHolder = null;
            events.push({ type: 'callout', text: 'QUEEN NOT COVERED!', tone: 'warn' });
            keepTurn = false;
          }
        } else if (queenPocketedThisShot) {
          if (ownPocketed.length > 0) {
            // Pocketed Queen and own coin in the same shot -> immediately covered!
            this.queenState = 'COVERED';
            this.queenHolder = currentSide;
            this.scores[currentSide] += C.SCORING.QUEEN_POINTS;
            events.push({ type: 'callout', text: `QUEEN COVERED! +${C.SCORING.QUEEN_POINTS}`, tone: 'gold' });
            keepTurn = true;
          } else {
            // Must cover on the very next shot
            this.queenState = 'PENDING_COVER';
            this.queenHolder = currentSide;
            events.push({ type: 'callout', text: 'QUEEN! COVER NEXT SHOT', tone: 'gold' });
            keepTurn = true;
          }
        } else if (ownPocketed.length > 0) {
          keepTurn = true;
        }
      }

      // 4. Check Winner Condition (FR-15)
      const whiteRemaining = this.coins.filter((c) => c.type === 'white' && !c.pocketed).length;
      const blackRemaining = this.coins.filter((c) => c.type === 'black' && !c.pocketed).length;

      if (whiteRemaining === 0 || blackRemaining === 0) {
        // If Queen is still ON_BOARD when a player clears all coins, return a coin or finish cleanly
        if (this.queenState === 'PENDING_COVER') {
          const queen = this.coins.find((c) => c.type === 'queen');
          if (queen) this.returnCoinToCenter(queen);
          this.queenState = 'ON_BOARD';
          this.queenHolder = null;
        }

        if (whiteRemaining === 0 && blackRemaining === 0) {
          this.winner = this.scores[0] >= this.scores[1] ? 0 : 1;
        } else if (whiteRemaining === 0) {
          this.winner = 0;
        } else {
          this.winner = 1;
        }

        this.status = 'FINISHED';
        events.push({ type: 'match_finished', winner: this.winner, scores: [...this.scores] });
      } else {
        if (!keepTurn) {
          this.turn = oppSide;
        }
        this.status = 'AIMING';
        this.placeStrikerSafely(C.CENTER);
      }

      this.lastTurnEvents = events;
      return {
        keepTurn,
        nextTurn: this.turn,
        scores: [...this.scores],
        queenState: this.queenState,
        queenHolder: this.queenHolder,
        status: this.status,
        winner: this.winner,
        events
      };
    }

    /**
     * 100% Deterministic Shot Predictor
     * Clones the live board state and runs the exact physics stepFrame() loop
     * for the given strikerX, angle, and powerNormalized, recording full trajectories
     * for the striker and every coin that moves (stopping cleanly before resolveTurn resets striker).
     */
    predictShot(strikerX, angle, powerNormalized) {
      if (this.status !== 'AIMING') return null;
      const clone = new CarromGame({ mode: this.mode });
      clone.loadState(this.serialize());
      const res = clone.shoot(strikerX, angle, powerNormalized);
      if (!res.ok) return null;

      const strikerPath = [{ x: clone.striker.x, y: clone.striker.y }];
      let lastStrikerPos = { x: clone.striker.x, y: clone.striker.y };

      const coinTracks = new Map();
      for (const c of clone.coins) {
        if (!c.pocketed) {
          coinTracks.set(c.id, {
            id: c.id,
            type: c.type,
            startX: c.x,
            startY: c.y,
            lastX: c.x,
            lastY: c.y,
            points: [{ x: c.x, y: c.y }],
            moved: false,
            pocketed: false,
            pocketPos: null,
            end: { x: c.x, y: c.y }
          });
        }
      }

      const pocketedCoins = [];
      let strikerPocketPos = null;
      const maxFrames = (C.PHYSICS && C.PHYSICS.MAX_SIM_FRAMES) || 720;

      for (let frame = 0; frame < maxFrames; frame++) {
        const step = clone.stepFrame();
        const evs = step.events || [];
        let strikerEventThisFrame = false;

        for (const ev of evs) {
          if (ev.type === 'coin_pocketed') {
            const tr = coinTracks.get(ev.coinId);
            if (tr) {
              tr.moved = true;
              tr.pocketed = true;
              tr.pocketPos = { x: ev.x, y: ev.y };
              tr.lastX = ev.x;
              tr.lastY = ev.y;
              tr.points.push({ x: ev.x, y: ev.y });
              tr.end = { x: ev.x, y: ev.y };
            }
            pocketedCoins.push({ id: ev.coinId, type: ev.coinType, x: ev.x, y: ev.y });
          } else if (ev.type === 'striker_foul') {
            strikerPocketPos = { x: ev.x, y: ev.y };
            lastStrikerPos = { x: ev.x, y: ev.y };
            strikerPath.push({ x: ev.x, y: ev.y });
            strikerEventThisFrame = true;
          } else if (ev.type === 'wall_hit' || ev.type === 'piece_hit') {
            if (ev.involvesStriker || ev.pieceId === 'striker') {
              strikerEventThisFrame = true;
            }
          }
        }

        // Only sample live coordinates while still simulating (before resolveTurn resets striker/returned coins)
        if (!step.turnResolved) {
          if (!clone.striker.pocketed) {
            lastStrikerPos = { x: clone.striker.x, y: clone.striker.y };
            const lastS = strikerPath[strikerPath.length - 1];
            const ds = Math.hypot(clone.striker.x - lastS.x, clone.striker.y - lastS.y);
            if (strikerEventThisFrame || ds >= 3.0) {
              strikerPath.push({ x: clone.striker.x, y: clone.striker.y });
            }
          }

          for (const c of clone.coins) {
            const tr = coinTracks.get(c.id);
            if (!tr || tr.pocketed) continue;
            tr.lastX = c.x;
            tr.lastY = c.y;
            const last = tr.points[tr.points.length - 1];
            const dc = Math.hypot(c.x - last.x, c.y - last.y);
            if (dc >= 2.5) {
              tr.points.push({ x: c.x, y: c.y });
              tr.moved = true;
            }
          }
        } else {
          // On the turnResolved frame, non-returned coins have already settled at their exact resting coords
          const returnedIds = new Set(evs.filter((e) => e.type === 'coin_returned').map((e) => e.coinId));
          for (const c of clone.coins) {
            const tr = coinTracks.get(c.id);
            if (!tr || tr.pocketed || returnedIds.has(c.id)) continue;
            tr.lastX = c.x;
            tr.lastY = c.y;
          }
          break;
        }

        if (!step.moving) {
          break;
        }
      }

      if (!strikerPocketPos) {
        const lastS = strikerPath[strikerPath.length - 1];
        if (Math.hypot(lastStrikerPos.x - lastS.x, lastStrikerPos.y - lastS.y) > 0.25) {
          strikerPath.push({ x: lastStrikerPos.x, y: lastStrikerPos.y });
        }
      }

      const coinPaths = [];
      for (const tr of coinTracks.values()) {
        if (!tr.pocketed) {
          const totalMove = Math.hypot(tr.lastX - tr.startX, tr.lastY - tr.startY);
          if (totalMove > 1.2) tr.moved = true;
          if (tr.moved) {
            const last = tr.points[tr.points.length - 1];
            if (Math.hypot(tr.lastX - last.x, tr.lastY - last.y) > 0.25) {
              tr.points.push({ x: tr.lastX, y: tr.lastY });
            }
            tr.end = { x: tr.lastX, y: tr.lastY };
          }
        }
        if (tr.moved) {
          coinPaths.push({
            id: tr.id,
            type: tr.type,
            points: tr.points,
            pocketed: tr.pocketed,
            pocketPos: tr.pocketPos,
            end: tr.end
          });
        }
      }

      return {
        strikerPath,
        strikerPocketed: Boolean(clone.strikerFouled || strikerPocketPos),
        strikerPocketPos,
        strikerEnd: strikerPocketPos || lastStrikerPos,
        coinPaths,
        pocketedCoins
      };
    }

    /**
     * Enforces the 15-second turn clock when the active player does not shoot in time.
     * Returns any pending uncovered Queen to center and passes the turn to the opponent.
     */
    handleTurnTimeout() {
      if (this.status !== 'AIMING') {
        return { ok: false, error: 'Not in aiming state' };
      }
      const timedOutSide = this.turn;
      let queenReturned = false;

      if (this.queenState === 'PENDING_COVER' && this.queenHolder === timedOutSide) {
        const queen = this.coins.find((c) => c.type === 'queen');
        if (queen) {
          this.returnCoinToCenter(queen);
          queenReturned = true;
        }
        this.queenState = 'ON_BOARD';
        this.queenHolder = null;
      }

      this.turn = 1 - timedOutSide;
      this.turnCount++;
      this.shotPocketed = [];
      this.strikerFouled = false;
      this.placeStrikerSafely(C.CENTER);

      return {
        ok: true,
        timedOutSide,
        nextTurn: this.turn,
        queenReturned
      };
    }

    getRemainingCounts() {
      let white = 0;
      let black = 0;
      let queen = false;
      for (const c of this.coins) {
        if (c.pocketed) continue;
        if (c.type === 'white') white++;
        else if (c.type === 'black') black++;
        else if (c.type === 'queen') queen = true;
      }
      return { white, black, queen };
    }

    serialize() {
      return {
        mode: this.mode,
        turn: this.turn,
        status: this.status,
        winner: this.winner,
        scores: [...this.scores],
        queenState: this.queenState,
        queenHolder: this.queenHolder,
        turnCount: this.turnCount,
        striker: { ...this.striker },
        coins: this.coins.map((c) => ({ ...c }))
      };
    }

    loadState(snapshot) {
      if (!snapshot) return;
      this.mode = snapshot.mode || this.mode;
      this.turn = snapshot.turn;
      this.status = snapshot.status;
      this.winner = snapshot.winner;
      this.scores = [...snapshot.scores];
      this.queenState = snapshot.queenState;
      this.queenHolder = snapshot.queenHolder;
      this.turnCount = snapshot.turnCount || 0;
      this.striker = { ...snapshot.striker };
      this.coins = snapshot.coins.map((c) => ({ ...c }));
    }
  }

  return {
    CarromGame,
    createInitialCoins,
    createStriker
  };
});
