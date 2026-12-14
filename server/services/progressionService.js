const User = require('../models/User');

const calculateMatchXP = ({ placementIndex, score, isWinner, gameMode, isEliminated }) => {
  const placementXP = placementIndex === 0 ? 100 : placementIndex === 1 ? 50 : placementIndex === 2 ? 25 : 0;
  const scoreXP = Math.floor((score || 0) / 10);
  let xpEarned = 50 + placementXP + scoreXP; // 50 base match XP

  if (gameMode === 'battle_royale' && isWinner && !isEliminated) {
    xpEarned += 200; // Survivor victory bonus (only if actually survived)
  }

  return xpEarned;
};

const calculateLevel = (xp) => {
  return Math.floor(Math.sqrt((xp || 0) / 100)) + 1;
};

const evaluateAchievements = (user, player, { isWinner, gameMode }) => {
  const newAchievements = [];
  const checkAchievement = (id) => {
    if (!user.achievements.includes(id)) {
      user.achievements.push(id);
      newAchievements.push(id);
    }
  };

  if (user.gamesPlayed >= 1) checkAchievement('FIRST_GAME');
  if (user.gamesPlayed >= 10) checkAchievement('VETERAN');
  if (user.gamesWon >= 1) checkAchievement('FIRST_WIN');
  if (user.gamesWon >= 5) checkAchievement('CHAMPION');
  if ((player.highestStreak || 0) >= 5) checkAchievement('STREAK_MASTER');
  if ((player.fastestAnswerTime || 99) <= 2) checkAchievement('SPEED_DEMON');
  if (player.isFlawless && (player.score || 0) > 0) checkAchievement('FLAWLESS');
  if ((player.score || 0) >= 1000) checkAchievement('HIGH_ROLLER');
  if (gameMode === 'battle_royale' && isWinner && !player.isEliminated) checkAchievement('SURVIVOR');

  return newAchievements;
};

const recordPlayerProgression = async (player, { placementIndex, isWinner, gameMode }) => {
  const user = await User.findById(player.userId);
  if (!user) return null;

  const xpEarned = calculateMatchXP({
    placementIndex,
    score: player.score,
    isWinner,
    gameMode,
    isEliminated: player.isEliminated
  });

  user.xp = (user.xp || 0) + xpEarned;
  const newLevel = calculateLevel(user.xp);
  const levelUp = newLevel > (user.level || 1);
  if (levelUp) user.level = newLevel;

  if ((player.highestStreak || 0) > (user.longestStreak || 0)) {
    user.longestStreak = player.highestStreak;
  }
  if (player.fastestAnswerTime < 99) {
    if (user.fastestAnswer === null || player.fastestAnswerTime < user.fastestAnswer) {
      user.fastestAnswer = player.fastestAnswerTime;
    }
  }

  user.gamesPlayed += 1;
  if ((player.score || 0) > (user.highestScore || 0)) {
    user.highestScore = player.score;
  }
  if (isWinner) {
    user.gamesWon += 1;
  }

  const newAchievements = evaluateAchievements(user, player, { isWinner, gameMode });
  await user.save();

  return {
    userId: player.userId,
    name: player.name,
    profilePhoto: player.profilePhoto,
    score: player.score,
    lives: player.lives,
    isEliminated: player.isEliminated,
    xpEarned,
    levelUp,
    newLevel: user.level,
    newAchievements
  };
};

module.exports = {
  calculateMatchXP,
  calculateLevel,
  evaluateAchievements,
  recordPlayerProgression
};
