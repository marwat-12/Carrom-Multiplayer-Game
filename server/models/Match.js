const mongoose = require('mongoose');

/**
 * SDD Collection 4: MATCHES
 * Stores match-level metadata for AI and Online matches.
 */
const matchSchema = new mongoose.Schema(
  {
    selectedMode: { type: String, enum: ['AI', 'ONLINE'], required: true },
    status: {
      type: String,
      enum: ['WAITING', 'IN_PROGRESS', 'FINISHED', 'ABANDONED'],
      default: 'IN_PROGRESS'
    },
    winnerUserID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    winnerSide: { type: Number, default: null },
    startTime: { type: Date, default: Date.now },
    endTime: { type: Date, default: null }
  },
  { timestamps: true, collection: 'matches' }
);

module.exports = mongoose.model('Match', matchSchema);
