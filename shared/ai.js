/**
 * Carrom AI Opponent (Dual Node.js + Browser UMD)
 * Implements SRS Class Diagram: AIOpponent (difficultyLevel, calculateMove())
 * Evaluates direct pocket shots, ghost-ball cut angles, obstruction checks, and Queen cover priority.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./constants'));
  } else {
    root.CarromAI = factory(root.CarromConstants);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  class AIOpponent {
    constructor(difficulty = 'medium') {
      this.difficulty = difficulty; // 'easy' | 'medium' | 'hard'
    }

    /**
     * Checks if the line segment (x1,y1)->(x2,y2) is blocked by another piece
     */
    isPathBlocked(x1, y1, x2, y2, ignoreIds, coins, clearanceRadius) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-4) return false;

      for (const c of coins) {
        if (c.pocketed || ignoreIds.includes(c.id)) continue;
        const t = Math.max(0, Math.min(1, ((c.x - x1) * dx + (c.y - y1) * dy) / lenSq));
        const px = x1 + t * dx;
        const py = y1 + t * dy;
        const dist = Math.hypot(c.x - px, c.y - py);
        if (dist < c.radius + clearanceRadius) {
          return true;
        }
      }
      return false;
    }

    /**
     * Computes the best move { strikerX, angle, power } for AI (side = 1, black coins)
     */
    calculateMove(game, aiSide = 1) {
      const bl = C.BASELINES[aiSide];
      const ownColor = game.getSideColor(aiSide);
      const targets = [];

      // Prioritize own coins; include Queen if on board and not pending cover
      for (const c of game.coins) {
        if (c.pocketed) continue;
        if (c.type === ownColor) {
          targets.push({ coin: c, priority: game.queenState === 'PENDING_COVER' ? 1.6 : 1.0 });
        } else if (c.type === 'queen' && game.queenState === 'ON_BOARD') {
          targets.push({ coin: c, priority: 1.35 });
        }
      }

      let bestShot = null;
      let bestScore = -Infinity;

      // Sample candidate striker X positions along AI baseline
      const sampleCount = this.difficulty === 'hard' ? 15 : this.difficulty === 'medium' ? 11 : 7;
      const candidateXs = [];
      for (let i = 0; i < sampleCount; i++) {
        const x = bl.minX + ((bl.maxX - bl.minX) * i) / (sampleCount - 1);
        if (game.isStrikerPositionValid(x, aiSide)) {
          candidateXs.push(x);
        }
      }
      if (candidateXs.length === 0) {
        candidateXs.push(C.CENTER);
      }

      for (const target of targets) {
        const coin = target.coin;
        for (const pocket of C.POCKETS) {
          const toPocketX = pocket.x - coin.x;
          const toPocketY = pocket.y - coin.y;
          const coinToPocketDist = Math.hypot(toPocketX, toPocketY);
          if (coinToPocketDist < 1) continue;

          const dirX = toPocketX / coinToPocketDist;
          const dirY = toPocketY / coinToPocketDist;

          // Ghost ball contact point where striker center must hit
          const contactDist = C.COIN_RADIUS + C.STRIKER_RADIUS;
          const ghostX = coin.x - dirX * contactDist;
          const ghostY = coin.y - dirY * contactDist;

          // Skip if ghost ball is outside playable board
          if (
            ghostX < C.PLAY_MIN + C.STRIKER_RADIUS ||
            ghostX > C.PLAY_MAX - C.STRIKER_RADIUS ||
            ghostY < C.PLAY_MIN + C.STRIKER_RADIUS ||
            ghostY > C.PLAY_MAX - C.STRIKER_RADIUS
          ) {
            continue;
          }

          // Check coin -> pocket obstruction
          const pocketBlocked = this.isPathBlocked(
            coin.x,
            coin.y,
            pocket.x,
            pocket.y,
            [coin.id],
            game.coins,
            C.COIN_RADIUS * 0.85
          );

          for (const sx of candidateXs) {
            const sy = bl.y;
            const shotX = ghostX - sx;
            const shotY = ghostY - sy;
            const strikerToGhostDist = Math.hypot(shotX, shotY);
            if (strikerToGhostDist < 20) continue;

            const sDirX = shotX / strikerToGhostDist;
            const sDirY = shotY / strikerToGhostDist;

            // Alignment dot product (1 = straight shot, 0 = 90deg impossible cut)
            const alignment = sDirX * dirX + sDirY * dirY;
            if (alignment < 0.35) continue;

            const strikerBlocked = this.isPathBlocked(
              sx,
              sy,
              ghostX,
              ghostY,
              [coin.id],
              game.coins,
              C.STRIKER_RADIUS * 0.82
            );

            // Score candidate shot
            let score = alignment * 120 * target.priority;
            score -= coinToPocketDist * 0.08;
            score -= strikerToGhostDist * 0.05;
            if (pocketBlocked) score -= 75;
            if (strikerBlocked) score -= 95;

            if (score > bestScore) {
              bestScore = score;
              const idealPower = Math.min(
                0.92,
                Math.max(0.32, (strikerToGhostDist + coinToPocketDist) / 920 + (1 - alignment) * 0.25)
              );
              bestShot = {
                strikerX: sx,
                angle: Math.atan2(shotY, shotX),
                power: idealPower
              };
            }
          }
        }
      }

      // Fallback: forceful break/scatter shot toward center or nearest own coin
      if (!bestShot) {
        const fallbackTarget = targets[0] ? targets[0].coin : { x: C.CENTER, y: C.CENTER };
        const sx = candidateXs[Math.floor(candidateXs.length / 2)];
        bestShot = {
          strikerX: sx,
          angle: Math.atan2(fallbackTarget.y - bl.y, fallbackTarget.x - sx),
          power: 0.78
        };
      }

      // Apply realistic difficulty jitter
      const angleJitter =
        this.difficulty === 'hard' ? 0.015 : this.difficulty === 'medium' ? 0.045 : 0.095;
      const powerJitter =
        this.difficulty === 'hard' ? 0.03 : this.difficulty === 'medium' ? 0.07 : 0.14;

      bestShot.angle += (Math.random() - 0.5) * 2 * angleJitter;
      bestShot.power = Math.max(0.2, Math.min(0.98, bestShot.power + (Math.random() - 0.5) * 2 * powerJitter));

      return bestShot;
    }
  }

  return { AIOpponent };
});
