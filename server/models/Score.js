const mongoose = require('mongoose');

/**
 * SDD Collection 6: SCORES
 * Stores per-match scoreValue and running accumulatedScore per user for leaderboard ranking.
 */
const scoreSchema = new mongoose.Schema(
  {
    userID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    matchID: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', default: null },
    scoreValue: { type: Number, required: true, default: 0 },
    accumulatedScore: { type: Number, required: true, default: 0, index: true }
  },
  { timestamps: true, collection: 'scores' }
);

module.exports = mongoose.model('Score', scoreSchema);
