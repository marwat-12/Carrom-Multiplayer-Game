const mongoose = require('mongoose');

/**
 * SDD Collection 3: ACCOUNTS
 * Stores persistent Registered User progress (coins, level, wins, matchesPlayed).
 */
const accountSchema = new mongoose.Schema(
  {
    userID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    savedCoins: { type: Number, default: 100, min: 0 },
    savedLevel: { type: Number, default: 1, min: 1 },
    wins: { type: Number, default: 0, min: 0 },
    matchesPlayed: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true, collection: 'accounts' }
);

module.exports = mongoose.model('Account', accountSchema);
