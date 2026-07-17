import express from 'express';
import { Session, User } from '../models.js';
import { requireAuth } from '../middleware/auth.js';
import { generateNudge } from '../services/claude.js';

const router = express.Router();

// Save a completed session
router.post('/', requireAuth, async (req, res) => {
  const { task, durationMinutes, roomSlug, roomId, uninterrupted = true } = req.body;
  if (!task || !durationMinutes) {
    return res.status(400).json({ error: 'task and durationMinutes required' });
  }

  try {
    // Get user's recent history for context
    const recentSessions = await Session.find({ userId: req.user.id })
      .sort({ completedAt: -1 })
      .limit(10)
      .lean();

    // Calculate Focus Orbs earned (only if uninterrupted)
    let orbsEarned = 0;
    if (uninterrupted) {
      if (durationMinutes >= 60) orbsEarned = 4;
      else if (durationMinutes >= 45) orbsEarned = 3;
      else if (durationMinutes >= 25) orbsEarned = 2;
      else if (durationMinutes >= 15) orbsEarned = 1;
    }

    const session = await Session.create({
      userId: req.user.id,
      roomId,
      roomSlug,
      task,
      durationMinutes,
      uninterrupted,
      orbsEarned,
    });

    if (orbsEarned > 0) {
      await User.findByIdAndUpdate(req.user.id, {
        $inc: { focusOrbs: orbsEarned }
      });
    }

    // Fire-and-forget AI nudge generation
    generateNudge({
      task,
      durationMinutes,
      recentSessions,
      userId: req.user.id,
      sessionId: session._id,
    }).catch(err => console.error('Nudge generation failed:', err));

    res.status(201).json({ ...session.toObject(), orbsEarned });
  } catch (err) {
    // If DB unavailable, still return success for UI flow
    console.error('Session save error:', err.message);
    let orbsEarned = 0;
    if (uninterrupted) {
      if (durationMinutes >= 60) orbsEarned = 4;
      else if (durationMinutes >= 45) orbsEarned = 3;
      else if (durationMinutes >= 25) orbsEarned = 2;
      else if (durationMinutes >= 15) orbsEarned = 1;
    }
    res.status(201).json({ task, durationMinutes, completedAt: new Date(), orbsEarned });
  }
});

// Get user's recent sessions
router.get('/mine', requireAuth, async (req, res) => {
  try {
    const sessions = await Session.find({ userId: req.user.id })
      .sort({ completedAt: -1 })
      .limit(20);
    res.json(sessions);
  } catch {
    res.json([]);
  }
});

// Get latest nudge for user
router.get('/nudge', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('lastNudge lastNudgeAt');
    res.json({ nudge: user?.lastNudge || null, at: user?.lastNudgeAt || null });
  } catch {
    res.json({ nudge: null });
  }
});

export default router;
