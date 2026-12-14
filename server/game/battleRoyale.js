/**
 * Battle Royale game rules, survivor resolution, and deterministic ranking
 */

const applyLifeDeduction = (player) => {
  if (player.lives !== null && player.lives !== undefined) {
    player.lives -= 1;
    if (player.lives <= 0) {
      player.isEliminated = true;
    }
  }
  return player;
};

const getActiveSurvivors = (players = []) => {
  return players.filter(p => !p.isEliminated);
};

const shouldTerminateEarly = (players = []) => {
  return getActiveSurvivors(players).length <= 1;
};

/**
 * Deterministic Battle Royale ranking:
 * 1. Active survivors (not eliminated) strictly rank above eliminated players
 * 2. Among survivors (or among eliminated): Highest score wins
 * 3. Equal score among survivors: Most lives remaining wins
 * 4. Equal score & lives: Fastest recorded answer time wins
 * 5. Deterministic tie-breaker: Stable user ID comparison
 */
const sortBattleRoyalePlayers = (players = []) => {
  return [...players].sort((a, b) => {
    // 1. Survivors rank above eliminated players
    if (!a.isEliminated && b.isEliminated) return -1;
    if (a.isEliminated && !b.isEliminated) return 1;

    // 2. Higher score first
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;

    // 3. For survivors: more lives remaining first
    if (!a.isEliminated && !b.isEliminated) {
      const livesDiff = (b.lives || 0) - (a.lives || 0);
      if (livesDiff !== 0) return livesDiff;
    }

    // 4. Fastest recorded answer time (lower is faster)
    const timeA = a.fastestAnswerTime !== undefined && a.fastestAnswerTime !== null ? a.fastestAnswerTime : 99;
    const timeB = b.fastestAnswerTime !== undefined && b.fastestAnswerTime !== null ? b.fastestAnswerTime : 99;
    if (timeA !== timeB) return timeA - timeB;

    // 5. Stable identifier tie-breaker
    return String(a.userId).localeCompare(String(b.userId));
  });
};

/**
 * Standard mode ranking:
 * 1. Highest score
 * 2. Fastest answer time
 * 3. Stable user ID comparison
 */
const sortStandardPlayers = (players = []) => {
  return [...players].sort((a, b) => {
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;

    const timeA = a.fastestAnswerTime !== undefined && a.fastestAnswerTime !== null ? a.fastestAnswerTime : 99;
    const timeB = b.fastestAnswerTime !== undefined && b.fastestAnswerTime !== null ? b.fastestAnswerTime : 99;
    if (timeA !== timeB) return timeA - timeB;

    return String(a.userId).localeCompare(String(b.userId));
  });
};

const sortLeaderboard = (gameMode, players = []) => {
  if (gameMode === 'battle_royale') {
    return sortBattleRoyalePlayers(players);
  }
  return sortStandardPlayers(players);
};

const determineWinner = (gameMode, players = []) => {
  if (!players || players.length === 0) return null;

  if (gameMode === 'battle_royale') {
    const sorted = sortBattleRoyalePlayers(players);
    return sorted[0] ? sorted[0].userId : null;
  }

  // Standard mode: highest scorer wins (must be > 0)
  const sorted = sortStandardPlayers(players);
  if (sorted[0] && sorted[0].score > 0) {
    return sorted[0].userId;
  }
  return null;
};

module.exports = {
  applyLifeDeduction,
  getActiveSurvivors,
  shouldTerminateEarly,
  sortBattleRoyalePlayers,
  sortStandardPlayers,
  sortLeaderboard,
  determineWinner
};
