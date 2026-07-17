import 'dotenv/config';
import mongoose from 'mongoose';
import { User, Room, Session } from './src/models.js';

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/focusroom';
  console.log(`Connecting to MongoDB at: ${uri}...`);

  try {
    await mongoose.connect(uri);
    console.log('✅ Connected successfully!\n');

    // 1. Users
    const userCount = await User.countDocuments();
    const users = await User.find().limit(10);
    console.log(`=== USERS (${userCount} total) ===`);
    if (users.length === 0) {
      console.log('No users found.');
    } else {
      users.forEach((u, i) => {
        console.log(`${i + 1}. Name: ${u.name} | Email: ${u.email} | Orbs: ${u.focusOrbs || 0}`);
      });
    }
    console.log('\n');

    // 2. Rooms
    const roomCount = await Room.countDocuments();
    const rooms = await Room.find().limit(10);
    console.log(`=== ROOMS (${roomCount} total) ===`);
    if (rooms.length === 0) {
      console.log('No rooms found.');
    } else {
      rooms.forEach((r, i) => {
        console.log(`${i + 1}. Name: ${r.name} | Slug: ${r.slug} | Sound: ${r.ambientSound}`);
      });
    }
    console.log('\n');

    // 3. Sessions
    const sessionCount = await Session.countDocuments();
    const sessions = await Session.find().populate('userId').limit(10);
    console.log(`=== SESSIONS (${sessionCount} total) ===`);
    if (sessions.length === 0) {
      console.log('No sessions found.');
    } else {
      sessions.forEach((s, i) => {
        const userName = s.userId ? s.userId.name : 'Unknown User';
        console.log(`${i + 1}. User: ${userName} | Task: "${s.task}" | Duration: ${s.durationMinutes}m | Orbs: ${s.orbsEarned}`);
      });
    }
    console.log('\n');

  } catch (err) {
    console.error('❌ Connection or query error:', err.message);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from database.');
  }
}

main();
