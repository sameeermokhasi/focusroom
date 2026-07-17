import express from 'express';
import mongoose from 'mongoose';
import { Session, User } from '../models.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const MOCK_LEADERBOARD = [
  { name: 'StudyZen 🧘', focusOrbs: 42, avatar: null },
  { name: 'CodingWizard 🧙‍♂️', focusOrbs: 35, avatar: null },
  { name: 'DeepWorker 🚀', focusOrbs: 28, avatar: null },
  { name: 'FocusMaster 🎯', focusOrbs: 21, avatar: null },
  { name: 'LofiLover 🎵', focusOrbs: 18, avatar: null },
];

// Get leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const topUsers = await User.find({})
      .sort({ focusOrbs: -1, name: 1 })
      .limit(10)
      .select('name avatar focusOrbs')
      .lean();

    // If database is empty or doesn't have users, return mock data
    if (!topUsers || topUsers.length === 0) {
      return res.json(MOCK_LEADERBOARD);
    }
    res.json(topUsers);
  } catch (err) {
    res.json(MOCK_LEADERBOARD);
  }
});

// Get user's focus analytics
router.get('/me', requireAuth, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const now = new Date();
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

    // Daily focus minutes over last 30 days
    const dailyMinutes = await Session.aggregate([
      { $match: { userId, completedAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: {
            year: { $year: '$completedAt' },
            month: { $month: '$completedAt' },
            day: { $dayOfMonth: '$completedAt' },
          },
          totalMinutes: { $sum: '$durationMinutes' },
          sessionCount: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      {
        $project: {
          _id: 0,
          date: {
            $dateFromParts: {
              year: '$_id.year', month: '$_id.month', day: '$_id.day',
            },
          },
          totalMinutes: 1,
          sessionCount: 1,
        },
      },
    ]);

    // Weekly totals
    const weeklyStats = await Session.aggregate([
      { $match: { userId, completedAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: null,
          totalMinutes: { $sum: '$durationMinutes' },
          sessionCount: { $sum: 1 },
          avgDuration: { $avg: '$durationMinutes' },
        },
      },
    ]);

    // Streak calculation — consecutive days with at least one session
    const allDays = await Session.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: {
            year: { $year: '$completedAt' },
            month: { $month: '$completedAt' },
            day: { $dayOfMonth: '$completedAt' },
          },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1, '_id.day': -1 } },
    ]);

    let streak = 0;
    let checkDate = new Date();
    checkDate.setHours(0, 0, 0, 0);

    for (const day of allDays) {
      const dayDate = new Date(day._id.year, day._id.month - 1, day._id.day);
      const diff = Math.round((checkDate - dayDate) / (1000 * 60 * 60 * 24));
      if (diff === 0 || diff === 1) {
        streak++;
        checkDate = dayDate;
      } else {
        break;
      }
    }

    res.json({
      dailyMinutes,
      weekly: weeklyStats[0] || { totalMinutes: 0, sessionCount: 0, avgDuration: 0 },
      streak,
      totalSessions: allDays.length,
    });
  } catch (err) {
    console.error('Analytics error:', err.message);
    res.json({
      dailyMinutes: [],
      weekly: { totalMinutes: 0, sessionCount: 0, avgDuration: 0 },
      streak: 0,
      totalSessions: 0,
    });
  }
});

export default router;
