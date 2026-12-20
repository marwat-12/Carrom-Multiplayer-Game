const mongoose = require('mongoose');

/**
 * SDD Collection 1: USERS
 * Common identity record for both Guest and Registered User.
 * Mutual exclusivity between GUEST_SESSIONS and ACCOUNTS is enforced via userType + repository rules.
 */
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, minlength: 2, maxlength: 32 },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: null },
    userType: { type: String, enum: ['GUEST', 'REGISTERED'], required: true, default: 'GUEST' }
  },
  { timestamps: true, collection: 'users' }
);

module.exports = mongoose.model('User', userSchema);
