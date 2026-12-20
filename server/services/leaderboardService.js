const dataStore = require('../repositories/dataStore');

/**
 * FR-19: Leaderboard ranking Registered Users by accumulatedScore
 */
async function getLeaderboard(limit = 25) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
  return dataStore.getLeaderboard(safeLimit);
}

module.exports = {
  getLeaderboard
};
