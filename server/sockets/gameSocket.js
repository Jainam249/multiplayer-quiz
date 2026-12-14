const Room = require('../models/Room');
const { activeRooms } = require('./state');
const { requireRoomMember, markRoomFinished } = require('../services/roomService');
const { clearRoomReconnectTimeouts } = require('./state');
const {
  prepareQuizSession,
  initPlayerState,
  evaluateAnswer,
  handleUnansweredPlayer,
  processAnswerSubmission
} = require('../game/gameEngine');
const { shouldTerminateEarly, determineWinner, sortLeaderboard } = require('../game/battleRoyale');
const { calculatePlacements, recordMatchHistory } = require('../services/matchService');
const { recordPlayerProgression } = require('../services/progressionService');

const triggerGameOver = async (io, roomCode, roomState) => {
  const sortedLeaderboard = sortLeaderboard(roomState.gameMode, roomState.players);

  // Determine winner rule per game mode (survivor in Battle Royale, high-score in Standard)
  const winnerId = determineWinner(roomState.gameMode, roomState.players);

  // Calculate placements for match history
  const leaderboardWithPlacements = calculatePlacements(sortedLeaderboard, winnerId);

  const gameResults = [];

  try {
    // Save Match History
    await recordMatchHistory({
      roomCode,
      gameMode: roomState.gameMode,
      quizTitle: roomState.quiz ? roomState.quiz.title : 'Mashup Quiz',
      playersWithPlacements: leaderboardWithPlacements
    });

    // Mark Room finished in DB
    await markRoomFinished(roomCode, roomState.players);

    // Update User Stats, XP, and Achievements
    for (let i = 0; i < sortedLeaderboard.length; i++) {
      const player = sortedLeaderboard[i];
      const isWinner = player.userId === winnerId;

      const playerResult = await recordPlayerProgression(player, {
        placementIndex: i,
        isWinner,
        gameMode: roomState.gameMode
      });

      if (playerResult) {
        gameResults.push(playerResult);
      }
    }

    // Clean up any remaining reconnect timeouts for this room
    clearRoomReconnectTimeouts(roomCode);

    delete activeRooms[roomCode];

    io.to(roomCode).emit('game-over', {
      gameMode: roomState.gameMode,
      leaderboard: gameResults
    });
  } catch (error) {
    console.error('Error in triggerGameOver:', error);
  }
};

const sendNextQuestion = async (io, roomCode) => {
  const roomState = activeRooms[roomCode];
  if (!roomState) return;

  if (roomState.currentQuestionIndex < roomState.quiz.questions.length) {
    // Battle Royale Early Termination Check
    if (roomState.gameMode === 'battle_royale' && shouldTerminateEarly(roomState.players)) {
      roomState.currentQuestionIndex = roomState.quiz.questions.length;
      return triggerGameOver(io, roomCode, roomState);
    }

    const question = roomState.quiz.questions[roomState.currentQuestionIndex];

    // Reset round variables for all players
    roomState.players.forEach(p => {
      p.lastPoints = 0;
      p.lastAnswerCorrect = null;
      p.lastAnswer = null;
    });

    roomState.answersReceived = 0;
    roomState.isTransitioning = false;
    roomState.questionStartTimestamp = Date.now();
    const now = Date.now();

    const questionData = {
      _id: question._id,
      question: question.question,
      type: question.type || 'MULTIPLE_CHOICE',
      options: question.options,
      index: roomState.currentQuestionIndex,
      totalQuestions: roomState.quiz.questions.length,
      gameMode: roomState.gameMode,
      players: roomState.players,
      questionStartedAt: roomState.questionStartTimestamp,
      serverNow: now,
      duration: 10
    };

    io.to(roomCode).emit('new-question', questionData);
    roomState.currentQuestionIndex += 1;

    // Server-side strict 10s timer
    roomState.timerTimeout = setTimeout(() => {
      triggerRevealPhase(io, roomCode);
    }, 10000);
  } else {
    triggerGameOver(io, roomCode, roomState);
  }
};

const triggerRevealPhase = (io, roomCode) => {
  const roomState = activeRooms[roomCode];
  if (!roomState || roomState.isTransitioning) return;

  roomState.isTransitioning = true;
  roomState.phase = 'reveal';
  const currentQuestion = roomState.quiz.questions[roomState.currentQuestionIndex - 1];

  // Mark unanswered players as incorrect (and deduct lives in Battle Royale)
  roomState.players.forEach(player => {
    handleUnansweredPlayer(player, roomState.gameMode);
  });

  // 1. Reveal Correct Answer
  io.to(roomCode).emit('answer-reveal', {
    correctAnswer: currentQuestion ? currentQuestion.correctAnswer : null
  });

  // 2. Wait 2 seconds, then show Score/Leaderboard changes
  setTimeout(() => {
    roomState.phase = 'scores';
    io.to(roomCode).emit('update-score', roomState.players);

    // 3. Wait 3.5 seconds, then move to next question
    setTimeout(() => {
      sendNextQuestion(io, roomCode);
    }, 3500);
  }, 2000);
};

const checkEarlyReveal = (io, roomCode) => {
  const roomState = activeRooms[roomCode];
  if (!roomState) return;

  const activePlayers = roomState.players.filter(p => !p.isEliminated);
  const activePlayersCount = activePlayers.length;

  roomState.answersReceived = activePlayers.filter(p => p.lastAnswer !== null).length;

  if (roomState.answersReceived >= activePlayersCount && activePlayersCount > 0) {
    if (roomState.timerTimeout) clearTimeout(roomState.timerTimeout);
    triggerRevealPhase(io, roomCode);
  }
};

const registerGameHandlers = (io, socket) => {
  // Start Quiz (Host Only)
  socket.on('start-quiz', async (roomCode) => {
    try {
      if (!roomCode) return;

      const roomMember = await requireRoomMember(socket, roomCode);
      if (!roomMember) return;

      if (roomMember.hostId.toString() !== socket.userId.toString()) {
        socket.emit('error-msg', 'Only the host can start the quiz.');
        return;
      }

      if (activeRooms[roomCode]) {
        socket.emit('error-msg', 'Game is already running.');
        return;
      }

      const room = await Room.findOne({ roomCode }).populate('quizId');
      if (!room) {
        socket.emit('error-msg', 'Room not found.');
        return;
      }

      if (room.status !== 'waiting') {
        socket.emit('error-msg', 'Game has already started.');
        return;
      }

      if (!room.players || room.players.length < 2) {
        socket.emit('error-msg', 'At least 2 players are required to start the game.');
        return;
      }

      if (!room.quizId) {
        socket.emit('error-msg', 'Quiz not found for this room.');
        return;
      }

      if (!room.quizId.questions || room.quizId.questions.length === 0) {
        socket.emit('error-msg', 'The selected quiz has no questions to start.');
        return;
      }

      let sessionQuiz;
      try {
        sessionQuiz = prepareQuizSession(room.quizId, room.gameMode);
      } catch (err) {
        socket.emit('error-msg', err.message);
        return;
      }

      room.status = 'live';
      room.currentQuestionIndex = 0;
      await room.save();

      activeRooms[roomCode] = {
        quiz: sessionQuiz,
        gameMode: room.gameMode,
        currentQuestionIndex: 0,
        answersReceived: 0,
        timerTimeout: null,
        isTransitioning: false,
        players: room.players.map(p => initPlayerState(p, room.gameMode))
      };

      io.to(roomCode).emit('quiz-started', {
        message: 'The quiz is starting!',
        totalQuestions: sessionQuiz.questions.length,
        gameMode: room.gameMode
      });

      // Send first question after a small 3-second ready buffer
      setTimeout(() => {
        sendNextQuestion(io, roomCode);
      }, 3000);
    } catch (error) {
      console.error('Error starting quiz:', error);
    }
  });

  // Submit Answer
  socket.on('submit-answer', async ({ roomCode, answer }) => {
    if (!roomCode) return;

    const room = await requireRoomMember(socket, roomCode);
    if (!room) return;

    const roomState = activeRooms[roomCode];
    if (!roomState) return;
    if (roomState.isTransitioning) return;

    const currentQuestion = roomState.quiz.questions[roomState.currentQuestionIndex - 1];
    if (!currentQuestion) return;

    const player = roomState.players.find(p => p.userId === socket.userId);
    if (!player || player.lastAnswer !== null || player.isEliminated) return;

    // Strict server-side duration calculation
    const timeTaken = roomState.questionStartTimestamp
      ? Math.max(0, Math.min(10, (Date.now() - roomState.questionStartTimestamp) / 1000))
      : 10;

    const result = processAnswerSubmission({
      roomState,
      userId: socket.userId,
      answer,
      timeTaken
    });

    if (result.success && result.shouldTriggerReveal) {
      if (roomState.timerTimeout) {
        clearTimeout(roomState.timerTimeout);
      }
      triggerRevealPhase(io, roomCode);
    }
  });

  // Next Question (Host manual override)
  socket.on('next-question', async (roomCode) => {
    try {
      const room = await requireRoomMember(socket, roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.userId.toString()) {
        socket.emit('error-msg', 'Only the host can advance the question.');
        return;
      }

      const roomState = activeRooms[roomCode];
      if (roomState && !roomState.isTransitioning) {
        if (roomState.timerTimeout) clearTimeout(roomState.timerTimeout);
        triggerRevealPhase(io, roomCode);
      }
    } catch (err) {
      console.error('Error advancing question:', err);
    }
  });

  // Settings update in lobby
  socket.on('update-room-settings', async ({ roomCode }) => {
    try {
      const room = await requireRoomMember(socket, roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.userId.toString()) {
        socket.emit('error-msg', 'Only the host can update room settings.');
        return;
      }

      const populatedRoom = await Room.findOne({ roomCode }).populate({
        path: 'quizId',
        select: '-questions.correctAnswer'
      }).lean();

      if (populatedRoom) {
        io.to(roomCode).emit('room-updated', populatedRoom);
      }
    } catch (err) {
      console.error('Failed to broadcast settings update:', err);
    }
  });
};

module.exports = {
  registerGameHandlers,
  sendNextQuestion,
  triggerRevealPhase,
  triggerGameOver,
  checkEarlyReveal
};
