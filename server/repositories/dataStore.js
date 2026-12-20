const crypto = require('crypto');
const { isMongoConnected } = require('../config/db');
const User = require('../models/User');
const GuestSession = require('../models/GuestSession');
const Account = require('../models/Account');
const Match = require('../models/Match');
const MatchPlayer = require('../models/MatchPlayer');
const Score = require('../models/Score');
const Reward = require('../models/Reward');

/**
 * Unified DataStore Repository
 * Uses the 7 MongoDB collections when MONGODB_URI is connected,
 * and seamlessly falls back to an identical in-memory 7-collection store for zero-config local/demo runs.
 */
class DataStore {
  constructor() {
    this.mem = {
      users: new Map(),
      guestSessions: new Map(), // key: userID
      accounts: new Map(),      // key: userID
      matches: new Map(),
      matchPlayers: [],
      scores: [],
      rewards: new Map()        // key: `${userID}:${milestoneType}`
    };
  }

  _genId() {
    return crypto.randomBytes(12).toString('hex');
  }

  // ---------------- USERS ----------------
  async findUserById(userID) {
    if (isMongoConnected()) {
      const doc = await User.findById(userID).lean();
      return doc ? { ...doc, userID: doc._id.toString() } : null;
    }
    return this.mem.users.get(String(userID)) || null;
  }

  async findUserByUsername(username) {
    const clean = String(username).trim();
    if (isMongoConnected()) {
      const doc = await User.findOne({ username: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).lean();
      return doc ? { ...doc, userID: doc._id.toString() } : null;
    }
    const lower = clean.toLowerCase();
    for (const u of this.mem.users.values()) {
      if (u.username.toLowerCase() === lower) return u;
    }
    return null;
  }

  async findUserByEmail(email) {
    const clean = String(email).trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await User.findOne({ email: clean }).lean();
      return doc ? { ...doc, userID: doc._id.toString() } : null;
    }
    for (const u of this.mem.users.values()) {
      if (u.email && u.email.toLowerCase() === clean) return u;
    }
    return null;
  }

  async createUser({ username, email = null, passwordHash = null, userType }) {
    if (isMongoConnected()) {
      const doc = await User.create({
        username,
        ...(email ? { email } : {}),
        passwordHash,
        userType
      });
      return { ...doc.toObject(), userID: doc._id.toString() };
    }
    const userID = this._genId();
    const record = {
      userID,
      username,
      email: email ? email.toLowerCase() : null,
      passwordHash,
      userType,
      createdAt: new Date()
    };
    this.mem.users.set(userID, record);
    return record;
  }

  async upgradeUserToRegistered(userID, { username, email, passwordHash }) {
    if (isMongoConnected()) {
      const doc = await User.findByIdAndUpdate(
        userID,
        { username, email: email.toLowerCase(), passwordHash, userType: 'REGISTERED' },
        { new: true }
      ).lean();
      return doc ? { ...doc, userID: doc._id.toString() } : null;
    }
    const u = this.mem.users.get(String(userID));
    if (!u) return null;
    u.username = username;
    u.email = email.toLowerCase();
    u.passwordHash = passwordHash;
    u.userType = 'REGISTERED';
    return u;
  }

  // ---------------- GUEST_SESSIONS ----------------
  async createGuestSession(userID, temporaryCoins = 100, temporaryLevel = 1) {
    if (isMongoConnected()) {
      const doc = await GuestSession.create({ userID, temporaryCoins, temporaryLevel });
      return { ...doc.toObject(), guestSessionID: doc._id.toString(), userID: doc.userID.toString() };
    }
    const rec = {
      guestSessionID: this._genId(),
      userID: String(userID),
      temporaryCoins,
      temporaryLevel,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    };
    this.mem.guestSessions.set(String(userID), rec);
    return rec;
  }

  async getGuestSession(userID) {
    if (isMongoConnected()) {
      const doc = await GuestSession.findOne({ userID }).lean();
      return doc ? { ...doc, guestSessionID: doc._id.toString(), userID: doc.userID.toString() } : null;
    }
    return this.mem.guestSessions.get(String(userID)) || null;
  }

  async updateGuestSession(userID, patch) {
    if (isMongoConnected()) {
      const doc = await GuestSession.findOneAndUpdate({ userID }, patch, { new: true }).lean();
      return doc ? { ...doc, guestSessionID: doc._id.toString(), userID: doc.userID.toString() } : null;
    }
    const rec = this.mem.guestSessions.get(String(userID));
    if (!rec) return null;
    Object.assign(rec, patch);
    return rec;
  }

  async deleteGuestSession(userID) {
    if (isMongoConnected()) {
      await GuestSession.deleteOne({ userID });
      return;
    }
    this.mem.guestSessions.delete(String(userID));
  }

  // ---------------- ACCOUNTS ----------------
  async createAccount(userID, savedCoins = 100, savedLevel = 1) {
    if (isMongoConnected()) {
      const doc = await Account.create({ userID, savedCoins, savedLevel, wins: 0, matchesPlayed: 0 });
      return { ...doc.toObject(), accountID: doc._id.toString(), userID: doc.userID.toString() };
    }
    const rec = {
      accountID: this._genId(),
      userID: String(userID),
      savedCoins,
      savedLevel,
      wins: 0,
      matchesPlayed: 0
    };
    this.mem.accounts.set(String(userID), rec);
    return rec;
  }

  async getAccount(userID) {
    if (isMongoConnected()) {
      const doc = await Account.findOne({ userID }).lean();
      return doc ? { ...doc, accountID: doc._id.toString(), userID: doc.userID.toString() } : null;
    }
    return this.mem.accounts.get(String(userID)) || null;
  }

  async updateAccount(userID, patch) {
    if (isMongoConnected()) {
      const doc = await Account.findOneAndUpdate({ userID }, patch, { new: true }).lean();
      return doc ? { ...doc, accountID: doc._id.toString(), userID: doc.userID.toString() } : null;
    }
    const rec = this.mem.accounts.get(String(userID));
    if (!rec) return null;
    Object.assign(rec, patch);
    return rec;
  }

  // ---------------- MATCHES & MATCH_PLAYERS ----------------
  async recordCompletedMatch({ selectedMode, winnerUserID, winnerSide, startTime, participants }) {
    if (isMongoConnected()) {
      const match = await Match.create({
        selectedMode,
        status: 'FINISHED',
        winnerUserID: winnerUserID || null,
        winnerSide,
        startTime: startTime || new Date(),
        endTime: new Date()
      });
      const mpDocs = participants.map((p) => ({
        matchID: match._id,
        userID: p.participantType === 'AI' ? null : p.userID,
        side: p.side,
        participantType: p.participantType,
        finalScore: p.finalScore || 0
      }));
      await MatchPlayer.insertMany(mpDocs);
      return { ...match.toObject(), matchID: match._id.toString() };
    }

    const matchID = this._genId();
    const match = {
      matchID,
      selectedMode,
      status: 'FINISHED',
      winnerUserID: winnerUserID || null,
      winnerSide,
      startTime: startTime || new Date(),
      endTime: new Date()
    };
    this.mem.matches.set(matchID, match);
    for (const p of participants) {
      this.mem.matchPlayers.push({
        matchPlayerID: this._genId(),
        matchID,
        userID: p.participantType === 'AI' ? null : String(p.userID),
        side: p.side,
        participantType: p.participantType,
        finalScore: p.finalScore || 0
      });
    }
    return match;
  }

  // ---------------- SCORES ----------------
  async getLatestAccumulatedScore(userID) {
    if (isMongoConnected()) {
      const doc = await Score.findOne({ userID }).sort({ createdAt: -1 }).lean();
      return doc ? doc.accumulatedScore : 0;
    }
    const userScores = this.mem.scores.filter((s) => s.userID === String(userID));
    return userScores.length ? userScores[userScores.length - 1].accumulatedScore : 0;
  }

  async addScore(userID, matchID, scoreValue) {
    const prev = await this.getLatestAccumulatedScore(userID);
    const accumulatedScore = prev + Math.max(0, Number(scoreValue) || 0);

    if (isMongoConnected()) {
      const doc = await Score.create({
        userID,
        matchID: matchID || null,
        scoreValue: Math.max(0, Number(scoreValue) || 0),
        accumulatedScore
      });
      return { ...doc.toObject(), scoreID: doc._id.toString(), userID: doc.userID.toString() };
    }

    const rec = {
      scoreID: this._genId(),
      userID: String(userID),
      matchID: matchID || null,
      scoreValue: Math.max(0, Number(scoreValue) || 0),
      accumulatedScore,
      createdAt: new Date()
    };
    this.mem.scores.push(rec);
    return rec;
  }

  async getLeaderboard(limit = 20) {
    if (isMongoConnected()) {
      // Aggregate latest accumulatedScore per Registered User
      const rows = await Score.aggregate([
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$userID',
            accumulatedScore: { $first: '$accumulatedScore' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user'
          }
        },
        { $unwind: '$user' },
        { $match: { 'user.userType': 'REGISTERED' } },
        {
          $lookup: {
            from: 'accounts',
            localField: '_id',
            foreignField: 'userID',
            as: 'account'
          }
        },
        { $unwind: { path: '$account', preserveNullAndEmptyArrays: true } },
        { $sort: { accumulatedScore: -1 } },
        { $limit: limit },
        {
          $project: {
            userID: { $toString: '$_id' },
            username: '$user.username',
            accumulatedScore: 1,
            level: { $ifNull: ['$account.savedLevel', 1] },
            wins: { $ifNull: ['$account.wins', 0] }
          }
        }
      ]);
      return rows.map((r, i) => ({ rank: i + 1, ...r }));
    }

    // In-memory aggregation for Registered Users
    const latestByUser = new Map();
    for (const s of this.mem.scores) {
      latestByUser.set(s.userID, s.accumulatedScore);
    }
    const entries = [];
    for (const u of this.mem.users.values()) {
      if (u.userType !== 'REGISTERED') continue;
      const acc = this.mem.accounts.get(u.userID);
      entries.push({
        userID: u.userID,
        username: u.username,
        accumulatedScore: latestByUser.get(u.userID) || 0,
        level: acc ? acc.savedLevel : 1,
        wins: acc ? acc.wins : 0
      });
    }
    entries.sort((a, b) => b.accumulatedScore - a.accumulatedScore || b.wins - a.wins);
    return entries.slice(0, limit).map((r, i) => ({ rank: i + 1, ...r }));
  }

  // ---------------- REWARDS ----------------
  async getUserRewards(userID) {
    if (isMongoConnected()) {
      const docs = await Reward.find({ userID }).lean();
      return docs.map((d) => ({ ...d, rewardID: d._id.toString(), userID: d.userID.toString() }));
    }
    const list = [];
    for (const r of this.mem.rewards.values()) {
      if (r.userID === String(userID)) list.push(r);
    }
    return list;
  }

  async unlockReward(userID, milestoneType) {
    if (isMongoConnected()) {
      try {
        const doc = await Reward.findOneAndUpdate(
          { userID, milestoneType },
          { $setOnInsert: { userID, milestoneType, isClaimed: false, unlockedAt: new Date() } },
          { upsert: true, new: true }
        ).lean();
        return { ...doc, rewardID: doc._id.toString(), userID: doc.userID.toString() };
      } catch (err) {
        const existing = await Reward.findOne({ userID, milestoneType }).lean();
        return existing ? { ...existing, rewardID: existing._id.toString(), userID: existing.userID.toString() } : null;
      }
    }
    const key = `${userID}:${milestoneType}`;
    if (this.mem.rewards.has(key)) return this.mem.rewards.get(key);
    const rec = {
      rewardID: this._genId(),
      userID: String(userID),
      milestoneType,
      isClaimed: false,
      unlockedAt: new Date(),
      claimedAt: null
    };
    this.mem.rewards.set(key, rec);
    return rec;
  }

  async claimReward(userID, milestoneType) {
    if (isMongoConnected()) {
      const doc = await Reward.findOneAndUpdate(
        { userID, milestoneType, isClaimed: false },
        { isClaimed: true, claimedAt: new Date() },
        { new: true }
      ).lean();
      return doc ? { ...doc, rewardID: doc._id.toString(), userID: doc.userID.toString() } : null;
    }
    const key = `${userID}:${milestoneType}`;
    const rec = this.mem.rewards.get(key);
    if (!rec || rec.isClaimed) return null;
    rec.isClaimed = true;
    rec.claimedAt = new Date();
    return rec;
  }
}

module.exports = new DataStore();
