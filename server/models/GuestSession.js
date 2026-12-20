const mongoose = require('mongoose');

/**
 * SDD Collection 2: GUEST_SESSIONS
 * Stores temporary Guest progress (expires automatically after 24h via TTL index).
 */
const guestSessionSchema = new mongoose.Schema(
  {
    userID: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    temporaryCoins: { type: Number, default: 100, min: 0 },
    temporaryLevel: { type: Number, default: 1, min: 1 },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) }
  },
  { timestamps: true, collection: 'guest_sessions' }
);

guestSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('GuestSession', guestSessionSchema);
