const express = require('express');
const router = express.Router();
const leaderboardService = require('../services/leaderboardService');

router.get('/', async (req, res) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 25;
    const leaderboard = await leaderboardService.getLeaderboard(limit);
    res.json({ leaderboard });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
});

module.exports = router;
