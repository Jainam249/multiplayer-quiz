const mongoose = require('mongoose');
const User = require('./models/User');

mongoose.connect('mongodb://127.0.0.1:27017/multiplayer-quiz').then(async () => {
  await User.updateMany({}, { 
    $set: { achievements: [], gamesWon: 0, gamesPlayed: 0, xp: 0, level: 1, longestStreak: 0, totalScore: 0 } 
  });
  await User.updateMany({}, { $unset: { fastestAnswer: "" } });
  console.log('Reset all stats');
  process.exit();
}).catch(e => console.error(e));
