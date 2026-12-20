const C = require('../../shared/constants');
const dataStore = require('../repositories/dataStore');
const authService = require('./authService');

/**
 * Evaluates all milestones for a user and unlocks any newly reached rewards (SRS FR-17).
 */
async function evaluateAndUnlockMilestones(userID) {
  const user = await dataStore.findUserById(userID);
  if (!user) return [];

  const profile = await authService.buildUserProfile(user);
  const existing = await dataStore.getUserRewards(userID);
  const existingTypes = new Set(existing.map((r) => r.milestoneType));

  const newlyUnlocked = [];
  for (const m of C.MILESTONES) {
    if (existingTypes.has(m.milestoneType)) continue;
    let reached = false;
    if (m.condition.type === 'wins' && profile.wins >= m.condition.target) reached = true;
    if (m.condition.type === 'score' && profile.accumulatedScore >= m.condition.target) reached = true;
    if (m.condition.type === 'level' && profile.level >= m.condition.target) reached = true;

    if (reached) {
      await dataStore.unlockReward(userID, m.milestoneType);
      newlyUnlocked.push(m);
    }
  }
  return newlyUnlocked;
}

/**
 * Returns full list of milestones with their state machine status:
 * LOCKED | AVAILABLE | CLAIMED (SRS Section 6.5.4)
 */
async function getRewardsForUser(userID) {
  await evaluateAndUnlockMilestones(userID);
  const unlockedDocs = await dataStore.getUserRewards(userID);
  const byType = new Map(unlockedDocs.map((d) => [d.milestoneType, d]));

  return C.MILESTONES.map((m) => {
    const rec = byType.get(m.milestoneType);
    let state = 'LOCKED';
    if (rec) {
      state = rec.isClaimed ? 'CLAIMED' : 'AVAILABLE';
    }
    return {
      milestoneType: m.milestoneType,
      title: m.title,
      description: m.description,
      rewardCoins: m.rewardCoins,
      state,
      unlockedAt: rec ? rec.unlockedAt : null,
      claimedAt: rec ? rec.claimedAt : null
    };
  });
}

/**
 * FR-18: Claims an AVAILABLE reward and rejects locked or already-claimed rewards.
 */
async function claimReward(userID, milestoneType) {
  const milestone = C.MILESTONES.find((m) => m.milestoneType === milestoneType);
  if (!milestone) {
    throw Object.assign(new Error('Unknown reward milestone.'), { status: 404 });
  }

  const claimed = await dataStore.claimReward(userID, milestoneType);
  if (!claimed) {
    throw Object.assign(new Error('Reward is not available or has already been claimed.'), { status: 400 });
  }

  const updatedProfile = await authService.creditUserProgress(userID, {
    coinsDelta: milestone.rewardCoins
  });

  return {
    reward: {
      milestoneType: milestone.milestoneType,
      title: milestone.title,
      rewardCoins: milestone.rewardCoins,
      state: 'CLAIMED',
      claimedAt: claimed.claimedAt
    },
    user: updatedProfile
  };
}

module.exports = {
  evaluateAndUnlockMilestones,
  getRewardsForUser,
  claimReward
};
