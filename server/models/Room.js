const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  profilePhoto: {
    type: String
  },
  score: {
    type: Number,
    default: 0
  }
});

const roomSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true
  },
  hostId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  quizId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quiz',
    required: true
  },
  players: [playerSchema],
  currentQuestionIndex: {
    type: Number,
    default: -1 // -1 means waiting to start
  },
  status: {
    type: String,
    enum: ['waiting', 'live', 'finished'],
    default: 'waiting'
  },
  gameMode: {
    type: String,
    enum: ['standard', 'battle_royale'],
    default: 'standard'
  },
  // No TTL field — cleanup is handled by a scheduled job in db.js that
  // respects room status (never deletes live rooms).
  // Waiting rooms idle > 1h and finished rooms > 24h are pruned periodically.
}, { timestamps: true });

module.exports = mongoose.model('Room', roomSchema);
