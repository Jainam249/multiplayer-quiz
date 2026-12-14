const mongoose = require('mongoose');
const Room = require('../models/Room');
const Quiz = require('../models/Quiz');

// Mark any rooms that were left in 'live' state (e.g. server crashed mid-game) as 'finished'.
// This runs once on startup so the periodic cleanup job can prune them normally.
const cleanupOrphanedRooms = async () => {
  try {
    const result = await Room.updateMany(
      { status: 'live' },
      { $set: { status: 'finished' } }
    );
    if (result.modifiedCount > 0) {
      console.log(`[Startup] Marked ${result.modifiedCount} orphaned live room(s) as finished.`);
    }
  } catch (error) {
    console.error('[Startup] Error cleaning up orphaned rooms:', error);
  }
};

// Prune stale rooms on a schedule:
//   - 'waiting' rooms with no activity for more than 1 hour  (updatedAt is touched on every meaningful save)
//   - 'finished' rooms older than 24 hours
//   - 'live' rooms are NEVER deleted here — they are only marked finished by cleanupOrphanedRooms on restart
const pruneStaleRooms = async () => {
  try {
    const now = new Date();

    // Waiting rooms idle for over 1 hour
    const waitingCutoff = new Date(now - 60 * 60 * 1000); // 1 hour ago
    const staleWaiting = await Room.find({
      status: 'waiting',
      updatedAt: { $lt: waitingCutoff }
    }).select('_id quizId');

    for (const room of staleWaiting) {
      // Clean up any auto-generated quiz attached to this room
      if (room.quizId) {
        const quiz = await Quiz.findById(room.quizId);
        if (quiz && quiz.isGenerated) {
          await Quiz.deleteOne({ _id: quiz._id });
        }
      }
      await Room.deleteOne({ _id: room._id });
    }

    // Finished rooms older than 24 hours
    const finishedCutoff = new Date(now - 24 * 60 * 60 * 1000); // 24 hours ago
    const staleFinished = await Room.deleteMany({
      status: 'finished',
      updatedAt: { $lt: finishedCutoff }
    });

    const pruned = staleWaiting.length + (staleFinished.deletedCount || 0);
    if (pruned > 0) {
      console.log(`[Cleanup] Pruned ${staleWaiting.length} idle waiting room(s) and ${staleFinished.deletedCount} old finished room(s).`);
    }
  } catch (error) {
    console.error('[Cleanup] Error during periodic room pruning:', error);
  }
};

// Start the periodic cleanup job (every 15 minutes)
const startRoomCleanupJob = () => {
  const INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
  setInterval(pruneStaleRooms, INTERVAL_MS);
  console.log('[Cleanup] Room cleanup job scheduled every 15 minutes.');
};

const connectDB = async () => {
  try {
    mongoose.connection.on('disconnected', () => {
      console.warn('[Database] MongoDB connection lost.');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('[Database] MongoDB reconnected.');
    });

    mongoose.connection.on('error', (err) => {
      console.error('[Database] MongoDB connection error:', err);
    });

    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    await cleanupOrphanedRooms();
    startRoomCleanupJob();
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;

