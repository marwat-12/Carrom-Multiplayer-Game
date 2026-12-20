const mongoose = require('mongoose');

/**
 * SDD Collection 5: MATCH_PLAYERS
 * Links each match to its exactly two participant sides.
 * For an AI participant, participantType = 'AI' and userID = null (per SDD Section 4.2 & 7).
 */
const matchPlayerSchema = new mongoose.Schema(
  {
    matchID: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    userID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    side: { type: String, enum: ['WHITE', 'BLACK'], required: true },
    participantType: { type: String, enum: ['USER', 'AI'], required: true },
    finalScore: { type: Number, default: 0 }
  },
  { timestamps: true, collection: 'match_players' }
);

module.exports = mongoose.model('MatchPlayer', matchPlayerSchema);
