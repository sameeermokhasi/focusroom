import express from 'express';
import { Room } from '../models.js';
import { requireAuth } from '../middleware/auth.js';
import { getRoomPresence } from '../redis.js';

const router = express.Router();

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// List public rooms
router.get('/', async (req, res) => {
  try {
    const rooms = await Room.find({ isPrivate: false }).sort({ createdAt: -1 }).limit(20);
    // Attach live presence counts
    const withPresence = await Promise.all(
      rooms.map(async (room) => {
        let activeCount = 0;
        try {
          const presence = await getRoomPresence(room.slug);
          activeCount = presence.length;
        } catch (err) {
          // Redis not configured
        }
        return { ...room.toObject(), activeCount };
      })
    );
    res.json(withPresence);
  } catch (err) {
    // If DB not connected, return default rooms
    res.json(DEFAULT_ROOMS);
  }
});

// Search active study topics and rooms
router.get('/search', async (req, res) => {
  const query = (req.query.q || '').toLowerCase().trim();
  if (!query) return res.json({ rooms: [], activeMatches: [] });

  try {
    // 1. Search database rooms (only non-private ones)
    let dbRooms = [];
    try {
      dbRooms = await Room.find({
        isPrivate: false,
        $or: [
          { name: { $regex: query, $options: 'i' } },
          { description: { $regex: query, $options: 'i' } }
        ]
      }).limit(5);
    } catch {
      // DB not connected
    }

    // 2. Search default rooms
    const matchingDefaults = DEFAULT_ROOMS.filter(r =>
      r.name.toLowerCase().includes(query) ||
      r.description.toLowerCase().includes(query)
    );

    // Merge default and DB rooms (avoid duplicates)
    const roomMap = new Map();
    [...matchingDefaults, ...dbRooms].forEach(r => {
      const slug = r.slug || r.toObject?.().slug;
      if (slug) roomMap.set(slug, r.toObject ? r.toObject() : r);
    });

    // 3. Search active user tasks in Socket.io memory fallback
    const activeMatches = [];
    try {
      const { memPresence } = await import('../socket/index.js');
      // Scan all rooms in memory
      for (const [roomSlug, usersMap] of memPresence.entries()) {
        for (const [userId, userPresence] of usersMap.entries()) {
          const task = (userPresence.task || '').toLowerCase();
          if (task.includes(query)) {
            // Found a user studying this topic!
            activeMatches.push({
              userId: userPresence.userId,
              userName: userPresence.name,
              userAvatar: userPresence.avatar,
              task: userPresence.task,
              roomSlug,
              roomName: roomMap.get(roomSlug)?.name || roomSlug,
            });
          }
        }
      }
    } catch (err) {
      // Ignore socket presence errors
    }

    res.json({
      rooms: Array.from(roomMap.values()),
      activeMatches: activeMatches.slice(0, 10),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single room by slug
router.get('/:slug', async (req, res) => {
  try {
    const room = await Room.findOne({ slug: req.params.slug });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    let presence = [];
    try {
      presence = await getRoomPresence(room.slug);
    } catch (err) {
      // Redis not configured
    }
    res.json({ ...room.toObject(), presence });
  } catch {
    const room = DEFAULT_ROOMS.find(r => r.slug === req.params.slug);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json({ ...room, presence: [] });
  }
});

// Create room
router.post('/', requireAuth, async (req, res) => {
  const { name, description, ambientSound, isPrivate } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  const slug = slugify(name) + '-' + Math.random().toString(36).slice(2, 6);
  try {
    const room = await Room.create({
      name, slug, description, ambientSound, isPrivate,
      isCustom: true,
      createdBy: req.user.id,
    });
    res.status(201).json(room);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Seed default rooms on first run
const DEFAULT_ROOMS = [
  { _id: 'default-1', slug: 'deep-work', name: 'Deep Work', description: 'Long uninterrupted focus blocks', ambientSound: 'none', activeCount: 0 },
  { _id: 'default-2', slug: 'morning-grind', name: 'Morning Grind', description: 'Early risers getting it done', ambientSound: 'cafe', activeCount: 0 },
  { _id: 'default-3', slug: 'study-hall', name: 'Study Hall', description: 'Students and learners welcome', ambientSound: 'rain', activeCount: 0 },
  { _id: 'default-4', slug: 'creative-flow', name: 'Creative Flow', description: 'Writers, designers, makers', ambientSound: 'lofi', activeCount: 0 },
];

export { DEFAULT_ROOMS };
export default router;
