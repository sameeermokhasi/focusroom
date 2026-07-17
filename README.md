# FocusRoom 🎯

Real-time accountability rooms for deep work. Body doubling with zero friction.

## Stack

| Layer | Tech | Hosting |
|-------|------|---------|
| Frontend | React 18 + Vite + TailwindCSS | Vercel (free) |
| Real-time | Socket.io | Render (free) |
| Presence | Upstash Redis TTL keys | Upstash (free 10K/day) |
| Backend | Node.js 22 + Express | Render (free) |
| Database | MongoDB Atlas | Atlas (free 512MB) |
| AI Nudge | Claude API (claude-sonnet-4-6) | Anthropic (free dev tier) |
| Auth | Google OAuth + JWT | — |

## Local Setup

### 1. Clone and install
```bash
git clone <your-repo>
cd focusroom
npm install
```

### 2. Configure backend
```bash
cd backend
cp .env.example .env
# Fill in your values (see below)
```

### 3. Configure frontend
```bash
cd frontend
cp .env.example .env
# VITE_API_URL defaults to http://localhost:3001
```

### 4. Run both servers
```bash
# From project root
npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:3001  

> **Dev login**: On the landing page, click "Or use dev login" — no Google OAuth needed for local development.

---

## Environment Variables

### Backend (`backend/.env`)

```env
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# Required for JWT signing
JWT_SECRET=generate-with-openssl-rand-base64-32

# Google OAuth — get from console.cloud.google.com
# Create OAuth 2.0 credentials, add http://localhost:3001/auth/google/callback
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback

# MongoDB Atlas — create free cluster at mongodb.com/atlas
MONGODB_URI=mongodb+srv://...

# Upstash Redis — create free database at upstash.com
UPSTASH_REDIS_URL=rediss://...

# Anthropic — get key at console.anthropic.com
ANTHROPIC_API_KEY=sk-ant-...
```

> **All services are optional for local dev.** Without MongoDB, rooms use defaults and sessions aren't persisted. Without Redis, presence uses in-memory state (works for single-instance dev). Without the Claude API, AI nudges are skipped silently.

---

## Architecture

```
Frontend (React)
    │
    ├── REST  →  Express routes (auth, rooms, sessions, analytics)
    └── WS    →  Socket.io (presence, timer sync)
                    │
                    ├── Upstash Redis  (presence TTL keys, pub/sub)
                    └── MongoDB Atlas  (users, sessions, streaks)
                              │
                              └── Claude API  (AI nudge, fire-and-forget)
```

### Real-time presence flow

1. Client connects via WebSocket with JWT
2. `room:join` event → server writes `presence:{room}:{userId}` key in Redis with 15s TTL
3. Client heartbeat every 12s refreshes the TTL (`EXPIRE` command)
4. If client drops without `room:leave`, Redis auto-expires the key in ≤15s
5. Server broadcasts updated presence to all room members on every change

### AI nudge flow

1. User completes a timer → `timer:complete` socket event
2. Frontend POSTs to `/api/sessions` with task + duration
3. Backend saves session, then **fire-and-forget** calls Claude API
4. Claude receives: task, duration, last 10 sessions, this-week minutes
5. Returns 1-2 sentence contextual nudge
6. Nudge stored on Session doc + User.lastNudge for quick access
7. Next time user opens Lobby, nudge appears in the banner

### MongoDB aggregation (analytics)

The `/api/analytics/me` endpoint uses three aggregation pipelines:
- **Daily minutes**: `$group` by year/month/day → `$sum` durationMinutes
- **Weekly stats**: single `$group` over last 7 days for totals + average
- **Streak**: groups all session days, walks backward from today counting consecutive days

---

## Deployment

### Vercel (Frontend)

```bash
cd frontend
npx vercel --prod
# Set env: VITE_API_URL=https://your-backend.onrender.com
```

### Render (Backend)

1. Connect your GitHub repo
2. Set build command: `npm install`
3. Set start command: `node src/index.js`
4. Add all env vars from `backend/.env.example`
5. Enable "Auto-deploy on push"

> Render free tier spins down after 15min inactivity. Add a health check ping from your frontend or UptimeRobot to keep it alive.

---

## Project Structure

```
focusroom/
├── backend/
│   ├── src/
│   │   ├── index.js          # Express + HTTP server entry
│   │   ├── db.js             # MongoDB connection
│   │   ├── redis.js          # Upstash Redis + presence helpers
│   │   ├── models.js         # Mongoose: User, Room, Session
│   │   ├── middleware/
│   │   │   └── auth.js       # JWT verify + sign
│   │   ├── routes/
│   │   │   ├── auth.js       # Google OAuth + dev login
│   │   │   ├── rooms.js      # CRUD + presence counts
│   │   │   ├── sessions.js   # Save sessions + nudge trigger
│   │   │   └── analytics.js  # Aggregation pipeline
│   │   ├── socket/
│   │   │   └── index.js      # Socket.io: join, timer, presence, heartbeat
│   │   └── services/
│   │       └── claude.js     # AI nudge generation
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── main.jsx           # React entry + router
    │   ├── lib/
    │   │   ├── auth.jsx       # AuthContext + useApi hook
    │   │   └── socket.js      # useRoom hook (Socket.io)
    │   ├── hooks/
    │   │   └── useTimer.js    # Timer state machine
    │   ├── components/
    │   │   ├── TimerRing.jsx  # SVG countdown ring
    │   │   ├── PresenceCard.jsx
    │   │   ├── AmbientPlayer.jsx
    │   │   └── ProtectedRoute.jsx
    │   └── pages/
    │       ├── Landing.jsx    # Marketing + login
    │       ├── AuthCallback.jsx
    │       ├── Lobby.jsx      # Room list
    │       ├── Room.jsx       # Core experience
    │       └── Analytics.jsx  # Stats + charts
    └── .env.example
```

## Build order (recommended)

1. ✅ Auth + dev login
2. ✅ Basic room list + room page shell
3. ✅ Socket.io connection + presence
4. ✅ Timer (local state first, then sync)
5. ✅ Redis presence TTL + heartbeat
6. ✅ Session saving + MongoDB
7. ✅ Claude AI nudge
8. ✅ Analytics aggregation + charts
9. ⬜ Notifications / PWA install prompt
10. ⬜ Room invite links + private rooms
