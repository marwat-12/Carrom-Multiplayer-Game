const express = require('express');
const router = express.Router();
const C = require('../../shared/constants');
const dataStore = require('../repositories/dataStore');
const authService = require('../services/authService');
const rewardService = require('../services/rewardService');
const { authMiddleware } = require('../middleware/auth');

/**
 * Records a completed single-player AI match with server-side score bounds validation (SRS 5.2).
 * Max possible score in a single board: 9*20 + 9*10 + 50 = 320.
 */
router.post('/ai-complete', authMiddleware, async (req, res) => {
  try {
    const { playerScore, aiScore, winnerSide } = req.body || {};
    const safePlayerScore = Math.max(0, Math.min(320, Math.round(Number(playerScore) || 0)));
    const safeAiScore = Math.max(0, Math.min(320, Math.round(Number(aiScore) || 0)));
    const safeWinner = winnerSide === 0 ? 0 : 1;
    const didWin = safeWinner === 0;

    const matchDoc = await dataStore.recordCompletedMatch({
      selectedMode: 'AI',
      winnerUserID: didWin ? req.user.userID : null,
      winnerSide: safeWinner,
      participants: [
        {
          userID: req.user.userID,
          side: 'WHITE',
          participantType: 'USER',
          finalScore: safePlayerScore
        },
        {
          userID: null, // SDD Section 4.2: NULL userID for AI participant
          side: 'BLACK',
          participantType: 'AI',
          finalScore: safeAiScore
        }
      ]
    });

    await dataStore.addScore(req.user.userID, matchDoc.matchID, safePlayerScore);
    const coinsDelta = didWin ? C.SCORING.WIN_COINS_BONUS : C.SCORING.LOSS_COINS_BONUS;
    const profile = await authService.creditUserProgress(req.user.userID, {
      coinsDelta,
      didWin,
      matchCompleted: true
    });
    const newlyUnlockedRewards = await rewardService.evaluateAndUnlockMilestones(req.user.userID);

    res.json({
      matchID: matchDoc.matchID,
      coinsEarned: coinsDelta,
      user: profile,
      newlyUnlockedRewards
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to record AI match result.' });
  }
});

module.exports = router;
