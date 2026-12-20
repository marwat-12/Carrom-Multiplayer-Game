const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const dataStore = require('../repositories/dataStore');
const { authMiddleware } = require('../middleware/auth');

router.post('/guest', async (req, res) => {
  try {
    const result = await authService.createGuestUser(req.body && req.body.username);
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not start guest session.' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const result = await authService.registerUser(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Registration failed.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const result = await authService.loginUser(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Login failed.' });
  }
});

router.post('/upgrade', authMiddleware, async (req, res) => {
  try {
    const result = await authService.upgradeGuestToRegistered(req.user.userID, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not upgrade guest account.' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await dataStore.findUserById(req.user.userID);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const profile = await authService.buildUserProfile(user);
    res.json({ user: profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

module.exports = router;
