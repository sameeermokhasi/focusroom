import express from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { User } from '../models.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = express.Router();

// Configure Google OAuth if credentials are present
if (process.env.GOOGLE_CLIENT_ID) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3001/auth/google/callback',
  }, async (_accessToken, _refreshToken, profile, done) => {
    try {
      let user = await User.findOne({ googleId: profile.id });
      if (!user) {
        user = await User.create({
          googleId: profile.id,
          email: profile.emails[0].value,
          name: profile.displayName,
          avatar: profile.photos?.[0]?.value,
        });
      }
      done(null, user);
    } catch (err) {
      done(err);
    }
  }));
}

// Google OAuth flow
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${process.env.FRONTEND_URL}/?error=auth` }),
  (req, res) => {
    const token = signToken(req.user);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/auth/callback?token=${token}`);
  }
);

// ── Quick Anonymous Login ──────────────────────────────────────────────────
router.post('/dev-login', async (req, res) => {
  const { name = 'Anonymous User' } = req.body;
  const nameSlug = name.toLowerCase().trim().replace(/[^a-z0-9]/g, '.');
  const email = `${nameSlug || 'user'}.${Math.floor(1000 + Math.random() * 9000)}@focusroom.local`;

  let user;
  try {
    user = await User.create({ email, name });
  } catch (err) {
    // DB not connected fallback
    const fakeUser = { _id: `anon-${Date.now()}`, email, name, avatar: null };
    return res.json({ token: signToken(fakeUser), user: fakeUser });
  }
  res.json({ token: signToken(user), user });
});

// Get current user
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-__v');
    res.json(user || req.user);
  } catch {
    res.json(req.user);
  }
});

export default router;
