const mongoose = require('mongoose');
const User = require('../models/User');
const Quiz = require('../models/Quiz');
const Room = require('../models/Room');
const Match = require('../models/Match');

const TEST_DB_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/multiplayer-quiz-test';

const connectTestDB = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(TEST_DB_URI);
  }
};

const clearTestDB = async () => {
  await User.deleteMany({});
  await Quiz.deleteMany({});
  await Room.deleteMany({});
  await Match.deleteMany({});
};

const closeTestDB = async () => {
  await clearTestDB();
  await mongoose.connection.close();
};

module.exports = {
  connectTestDB,
  clearTestDB,
  closeTestDB
};
