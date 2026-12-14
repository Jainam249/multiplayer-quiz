/**
 * Pure scoring and streak multiplier functions
 */

const calculateBasePoints = (timeTaken) => {
  // Speed scoring formula: max 200 points, decays down to 10 points at 10 seconds
  const clampedTime = Math.max(0, Math.min(10, timeTaken));
  return Math.max(10, Math.round(200 - (clampedTime * 19)));
};

const calculateStreakMultiplier = (streak) => {
  // Streak multiplier: +10% per consecutive correct answer, capped at 2.0x max
  const validStreak = Math.max(0, streak || 0);
  return Math.min(2.0, 1 + (validStreak * 0.1));
};

const calculatePoints = (timeTaken, streak) => {
  const basePoints = calculateBasePoints(timeTaken);
  const multiplier = calculateStreakMultiplier(streak);
  return Math.round(basePoints * multiplier);
};

module.exports = {
  calculateBasePoints,
  calculateStreakMultiplier,
  calculatePoints
};
