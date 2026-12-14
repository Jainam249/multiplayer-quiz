const mongoose = require('mongoose');

const matchSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true
  },
  gameMode: {
    type: String,
    enum: ['standard', 'battle_royale'],
    required: true
  },
  quizTitle: {
    type: String,
    required: true
  },
  players: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    name: {
      type: String,
      required: true
    },
    score: {
      type: Number,
      required: true
    },
    placement: {
      type: Number,
      required: true
    },
    isWinner: {
      type: Boolean,
      default: false
    }
  }],
  playedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Match', matchSchema);
