const mongoose = require('mongoose');

/**
 * SDD Collection 7: REWARDS
 * Tracks milestone rewards per user with duplicate-claim prevention (SRS 6.5.4).
 */
const rewardSchema = new mongoose.Schema(
  {
    userID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    milestoneType: { type: String, required: true },
    isClaimed: { type: Boolean, default: false },
    unlockedAt: { type: Date, default: Date.now },
    claimedAt: { type: Date, default: null }
  },
  { timestamps: true, collection: 'rewards' }
);

rewardSchema.index({ userID: 1, milestoneType: 1 }, { unique: true });

module.exports = mongoose.model('Reward', rewardSchema);
