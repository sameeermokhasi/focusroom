import Redis from 'ioredis';

let redis = null;
let redisWarned = false;

export function getRedis() {
  if (!redis) {
    const url = process.env.UPSTASH_REDIS_URL;
    if (!url) {
      if (!redisWarned) {
        console.warn('⚠️  UPSTASH_REDIS_URL not set — presence features disabled (using local memory fallback)');
        redisWarned = true;
      }
      return null;
    }
    redis = new Redis(url, {
      tls: url.startsWith('rediss://') ? {} : undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 3,
    });
    redis.on('error', (err) => console.error('Redis error:', err.message));
  }
  return redis;
}

// Presence TTL: if a client doesn't heartbeat within 15s, they're auto-expired
export const PRESENCE_TTL = 15; // seconds

export async function setPresence(roomId, userId, data) {
  const r = getRedis();
  if (!r) throw new Error('Redis not configured');
  const key = `presence:${roomId}:${userId}`;
  await r.setex(key, PRESENCE_TTL, JSON.stringify(data));
}

export async function refreshPresence(roomId, userId) {
  const r = getRedis();
  if (!r) throw new Error('Redis not configured');
  const key = `presence:${roomId}:${userId}`;
  await r.expire(key, PRESENCE_TTL);
}

export async function removePresence(roomId, userId) {
  const r = getRedis();
  if (!r) throw new Error('Redis not configured');
  await r.del(`presence:${roomId}:${userId}`);
}

export async function getRoomPresence(roomId) {
  const r = getRedis();
  if (!r) throw new Error('Redis not configured');
  const keys = await r.keys(`presence:${roomId}:*`);
  if (!keys.length) return [];
  const values = await r.mget(...keys);
  return values
    .filter(Boolean)
    .map((v) => JSON.parse(v));
}
