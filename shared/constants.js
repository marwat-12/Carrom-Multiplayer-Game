/**
 * Shared Carrom Constants (Dual Node.js + Browser UMD)
 * Board coordinate space: 800 x 800 logical units
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CarromConstants = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BOARD_SIZE = 800;
  const FRAME_WIDTH = 54;
  const PLAY_MIN = FRAME_WIDTH;
  const PLAY_MAX = BOARD_SIZE - FRAME_WIDTH;
  const CENTER = BOARD_SIZE / 2;

  const POCKET_RADIUS = 30;
  const POCKET_INSET = FRAME_WIDTH + 24;

  const POCKETS = [
    { id: 'TL', x: POCKET_INSET, y: POCKET_INSET },
    { id: 'TR', x: BOARD_SIZE - POCKET_INSET, y: POCKET_INSET },
    { id: 'BL', x: POCKET_INSET, y: BOARD_SIZE - POCKET_INSET },
    { id: 'BR', x: BOARD_SIZE - POCKET_INSET, y: BOARD_SIZE - POCKET_INSET }
  ];

  // Piece radii & masses
  const COIN_RADIUS = 17;
  const STRIKER_RADIUS = 22;
  const COIN_MASS = 1.0;
  const STRIKER_MASS = 2.6;

  // Baselines (bottom = side 0 / 'white', top = side 1 / 'black')
  const BASELINE_OFFSET = 128;
  const BASELINE_MIN_X = FRAME_WIDTH + 128;
  const BASELINE_MAX_X = BOARD_SIZE - FRAME_WIDTH - 128;

  const BASELINES = {
    0: { y: BOARD_SIZE - FRAME_WIDTH - BASELINE_OFFSET, minX: BASELINE_MIN_X, maxX: BASELINE_MAX_X },
    1: { y: FRAME_WIDTH + BASELINE_OFFSET, minX: BASELINE_MIN_X, maxX: BASELINE_MAX_X }
  };

  // Physics tuning (60 Hz fixed timestep)
  const PHYSICS = {
    DT: 1 / 60,
    SUBSTEPS: 4,
    FRICTION_DECAY: 0.985,        // Exponential damping per 60Hz frame
    LINEAR_DRAG: 0.045,           // Static-like floor friction for crisp stops
    STOP_THRESHOLD: 0.14,         // Speed below which piece halts
    WALL_RESTITUTION: 0.80,
    PIECE_RESTITUTION: 0.91,
    MAX_SHOT_POWER: 34,           // Logical units per 60Hz frame
    MIN_SHOT_POWER: 2.2,
    MAX_SIM_FRAMES: 600           // Safety cap (10 seconds)
  };

  // Scoring & progression
  const SCORING = {
    OWN_COIN_POINTS: 20,
    OPPONENT_COIN_POINTS: 10,
    QUEEN_POINTS: 50,
    FOUL_PENALTY: 10,
    WIN_COINS_BONUS: 100,
    LOSS_COINS_BONUS: 20,
    COINS_PER_LEVEL: 250
  };

  // Reward milestones (aligned with SRS FR-17/FR-18 & State Machine 6.5.4)
  const MILESTONES = [
    {
      milestoneType: 'FIRST_WIN',
      title: 'First Victory',
      description: 'Win your first Carrom match',
      rewardCoins: 100,
      condition: { type: 'wins', target: 1 }
    },
    {
      milestoneType: 'SHARP_SHOOTER',
      title: 'Sharp Shooter',
      description: 'Reach 150 accumulated score points',
      rewardCoins: 150,
      condition: { type: 'score', target: 150 }
    },
    {
      milestoneType: 'QUEEN_MASTER',
      title: 'Queen Master',
      description: 'Reach 400 accumulated score points',
      rewardCoins: 300,
      condition: { type: 'score', target: 400 }
    },
    {
      milestoneType: 'CARROM_CHAMPION',
      title: 'Carrom Champion',
      description: 'Reach 1,000 accumulated score points',
      rewardCoins: 500,
      condition: { type: 'score', target: 1000 }
    },
    {
      milestoneType: 'GRAND_MASTER',
      title: 'Grand Master',
      description: 'Reach Level 5',
      rewardCoins: 750,
      condition: { type: 'level', target: 5 }
    }
  ];

  // Online reconnection timeout (ms) - SRS Section 5.4 & 6.5.3
  const TURN_TIME_LIMIT_MS = 15000;
  const RECONNECT_GRACE_MS = 45000;

  return {
    BOARD_SIZE,
    FRAME_WIDTH,
    PLAY_MIN,
    PLAY_MAX,
    CENTER,
    POCKET_RADIUS,
    POCKET_INSET,
    POCKETS,
    COIN_RADIUS,
    STRIKER_RADIUS,
    COIN_MASS,
    STRIKER_MASS,
    BASELINES,
    PHYSICS,
    SCORING,
    MILESTONES,
    TURN_TIME_LIMIT_MS,
    RECONNECT_GRACE_MS
  };
});
