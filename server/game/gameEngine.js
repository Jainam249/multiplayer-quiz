const crypto = require('crypto');
const { calculatePoints } = require('./scoring');
const { applyLifeDeduction } = require('./battleRoyale');

/**
 * Fisher-Yates shuffle using cryptographically secure random integers
 */
const shuffleQuestions = (questions = []) => {
  const cloned = questions.map(q => ({
    _id: q._id ? q._id.toString() : q.id,
    question: q.question,
    type: q.type || 'MULTIPLE_CHOICE',
    options: q.options ? [...q.options] : [],
    correctAnswer: q.correctAnswer
  }));

  for (let i = cloned.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }

  return cloned;
};

/**
 * Prepares session quiz structure and limits question count based on mode.
 * Explicitly supports shorter games while rejecting empty/missing quizzes,
 * and allows callers to enforce mode-specific minimums.
 */
const prepareQuizSession = (quiz, gameMode = 'standard', options = {}) => {
  if (!quiz) {
    throw new Error('A valid quiz is required to prepare a quiz session.');
  }

  const rawQuiz = quiz.toObject ? quiz.toObject() : quiz;
  const questions = rawQuiz.questions || [];

  if (questions.length === 0) {
    throw new Error('Quiz must contain at least 1 question to prepare a session.');
  }

  const maxQuestions = gameMode === 'battle_royale' ? 15 : 5;
  const minRequired = options.minQuestions || (options.enforceMinimum ? maxQuestions : 1);

  if (questions.length < minRequired) {
    throw new Error(
      `Quiz has ${questions.length} question(s), but ${gameMode === 'battle_royale' ? 'Battle Royale' : 'Standard'} mode requires at least ${minRequired}.`
    );
  }

  const shuffled = shuffleQuestions(questions);
  const selectedQuestions = shuffled.slice(0, maxQuestions);

  return {
    _id: rawQuiz._id ? rawQuiz._id.toString() : rawQuiz.id,
    title: rawQuiz.title,
    category: rawQuiz.category,
    difficulty: rawQuiz.difficulty,
    questions: selectedQuestions,
    totalQuestions: selectedQuestions.length,
    maxQuestions,
    isShortGame: selectedQuestions.length < maxQuestions
  };
};

/**
 * Initializes player in-memory match stats
 */
const initPlayerState = (p, gameMode) => ({
  userId: p.userId.toString(),
  name: p.name,
  profilePhoto: p.profilePhoto,
  score: 0,
  streak: 0,
  highestStreak: 0,
  fastestAnswerTime: 99,
  lastPoints: 0,
  lastAnswerCorrect: null,
  lastAnswer: null,
  isFlawless: true,
  lives: gameMode === 'battle_royale' ? 3 : null,
  isEliminated: false
});

/**
 * Evaluates submitted answer and applies score / survival updates
 */
const evaluateAnswer = ({ answer, correctAnswer, timeTaken, player, gameMode }) => {
  player.lastAnswer = answer;

  const normalizedAnswer = String(answer).trim().toLowerCase();
  const normalizedCorrect = String(correctAnswer).trim().toLowerCase();

  if (normalizedAnswer === normalizedCorrect && answer !== '') {
    player.lastAnswerCorrect = true;
    player.streak += 1;

    if (player.streak > player.highestStreak) {
      player.highestStreak = player.streak;
    }
    if (timeTaken < player.fastestAnswerTime) {
      player.fastestAnswerTime = timeTaken;
    }

    player.lastPoints = calculatePoints(timeTaken, player.streak);
    player.score += player.lastPoints;
  } else {
    player.lastAnswerCorrect = false;
    player.streak = 0;
    player.lastPoints = 0;
    player.isFlawless = false;

    if (gameMode === 'battle_royale') {
      applyLifeDeduction(player);
    }
  }

  return player;
};

/**
 * Marks player as unanswered upon round timeout
 */
const handleUnansweredPlayer = (player, gameMode) => {
  if (player.lastAnswer === null && !player.isEliminated) {
    player.lastAnswer = '';
    player.lastAnswerCorrect = false;
    player.streak = 0;
    player.lastPoints = 0;
    player.isFlawless = false;

    if (gameMode === 'battle_royale') {
      applyLifeDeduction(player);
    }
  }
  return player;
};

/**
 * Processes an incoming answer submission against roomState.
 * Returns an object { success, shouldTriggerReveal, player, answersReceived, targetAnswers, reason }
 */
const processAnswerSubmission = ({ roomState, userId, answer, timeTaken }) => {
  if (!roomState || roomState.isTransitioning) {
    return { success: false, reason: 'INVALID_PHASE' };
  }

  const currentQuestion = roomState.quiz?.questions?.[roomState.currentQuestionIndex - 1];
  if (!currentQuestion) {
    return { success: false, reason: 'NO_QUESTION' };
  }

  const player = roomState.players.find(p => p.userId === userId);
  if (!player || player.lastAnswer !== null || player.isEliminated) {
    return { success: false, reason: 'ALREADY_SUBMITTED_OR_ELIMINATED' };
  }

  evaluateAnswer({
    answer,
    correctAnswer: currentQuestion.correctAnswer,
    timeTaken: timeTaken !== undefined ? timeTaken : 10,
    player,
    gameMode: roomState.gameMode
  });

  roomState.answersReceived += 1;

  const targetAnswers = roomState.players.filter(p => !p.isEliminated).length;
  const shouldTriggerReveal = roomState.answersReceived >= targetAnswers;

  return {
    success: true,
    shouldTriggerReveal,
    player,
    answersReceived: roomState.answersReceived,
    targetAnswers
  };
};

module.exports = {
  shuffleQuestions,
  prepareQuizSession,
  initPlayerState,
  evaluateAnswer,
  handleUnansweredPlayer,
  processAnswerSubmission
};
