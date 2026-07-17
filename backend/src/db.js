import mongoose from 'mongoose';

export async function connectDB() {
  // Disable command buffering so queries fail fast if DB is disconnected
  mongoose.set('bufferCommands', false);

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('⚠️  MONGODB_URI not set — skipping DB connection (some features disabled)');
    return;
  }
  try {
    await mongoose.connect(uri);
    console.log('✅ MongoDB connected');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1);
  }
}
