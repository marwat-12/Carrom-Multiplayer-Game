/**
 * REST API Client + Local Offline Fallback for Guest/AI Continuity (SRS 5.4)
 */
(function (root) {
  'use strict';

  const TOKEN_KEY = 'carrom_royal_token';
  const USER_KEY = 'carrom_royal_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  const CarromAPI = {
    getToken,
    setSession,
    getStoredUser,
    clearSession,

    async startGuest(username) {
      try {
        const data = await request('/api/auth/guest', {
          method: 'POST',
          body: JSON.stringify({ username })
        });
        setSession(data.token, data.user);
        return data;
      } catch (err) {
        // Offline-resilient local guest session so AI mode remains playable (SRS 2.4 & 5.4)
        const offlineUser = {
          userID: 'offline_guest',
          username: username || `Guest_${Math.floor(1000 + Math.random() * 9000)}`,
          userType: 'GUEST',
          coins: 100,
          level: 1,
          wins: 0,
          accumulatedScore: 0,
          offline: true
        };
        setSession(null, offlineUser);
        return { token: null, user: offlineUser, offline: true };
      }
    },

    async register(payload) {
      const data = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setSession(data.token, data.user);
      return data;
    },

    async login(payload) {
      const data = await request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setSession(data.token, data.user);
      return data;
    },

    async upgradeGuest(payload) {
      const stored = getStoredUser();
      const data = await request('/api/auth/upgrade', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          localCoins: stored ? stored.coins : 100,
          localLevel: stored ? stored.level : 1
        })
      });
      setSession(data.token, data.user);
      return data;
    },

    async getMe() {
      const data = await request('/api/auth/me');
      setSession(getToken(), data.user);
      return data.user;
    },

    async getLeaderboard() {
      const data = await request('/api/leaderboard');
      return data.leaderboard || [];
    },

    async getRewards() {
      const data = await request('/api/rewards');
      return data.rewards || [];
    },

    async claimReward(milestoneType) {
      const data = await request(`/api/rewards/${encodeURIComponent(milestoneType)}/claim`, {
        method: 'POST'
      });
      if (data.user) setSession(getToken(), data.user);
      return data;
    },

    async recordAIMatch({ playerScore, aiScore, winnerSide }) {
      const data = await request('/api/matches/ai-complete', {
        method: 'POST',
        body: JSON.stringify({ playerScore, aiScore, winnerSide })
      });
      if (data.user) setSession(getToken(), data.user);
      return data;
    }
  };

  root.CarromAPI = CarromAPI;
})(window);
