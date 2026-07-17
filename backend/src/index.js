import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import { connectDB } from './db.js';
import { initSocket } from './socket/index.js';
import authRouter from './routes/auth.js';
import roomsRouter from './routes/rooms.js';
import sessionsRouter from './routes/sessions.js';
import analyticsRouter from './routes/analytics.js';

const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());

// Health check
app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

// Routes
app.use('/auth', authRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/analytics', analyticsRouter);

// Socket.io
initSocket(httpServer);

// Start
const PORT = process.env.PORT || 3001;
connectDB().then(() => {
  httpServer.listen(PORT, () => {
    console.log(`🚀 FocusRoom backend running on :${PORT}`);
  });
});
