const bcrypt = require('bcryptjs');
const dataStore = require('../repositories/dataStore');
const { signToken } = require('../middleware/auth');
const C = require('../../shared/constants');

const SALT_ROUNDS = 10;

async function buildUserProfile(user) {
  const accumulatedScore = await dataStore.getLatestAccumulatedScore(user.userID);
  if (user.userType === 'REGISTERED') {
    const account = (await dataStore.getAccount(user.userID)) || {
      savedCoins: 100,
      savedLevel: 1,
      wins: 0,
      matchesPlayed: 0
    };
    return {
      userID: user.userID,
      username: user.username,
      email: user.email,
      userType: 'REGISTERED',
      coins: account.savedCoins,
      level: account.savedLevel,
      wins: account.wins || 0,
      matchesPlayed: account.matchesPlayed || 0,
      accumulatedScore
    };
  }

  const guest = (await dataStore.getGuestSession(user.userID)) || {
    temporaryCoins: 100,
    temporaryLevel: 1
  };
  return {
    userID: user.userID,
    username: user.username,
    userType: 'GUEST',
    coins: guest.temporaryCoins,
    level: guest.temporaryLevel,
    wins: 0,
    matchesPlayed: 0,
    accumulatedScore
  };
}

/**
 * FR-1: Enter game as Guest without credentials
 */
async function createGuestUser(preferredName) {
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const baseName = preferredName && preferredName.trim().length >= 2
    ? preferredName.trim().slice(0, 18)
    : `Guest_${suffix}`;

  let username = baseName;
  if (await dataStore.findUserByUsername(username)) {
    username = `${baseName.slice(0, 14)}_${suffix}`;
  }

  const user = await dataStore.createUser({
    username,
    email: null,
    passwordHash: null,
    userType: 'GUEST'
  });
  await dataStore.createGuestSession(user.userID, 100, 1);

  const profile = await buildUserProfile(user);
  const token = signToken({ userID: user.userID, username: user.username, userType: 'GUEST' });
  return { token, user: profile };
}

/**
 * FR-2: Register a new Registered User account
 */
async function registerUser({ username, email, password }) {
  const cleanUser = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPass = String(password || '');

  if (cleanUser.length < 3 || cleanUser.length > 24) {
    throw Object.assign(new Error('Username must be between 3 and 24 characters.'), { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw Object.assign(new Error('Please enter a valid email address.'), { status: 400 });
  }
  if (rawPass.length < 6) {
    throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
  }

  if (await dataStore.findUserByUsername(cleanUser)) {
    throw Object.assign(new Error('Username is already taken.'), { status: 409 });
  }
  if (await dataStore.findUserByEmail(cleanEmail)) {
    throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
  }

  const passwordHash = await bcrypt.hash(rawPass, SALT_ROUNDS);
  const user = await dataStore.createUser({
    username: cleanUser,
    email: cleanEmail,
    passwordHash,
    userType: 'REGISTERED'
  });
  await dataStore.createAccount(user.userID, 100, 1);

  const profile = await buildUserProfile(user);
  const token = signToken({ userID: user.userID, username: user.username, userType: 'REGISTERED' });
  return { token, user: profile };
}

/**
 * FR-3 & FR-5: Login with username/email + password and restore saved coins & level
 */
async function loginUser({ username, password }) {
  const identifier = String(username || '').trim();
  const rawPass = String(password || '');

  if (!identifier || !rawPass) {
    throw Object.assign(new Error('Username and password are required.'), { status: 400 });
  }

  let user = await dataStore.findUserByUsername(identifier);
  if (!user && identifier.includes('@')) {
    user = await dataStore.findUserByEmail(identifier);
  }

  if (!user || user.userType !== 'REGISTERED' || !user.passwordHash) {
    throw Object.assign(new Error('Invalid username or password.'), { status: 401 });
  }

  const valid = await bcrypt.compare(rawPass, user.passwordHash);
  if (!valid) {
    throw Object.assign(new Error('Invalid username or password.'), { status: 401 });
  }

  const profile = await buildUserProfile(user);
  const token = signToken({ userID: user.userID, username: user.username, userType: 'REGISTERED' });
  return { token, user: profile };
}

/**
 * FR-4: Upgrade an active Guest session into a Registered User account,
 * transferring temporaryCoins and temporaryLevel and enforcing mutual exclusivity.
 */
async function upgradeGuestToRegistered(guestUserID, { username, email, password, localCoins, localLevel }) {
  const existing = await dataStore.findUserById(guestUserID);
  if (!existing || existing.userType !== 'GUEST') {
    throw Object.assign(new Error('Only Guest sessions can be upgraded.'), { status: 400 });
  }

  const cleanUser = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPass = String(password || '');

  if (cleanUser.length < 3 || cleanUser.length > 24) {
    throw Object.assign(new Error('Username must be between 3 and 24 characters.'), { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw Object.assign(new Error('Please enter a valid email address.'), { status: 400 });
  }
  if (rawPass.length < 6) {
    throw Object.assign(new Error('Password must be at least 6 characters.'), { status: 400 });
  }

  const usernameOwner = await dataStore.findUserByUsername(cleanUser);
  if (usernameOwner && usernameOwner.userID !== guestUserID) {
    throw Object.assign(new Error('Username is already taken.'), { status: 409 });
  }
  if (await dataStore.findUserByEmail(cleanEmail)) {
    throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
  }

  const guestSession = await dataStore.getGuestSession(guestUserID);
  const transferredCoins = Math.max(
    guestSession ? guestSession.temporaryCoins : 100,
    Number.isFinite(Number(localCoins)) ? Math.max(0, Math.min(50000, Number(localCoins))) : 0
  );
  const transferredLevel = Math.max(
    guestSession ? guestSession.temporaryLevel : 1,
    Number.isFinite(Number(localLevel)) ? Math.max(1, Math.min(100, Number(localLevel))) : 1
  );

  const passwordHash = await bcrypt.hash(rawPass, SALT_ROUNDS);
  const upgraded = await dataStore.upgradeUserToRegistered(guestUserID, {
    username: cleanUser,
    email: cleanEmail,
    passwordHash
  });

  // Enforce SDD mutual exclusivity: remove GUEST_SESSIONS record and create ACCOUNTS record
  await dataStore.deleteGuestSession(guestUserID);
  await dataStore.createAccount(guestUserID, transferredCoins, transferredLevel);

  const profile = await buildUserProfile(upgraded);
  const token = signToken({ userID: upgraded.userID, username: upgraded.username, userType: 'REGISTERED' });
  return { token, user: profile };
}

/**
 * Update coins/level after a match or reward claim
 */
async function creditUserProgress(userID, { coinsDelta = 0, didWin = false, matchCompleted = false }) {
  const user = await dataStore.findUserById(userID);
  if (!user) return null;

  if (user.userType === 'REGISTERED') {
    const acc = (await dataStore.getAccount(userID)) || (await dataStore.createAccount(userID, 100, 1));
    const savedCoins = Math.max(0, acc.savedCoins + coinsDelta);
    const savedLevel = Math.max(acc.savedLevel, 1 + Math.floor(savedCoins / C.SCORING.COINS_PER_LEVEL));
    const wins = (acc.wins || 0) + (didWin ? 1 : 0);
    const matchesPlayed = (acc.matchesPlayed || 0) + (matchCompleted ? 1 : 0);
    await dataStore.updateAccount(userID, { savedCoins, savedLevel, wins, matchesPlayed });
  } else {
    const gs = (await dataStore.getGuestSession(userID)) || (await dataStore.createGuestSession(userID, 100, 1));
    const temporaryCoins = Math.max(0, gs.temporaryCoins + coinsDelta);
    const temporaryLevel = Math.max(gs.temporaryLevel, 1 + Math.floor(temporaryCoins / C.SCORING.COINS_PER_LEVEL));
    await dataStore.updateGuestSession(userID, { temporaryCoins, temporaryLevel });
  }

  return buildUserProfile(user);
}

module.exports = {
  buildUserProfile,
  createGuestUser,
  registerUser,
  loginUser,
  upgradeGuestToRegistered,
  creditUserProgress
};
