const assert = require('assert');
const C = require('../shared/constants');
const { CarromGame } = require('../shared/physics');
const { AIOpponent } = require('../shared/ai');

let passed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Carrom Multiplayer Core Engine Tests...\n');

test('Initial rack has 19 coins (9 white, 9 black, 1 queen)', () => {
  const game = new CarromGame();
  const counts = game.getRemainingCounts();
  assert.strictEqual(game.coins.length, 19);
  assert.strictEqual(counts.white, 9);
  assert.strictEqual(counts.black, 9);
  assert.strictEqual(counts.queen, true);
  assert.strictEqual(game.turn, 0);
  assert.strictEqual(game.status, 'AIMING');
});

test('Break shot moves coins deterministically and settles cleanly', () => {
  const g1 = new CarromGame();
  const g2 = new CarromGame();

  g1.shoot(C.CENTER, -Math.PI / 2, 0.85);
  g2.shoot(C.CENTER, -Math.PI / 2, 0.85);

  const r1 = g1.simulateShotToCompletion();
  const r2 = g2.simulateShotToCompletion();

  assert.ok(r1.frames > 10, 'Simulation should run for multiple frames');
  assert.strictEqual(r1.frames, r2.frames, 'Physics must be 100% deterministic');
  assert.deepStrictEqual(g1.serialize(), g2.serialize(), 'Final board states must match identically');
});

test('Own coin pocket awards +20 points and grants extra turn', () => {
  const game = new CarromGame();
  // Clear all coins except 1 white coin positioned directly in front of TL pocket
  for (const c of game.coins) {
    if (c.id !== 'w1' && c.id !== 'w2' && c.id !== 'b1') c.pocketed = true;
  }
  const w1 = game.coins.find((c) => c.id === 'w1');
  const pocket = C.POCKETS[0]; // TL
  w1.x = pocket.x + 2;
  w1.y = pocket.y + 2;

  game.shoot(C.CENTER, -Math.PI / 2, 0.15);
  game.simulateShotToCompletion();

  assert.strictEqual(w1.pocketed, true);
  assert.strictEqual(game.scores[0], C.SCORING.OWN_COIN_POINTS);
  assert.strictEqual(game.turn, 0, 'Player keeps turn after pocketing own coin');
});

test('Queen pocketed without cover enters PENDING_COVER and returns to board if not covered next shot', () => {
  const game = new CarromGame();
  for (const c of game.coins) {
    if (c.id !== 'queen' && c.id !== 'w1' && c.id !== 'b1') c.pocketed = true;
  }
  const queen = game.coins.find((c) => c.id === 'queen');
  const w1 = game.coins.find((c) => c.id === 'w1');
  const b1 = game.coins.find((c) => c.id === 'b1');

  // Place Queen right inside TL pocket; keep w1 & b1 far away
  queen.x = C.POCKETS[0].x;
  queen.y = C.POCKETS[0].y;
  w1.x = 600;
  w1.y = 400;
  b1.x = 200;
  b1.y = 400;

  game.shoot(C.CENTER, -Math.PI / 2, 0.15);
  game.simulateShotToCompletion();

  assert.strictEqual(game.queenState, 'PENDING_COVER');
  assert.strictEqual(game.queenHolder, 0);
  assert.strictEqual(game.turn, 0, 'Player gets immediate cover turn');

  // Now miss on the cover shot
  game.shoot(C.CENTER, -Math.PI / 2, 0.12);
  game.simulateShotToCompletion();

  assert.strictEqual(game.queenState, 'ON_BOARD', 'Uncovered Queen must return to board');
  assert.strictEqual(queen.pocketed, false);
  assert.strictEqual(game.turn, 1, 'Turn passes to opponent after failed cover');
});

test('Queen pocketed and covered immediately awards +50 Queen bonus', () => {
  const game = new CarromGame();
  for (const c of game.coins) {
    if (c.id !== 'queen' && c.id !== 'w1' && c.id !== 'w2' && c.id !== 'b1') c.pocketed = true;
  }
  const queen = game.coins.find((c) => c.id === 'queen');
  const w1 = game.coins.find((c) => c.id === 'w1');
  const w2 = game.coins.find((c) => c.id === 'w2');
  const b1 = game.coins.find((c) => c.id === 'b1');

  queen.x = C.POCKETS[0].x;
  queen.y = C.POCKETS[0].y;
  w1.x = C.POCKETS[1].x;
  w1.y = C.POCKETS[1].y;
  w2.x = 500;
  w2.y = 400;
  b1.x = 300;
  b1.y = 400;

  game.shoot(C.CENTER, -Math.PI / 2, 0.15);
  game.simulateShotToCompletion();

  assert.strictEqual(game.queenState, 'COVERED');
  assert.strictEqual(game.scores[0], C.SCORING.OWN_COIN_POINTS + C.SCORING.QUEEN_POINTS);
});

test('Striker foul deducts penalty, returns one own coin, and switches turn', () => {
  const game = new CarromGame();
  game.scores[0] = 40;
  // Mark one white coin as already pocketed
  const w1 = game.coins.find((c) => c.id === 'w1');
  w1.pocketed = true;

  // Aim striker straight into bottom-left pocket
  const blPocket = C.POCKETS[2];
  const sx = C.BASELINES[0].minX;
  const sy = C.BASELINES[0].y;
  const angle = Math.atan2(blPocket.y - sy, blPocket.x - sx);

  game.shoot(sx, angle, 0.55);
  game.simulateShotToCompletion();

  assert.strictEqual(game.strikerFouled, true);
  assert.strictEqual(game.scores[0], 40 - C.SCORING.FOUL_PENALTY);
  assert.strictEqual(w1.pocketed, false, 'One pocketed own coin must return to board on foul');
  assert.strictEqual(game.turn, 1, 'Turn passes to opponent on foul');
});

test('AI Opponent calculates valid shots across all difficulty levels', () => {
  const game = new CarromGame();
  game.turn = 1;
  for (const diff of ['easy', 'medium', 'hard']) {
    const ai = new AIOpponent(diff);
    const move = ai.calculateMove(game, 1);
    assert.ok(Number.isFinite(move.strikerX), `${diff}: strikerX finite`);
    assert.ok(Number.isFinite(move.angle), `${diff}: angle finite`);
    assert.ok(move.power >= 0.1 && move.power <= 1.0, `${diff}: power in range`);
  }
});


test('Shot predictor matches actual physics execution with 100% accuracy', () => {
  const g = new CarromGame({ mode: 'AI' });
  const pred = g.predictShot(C.CENTER + 15, -Math.PI / 2 - 0.08, 0.82);
  assert(pred && pred.strikerPath.length >= 2, 'Expected striker trajectory points');
  assert(pred.coinPaths.length > 0, 'Expected predicted coin paths on break shot');

  // Execute the exact same shot on the live board
  const res = g.shoot(C.CENTER + 15, -Math.PI / 2 - 0.08, 0.82);
  assert(res.ok, 'Live shot should succeed');
  for (let i = 0; i < 800; i++) {
    const step = g.stepFrame();
    if (step.turnResolved || !step.moving) break;
  }

  // Verify every predicted coin final state matches live board with 0.0001 precision
  for (const cp of pred.coinPaths) {
    const live = g.coins.find((c) => c.id === cp.id);
    assert(live, `Missing coin ${cp.id}`);
    assert.strictEqual(live.pocketed, cp.pocketed, `Pocketed mismatch for ${cp.id}`);
    if (!cp.pocketed) {
      const err = Math.hypot(live.x - cp.end.x, live.y - cp.end.y);
      assert(err < 1e-6, `Position drift ${err} for ${cp.id}`);
    }
  }
});


test('15s turn timeout switches turn and returns uncovered Queen', () => {
  const g = new CarromGame({ mode: 'AI' });
  assert.strictEqual(g.turn, 0);
  const queen = g.coins.find((c) => c.type === 'queen');
  queen.pocketed = true;
  g.queenState = 'PENDING_COVER';
  g.queenHolder = 0;

  const res = g.handleTurnTimeout();
  assert(res.ok, 'Timeout should succeed while AIMING');
  assert.strictEqual(res.timedOutSide, 0);
  assert.strictEqual(res.nextTurn, 1);
  assert.strictEqual(res.queenReturned, true);
  assert.strictEqual(g.turn, 1);
  assert.strictEqual(g.queenState, 'ON_BOARD');
  assert.strictEqual(queen.pocketed, false);
});

console.log(`\nAll ${passed} tests passed!`);
