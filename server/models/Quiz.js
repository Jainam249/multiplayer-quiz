const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'GUESS_NUMBER'],
    default: 'MULTIPLE_CHOICE',
  },
  question: {
    type: String,
    required: true,
  },
  options: [{
    type: String,
    required: true,
  }],
  correctAnswer: {
    type: String,
    required: true,
  },
});

const quizSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    required: true,
  },
  difficulty: {
    type: String,
    enum: ['Easy', 'Medium', 'Hard', 'Mixed'],
    default: 'Medium',
  },
  questions: [questionSchema],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  isGenerated: {
    type: Boolean,
    default: false,
  },
  expiresAt: {
    type: Date,
    default: null,
    index: { expires: 0 },
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Quiz', quizSchema);
