const Match = require('../models/Match');

const calculatePlacements = (sortedLeaderboard = [], winnerId = null) => {
  return sortedLeaderboard.map((player, index) => {
    const isWinner = player.userId === winnerId;
    return {
      user: player.userId,
      name: player.name,
      score: player.score,
      placement: index + 1,
      isWinner
    };
  });
};

const recordMatchHistory = async ({ roomCode, gameMode, quizTitle, playersWithPlacements }) => {
  const match = new Match({
    roomCode,
    gameMode,
    quizTitle: quizTitle || 'Mashup Quiz',
    players: playersWithPlacements
  });
  return await match.save();
};

module.exports = {
  calculatePlacements,
  recordMatchHistory
};
