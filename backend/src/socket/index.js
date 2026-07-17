import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import {
  setPresence,
  refreshPresence,
  removePresence,
  getRoomPresence,
  PRESENCE_TTL,
} from '../redis.js';

// In-memory fallback when Redis isn't available
export const memPresence = new Map(); // roomId -> Map(userId -> data)

function getMemRoom(roomId) {
  if (!memPresence.has(roomId)) memPresence.set(roomId, new Map());
  return memPresence.get(roomId);
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // Auth middleware — verify JWT on connect
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('No token'));
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    let currentRoom = null;
    let heartbeatInterval = null;

    console.log(`🔌 Connected: ${user.name} (${socket.id})`);

    // ── Join room ────────────────────────────────────────────────────────────
    socket.on('room:join', async ({ roomSlug, task = '' }) => {
      // Leave previous room if any
      if (currentRoom) await leaveRoom(socket, currentRoom, user, io);

      // Check capacity limit of 10 for non-custom/public rooms
      let isCustom = false;
      let isPrivate = false;
      try {
        const { Room: DbRoom } = await import('../models.js');
        const dbRoom = await DbRoom.findOne({ slug: roomSlug });
        if (dbRoom) {
          isCustom = dbRoom.isCustom;
          isPrivate = dbRoom.isPrivate;
        }
      } catch {
        const isDefault = roomSlug === 'deep-work' || roomSlug === 'morning-grind' || roomSlug === 'study-hall' || roomSlug === 'creative-flow';
        isCustom = !isDefault;
      }

      const activePresence = await getPresence(roomSlug);
      if (!isCustom && !isPrivate && activePresence.length >= 10) {
        socket.emit('room:error', { message: 'This public room is full (max 10 users). Create your own custom room to invite unlimited members!' });
        return;
      }

      currentRoom = roomSlug;
      await socket.join(roomSlug);

      let focusOrbs = 0;
      try {
        const { User: DbUser } = await import('../models.js');
        const dbUser = await DbUser.findById(user.id);
        if (dbUser) focusOrbs = dbUser.focusOrbs || 0;
      } catch {
        // DB not connected
      }

      const presenceData = {
        userId: user.id,
        name: user.name,
        avatar: user.avatar,
        task,
        status: 'idle', // idle | focusing | break
        joinedAt: Date.now(),
        focusMinutes: 0,
        focusOrbs,
      };

      // Store presence in Redis (with TTL) or memory
      try {
        await setPresence(roomSlug, user.id, presenceData);
      } catch {
        getMemRoom(roomSlug).set(user.id, presenceData);
      }

      // Heartbeat to refresh Redis TTL
      heartbeatInterval = setInterval(async () => {
        try {
          await refreshPresence(roomSlug, user.id);
        } catch {
          // Redis down — no-op, memory is fine
        }
      }, (PRESENCE_TTL - 3) * 1000);

      // Broadcast updated presence to room
      await broadcastPresence(io, roomSlug);

      socket.emit('room:joined', { roomSlug, presence: await getPresence(roomSlug) });
      console.log(`👥 ${user.name} joined room: ${roomSlug}`);
    });

    // ── Update task declaration ──────────────────────────────────────────────
    socket.on('room:update-task', async ({ task }) => {
      if (!currentRoom) return;
      await updatePresenceField(currentRoom, user.id, { task });
      await broadcastPresence(io, currentRoom);
    });

    // ── Timer events ─────────────────────────────────────────────────────────
    socket.on('timer:start', async ({ durationSeconds }) => {
      if (!currentRoom) return;
      await updatePresenceField(currentRoom, user.id, {
        status: 'focusing',
        timerEndsAt: Date.now() + durationSeconds * 1000,
      });
      await broadcastPresence(io, currentRoom);
    });

    socket.on('timer:pause', async () => {
      if (!currentRoom) return;
      await updatePresenceField(currentRoom, user.id, { status: 'idle', timerEndsAt: null });
      await broadcastPresence(io, currentRoom);
    });

    socket.on('timer:complete', async ({ durationMinutes, uninterrupted = true }) => {
      if (!currentRoom) return;

      let orbsEarned = 0;
      if (uninterrupted) {
        if (durationMinutes >= 60) orbsEarned = 4;
        else if (durationMinutes >= 45) orbsEarned = 3;
        else if (durationMinutes >= 25) orbsEarned = 2;
        else if (durationMinutes >= 15) orbsEarned = 1;
      }

      const current = await getPresenceUser(currentRoom, user.id);
      const newMinutes = (current?.focusMinutes || 0) + durationMinutes;
      const newOrbs = (current?.focusOrbs || 0) + orbsEarned;

      await updatePresenceField(currentRoom, user.id, {
        status: 'break',
        timerEndsAt: null,
        focusMinutes: newMinutes,
        focusOrbs: newOrbs,
      });
      // Notify entire room someone finished
      io.to(currentRoom).emit('room:session-completed', {
        userId: user.id,
        name: user.name,
        durationMinutes,
        focusMinutes: newMinutes,
        focusOrbs: newOrbs,
      });
      await broadcastPresence(io, currentRoom);
    });

    // ── WebRTC Signaling ─────────────────────────────────────────────────────
    socket.on('webrtc:signal', ({ targetId, signal }) => {
      io.to(targetId).emit('webrtc:signal', {
        senderId: socket.id,
        signal,
      });
    });

    socket.on('webrtc:initiate', ({ roomSlug }) => {
      socket.to(roomSlug).emit('webrtc:user-joined', {
        socketId: socket.id,
        userId: user.id,
        name: user.name,
      });
    });

    // ── Disconnect ───────────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      console.log(`🔌 Disconnected: ${user.name}`);
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (currentRoom) await leaveRoom(socket, currentRoom, user, io);
    });

    socket.on('room:leave', async () => {
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (currentRoom) {
        await leaveRoom(socket, currentRoom, user, io);
        currentRoom = null;
      }
    });
  });

  return io;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function leaveRoom(socket, roomSlug, user, io) {
  await socket.leave(roomSlug);
  try {
    await removePresence(roomSlug, user.id);
  } catch {
    getMemRoom(roomSlug).delete(user.id);
  }
  await broadcastPresence(io, roomSlug);
}

async function getPresence(roomSlug) {
  try {
    const redisPresence = await getRoomPresence(roomSlug);
    if (redisPresence.length > 0) return redisPresence;
  } catch { /* fall through */ }
  return Array.from(getMemRoom(roomSlug).values());
}

async function getPresenceUser(roomSlug, userId) {
  try {
    const all = await getRoomPresence(roomSlug);
    return all.find(p => p.userId === userId);
  } catch {
    return getMemRoom(roomSlug).get(userId);
  }
}

async function updatePresenceField(roomSlug, userId, fields) {
  try {
    const { setPresence: sp, getRoomPresence: grp } = await import('../redis.js');
    const all = await grp(roomSlug);
    const existing = all.find(p => p.userId === userId) || {};
    await sp(roomSlug, userId, { ...existing, ...fields });
  } catch {
    const room = getMemRoom(roomSlug);
    const existing = room.get(userId) || {};
    room.set(userId, { ...existing, ...fields });
  }
}

async function broadcastPresence(io, roomSlug) {
  const presence = await getPresence(roomSlug);
  io.to(roomSlug).emit('room:presence', { roomSlug, presence });
}
