const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { connectTestDB, clearTestDB, closeTestDB } = require('./testHelper');
const { calculateBasePoints, calculateStreakMultiplier, calculatePoints } = require('../game/scoring');
const { applyLifeDeduction, getActiveSurvivors, shouldTerminateEarly, determineWinner } = require('../game/battleRoyale');
const { prepareQuizSession, evaluateAnswer, processAnswerSubmission } = require('../game/gameEngine');

before(async () => {
  await connectTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

after(async () => {
  await closeTestDB();
});

test('Game Engine Suite: Scoring & Streak Multipliers', async (t) => {
  await t.test('Calculates speed score decaying from 200 base points over 10s', async () => {
    assert.strictEqual(calculateBasePoints(0), 200);   // Instant answer = 200 pts
    assert.strictEqual(calculateBasePoints(5), 105);   // 5s answer = 105 pts
    assert.strictEqual(calculateBasePoints(10), 10);   // 10s answer = 10 pts
  });

  await t.test('Applies 10% per streak multiplier capped at 2.0x max', async () => {
    assert.strictEqual(calculateStreakMultiplier(1), 1.1);   // 1 streak = 1.1x
    assert.strictEqual(calculateStreakMultiplier(5), 1.5);   // 5 streak = 1.5x
    assert.strictEqual(calculateStreakMultiplier(10), 2.0);  // 10 streak = 2.0x (capped)
    assert.strictEqual(calculateStreakMultiplier(20), 2.0);  // 20 streak = 2.0x (capped)
  });
});

test('Game Engine Suite: Standard Match Round Progression', async (t) => {
  await t.test('Simulates round with Player A correct, Player B wrong, Player C timeout', async () => {
    const players = [
      { userId: 'u1', name: 'Player A', score: 0, streak: 0, lastPoints: 0, lastAnswerCorrect: null, lastAnswer: null, fastestAnswerTime: 99, highestStreak: 0, isFlawless: true },
      { userId: 'u2', name: 'Player B', score: 0, streak: 2, lastPoints: 0, lastAnswerCorrect: null, lastAnswer: null, fastestAnswerTime: 99, highestStreak: 2, isFlawless: true },
      { userId: 'u3', name: 'Player C', score: 0, streak: 1, lastPoints: 0, lastAnswerCorrect: null, lastAnswer: null, fastestAnswerTime: 99, highestStreak: 1, isFlawless: true }
    ];

    const currentQuestion = { question: 'What is 5x5?', correctAnswer: '25' };

    // Player A answers '25' in 2 seconds (correct)
    evaluateAnswer({
      answer: '25',
      correctAnswer: currentQuestion.correctAnswer,
      timeTaken: 2,
      player: players[0],
      gameMode: 'standard'
    });

    // Player B answers '30' in 3 seconds (wrong)
    evaluateAnswer({
      answer: '30',
      correctAnswer: currentQuestion.correctAnswer,
      timeTaken: 3,
      player: players[1],
      gameMode: 'standard'
    });

    // Player C times out (empty answer submitted)
    evaluateAnswer({
      answer: '',
      correctAnswer: currentQuestion.correctAnswer,
      timeTaken: 10,
      player: players[2],
      gameMode: 'standard'
    });

    // Verify Player A
    assert.strictEqual(players[0].lastAnswerCorrect, true);
    assert.strictEqual(players[0].streak, 1);
    assert.strictEqual(players[0].score, 178); // (200 - 38) * 1.1 = 162 * 1.1 = 178

    // Verify Player B & C reset
    assert.strictEqual(players[1].streak, 0);
    assert.strictEqual(players[1].score, 0);
    assert.strictEqual(players[2].streak, 0);
    assert.strictEqual(players[2].score, 0);
  });
});

test('Game Engine Suite: Battle Royale Elimination & Survival Rules', async (t) => {
  await t.test('Deducts 1 life on wrong answer/timeout and eliminates player at 0 lives', async () => {
    const players = [
      { userId: 'u1', name: 'Player A', lives: 3, isEliminated: false },
      { userId: 'u2', name: 'Player B', lives: 1, isEliminated: false },
      { userId: 'u3', name: 'Player C', lives: 3, isEliminated: false }
    ];

    applyLifeDeduction(players[1]);

    assert.strictEqual(players[1].lives, 0);
    assert.strictEqual(players[1].isEliminated, true);

    const activePlayers = getActiveSurvivors(players);
    assert.strictEqual(activePlayers.length, 2);
  });

  await t.test('Triggers Battle Royale early termination when 1 survivor remains', async () => {
    const players = [
      { userId: 'u1', name: 'Player A', lives: 2, isEliminated: false },
      { userId: 'u2', name: 'Player B', lives: 0, isEliminated: true },
      { userId: 'u3', name: 'Player C', lives: 0, isEliminated: true }
    ];

    const activePlayers = getActiveSurvivors(players);
    const isGameFinishedEarly = shouldTerminateEarly(players);

    assert.strictEqual(isGameFinishedEarly, true);
    assert.strictEqual(activePlayers[0].userId, 'u1'); // Player A is sole survivor
  });

  await t.test('Survivor wins Battle Royale even when eliminated player has higher score', async () => {
    const players = [
      { userId: 'u1', name: 'Player A', score: 900, isEliminated: true  },
      { userId: 'u2', name: 'Player B', score: 700, isEliminated: false }
    ];

    const winnerId = determineWinner('battle_royale', players);

    assert.strictEqual(winnerId, 'u2', 'Survivor (u2 / 700pts) must win over eliminated high-scorer (u1 / 900pts)');
    assert.notStrictEqual(winnerId, 'u1', 'Eliminated player must never be declared winner in Battle Royale');
  });

  await t.test('Multiple Battle Royale survivors: highest score among survivors wins', async () => {
    const players = [
      { userId: 'u1', name: 'Alice', score: 950, lives: 1, isEliminated: false },
      { userId: 'u2', name: 'Bob', score: 900, lives: 1, isEliminated: false },
      { userId: 'u3', name: 'Charlie', score: 1100, lives: 0, isEliminated: true }
    ];

    const winnerId = determineWinner('battle_royale', players);
    assert.strictEqual(winnerId, 'u1', 'Alice (950pts survivor) must win over Bob (900pts survivor) and Charlie (1100pts eliminated)');
  });

  await t.test('Multiple Battle Royale survivors with equal score: most lives remaining breaks tie', async () => {
    const players = [
      { userId: 'u1', name: 'Alice', score: 900, lives: 2, isEliminated: false },
      { userId: 'u2', name: 'Bob', score: 900, lives: 1, isEliminated: false }
    ];

    const winnerId = determineWinner('battle_royale', players);
    assert.strictEqual(winnerId, 'u1', 'Alice (2 lives) must win over Bob (1 life) when scores are equal');
  });

  await t.test('Multiple Battle Royale survivors with equal score and lives: fastest answer time breaks tie', async () => {
    const players = [
      { userId: 'u1', name: 'Alice', score: 900, lives: 2, fastestAnswerTime: 3.5, isEliminated: false },
      { userId: 'u2', name: 'Bob', score: 900, lives: 2, fastestAnswerTime: 1.8, isEliminated: false }
    ];

    const winnerId = determineWinner('battle_royale', players);
    assert.strictEqual(winnerId, 'u2', 'Bob (1.8s) must win over Alice (3.5s) when scores and lives are equal');
  });

  await t.test('All players eliminated in final round: highest score wins fallback', async () => {
    const players = [
      { userId: 'u1', name: 'Alice', score: 850, lives: 0, isEliminated: true },
      { userId: 'u2', name: 'Bob', score: 920, lives: 0, isEliminated: true }
    ];

    const winnerId = determineWinner('battle_royale', players);
    assert.strictEqual(winnerId, 'u2', 'Bob (920pts) wins fallback when all players are eliminated');
  });

  await t.test('Standard mode winner is determined by highest score, not survival', async () => {
    const players = [
      { userId: 'u1', name: 'Player A', score: 500 },
      { userId: 'u2', name: 'Player B', score: 900 }
    ];

    const winnerId = determineWinner('standard', players);

    assert.strictEqual(winnerId, 'u2', 'Highest scorer (u2 / 900pts) must win in Standard mode');
  });
});

test('Game Engine Suite: Simultaneous Answer Concurrency Handling', async (t) => {
  await t.test('Handles concurrent submissions through production engine without race condition or duplicate count', async () => {
    const roomState = {
      gameMode: 'standard',
      currentQuestionIndex: 1,
      answersReceived: 0,
      isTransitioning: false,
      quiz: {
        questions: [
          { question: 'What is 2+2?', correctAnswer: '4', options: ['2', '3', '4', '5'] }
        ]
      },
      players: [
        { userId: 'u1', name: 'Player A', score: 0, streak: 0, fastestAnswerTime: 99, highestStreak: 0, lastAnswer: null, isEliminated: false },
        { userId: 'u2', name: 'Player B', score: 0, streak: 0, fastestAnswerTime: 99, highestStreak: 0, lastAnswer: null, isEliminated: false },
        { userId: 'u3', name: 'Player C', score: 0, streak: 0, fastestAnswerTime: 99, highestStreak: 0, lastAnswer: null, isEliminated: false }
      ]
    };

    // Execute 3 concurrent answer submissions using production processAnswerSubmission
    const results = await Promise.all([
      Promise.resolve(processAnswerSubmission({ roomState, userId: 'u1', answer: '4', timeTaken: 2 })),
      Promise.resolve(processAnswerSubmission({ roomState, userId: 'u2', answer: '4', timeTaken: 4 })),
      Promise.resolve(processAnswerSubmission({ roomState, userId: 'u3', answer: '3', timeTaken: 5 }))
    ]);

    // All 3 submissions succeeded
    assert.strictEqual(results[0].success, true);
    assert.strictEqual(results[1].success, true);
    assert.strictEqual(results[2].success, true);

    // Total answers received is 3
    assert.strictEqual(roomState.answersReceived, 3);

    // Exactly one submission (the final one to reach target) triggered reveal
    const revealTriggers = results.filter(r => r.shouldTriggerReveal);
    assert.strictEqual(revealTriggers.length, 1);

    // Answers and scores recorded correctly
    assert.strictEqual(roomState.players[0].lastAnswer, '4');
    assert.strictEqual(roomState.players[0].lastAnswerCorrect, true);
    assert.strictEqual(roomState.players[0].score, 178); // (200 - 38) * 1.1

    assert.strictEqual(roomState.players[1].lastAnswer, '4');
    assert.strictEqual(roomState.players[1].lastAnswerCorrect, true);

    assert.strictEqual(roomState.players[2].lastAnswer, '3');
    assert.strictEqual(roomState.players[2].lastAnswerCorrect, false);

    // Reject duplicate submission from u1
    const duplicateResult = processAnswerSubmission({ roomState, userId: 'u1', answer: '4', timeTaken: 1 });
    assert.strictEqual(duplicateResult.success, false);
    assert.strictEqual(duplicateResult.reason, 'ALREADY_SUBMITTED_OR_ELIMINATED');
    assert.strictEqual(roomState.answersReceived, 3); // Unchanged
  });
});

test('Game Engine Suite: Quiz Session Preparation & Minimum Quiz Length Enforcement', async (t) => {
  const dummyQuestions = (count) => Array.from({ length: count }, (_, i) => ({
    question: `Q${i + 1}`,
    options: ['A', 'B', 'C', 'D'],
    correctAnswer: 'A'
  }));

  await t.test('Rejects missing or null quiz', () => {
    assert.throws(
      () => prepareQuizSession(null, 'standard'),
      /A valid quiz is required to prepare a quiz session/
    );
  });

  await t.test('Rejects quiz containing 0 questions', () => {
    assert.throws(
      () => prepareQuizSession({ questions: [] }, 'standard'),
      /Quiz must contain at least 1 question to prepare a session/
    );
  });

  await t.test('Limits Standard mode to 5 questions when more are available', () => {
    const quiz = { title: 'Standard Quiz', questions: dummyQuestions(10) };
    const session = prepareQuizSession(quiz, 'standard');
    assert.strictEqual(session.questions.length, 5);
    assert.strictEqual(session.totalQuestions, 5);
    assert.strictEqual(session.isShortGame, false);
  });

  await t.test('Limits Battle Royale mode to 15 questions when more are available', () => {
    const quiz = { title: 'BR Quiz', questions: dummyQuestions(20) };
    const session = prepareQuizSession(quiz, 'battle_royale');
    assert.strictEqual(session.questions.length, 15);
    assert.strictEqual(session.totalQuestions, 15);
    assert.strictEqual(session.isShortGame, false);
  });

  await t.test('Explicitly supports shorter games and exposes actual round count', () => {
    const quiz = { title: 'Short Quiz', questions: dummyQuestions(3) };
    const session = prepareQuizSession(quiz, 'standard');
    assert.strictEqual(session.questions.length, 3);
    assert.strictEqual(session.totalQuestions, 3);
    assert.strictEqual(session.isShortGame, true);
  });

  await t.test('Enforces minimum questions when enforceMinimum is enabled for Standard mode', () => {
    const shortQuiz = { title: 'Short Quiz', questions: dummyQuestions(4) };
    assert.throws(
      () => prepareQuizSession(shortQuiz, 'standard', { enforceMinimum: true }),
      /Quiz has 4 question\(s\), but Standard mode requires at least 5/
    );
  });

  await t.test('Enforces minimum questions when enforceMinimum is enabled for Battle Royale mode', () => {
    const shortQuiz = { title: 'Short BR Quiz', questions: dummyQuestions(12) };
    assert.throws(
      () => prepareQuizSession(shortQuiz, 'battle_royale', { enforceMinimum: true }),
      /Quiz has 12 question\(s\), but Battle Royale mode requires at least 15/
    );
  });

  await t.test('Enforces custom minQuestions threshold when specified', () => {
    const quiz = { title: 'Custom Quiz', questions: dummyQuestions(2) };
    assert.throws(
      () => prepareQuizSession(quiz, 'standard', { minQuestions: 3 }),
      /Quiz has 2 question\(s\), but Standard mode requires at least 3/
    );
  });
});

