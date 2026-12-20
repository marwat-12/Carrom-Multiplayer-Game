const express = require('express');
const router = express.Router();
const rewardService = require('../services/rewardService');
const { authMiddleware } = require('../middleware/auth');

router.get('/', authMiddleware, async (req, res) => {
  try {
    const rewards = await rewardService.getRewardsForUser(req.user.userID);
    res.json({ rewards });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load rewards.' });
  }
});

router.post('/:milestoneType/claim', authMiddleware, async (req, res) => {
  try {
    const result = await rewardService.claimReward(req.user.userID, req.params.milestoneType);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not claim reward.' });
  }
});

module.exports = router;
