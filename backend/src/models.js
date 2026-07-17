import mongoose from 'mongoose';

// ── User ────────────────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  googleId: { type: String, unique: true, sparse: true },
  email: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  avatar: String,
  createdAt: { type: Date, default: Date.now },
  lastNudge: { type: String }, // Last AI nudge message
  lastNudgeAt: Date,
  focusOrbs: { type: Number, default: 0 }, // Track user's total Focus Orbs (rewards)
});

// ── Room ────────────────────────────────────────────────────────────────────
const roomSchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, unique: true, required: true },
  description: String,
  ambientSound: {
    type: String,
    enum: ['none', 'rain', 'cafe', 'forest', 'lofi', 'binaural', 'brown-noise', 'cyberpunk-rain', 'space-nebula'],
    default: 'none',
  },
  isPrivate: { type: Boolean, default: false },
  isCustom: { type: Boolean, default: false }, // True if created manually by a user (unlimited capacity)
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
});

// ── Session (completed focus block) ─────────────────────────────────────────
const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  roomSlug: String,
  task: { type: String, required: true },
  durationMinutes: { type: Number, required: true },
  completedAt: { type: Date, default: Date.now },
  nudge: String, // AI-generated nudge for this session
  uninterrupted: { type: Boolean, default: true }, // Whether the session ran without pause/reset
  orbsEarned: { type: Number, default: 0 }, // Focus Orbs awarded for this session
});

// Index for analytics aggregations
sessionSchema.index({ userId: 1, completedAt: -1 });
sessionSchema.index({ userId: 1, completedAt: 1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Room = mongoose.models.Room || mongoose.model('Room', roomSchema);
export const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
