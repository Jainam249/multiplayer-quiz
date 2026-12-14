const User = require('../models/User');
const { activeRooms, reconnectTimeouts, chatRateLimits } = require('./state');
const { requireRoomMember, handlePlayerLeave } = require('../services/roomService');
const { checkEarlyReveal } = require('./gameSocket');

const registerRoomHandlers = (io, socket) => {
  // Join Room
  socket.on('join-room', async ({ roomCode }) => {
    if (!roomCode || !socket.userId) return;

    try {
      const user = await User.findById(socket.userId).select('name profilePhoto');
      if (!user) return socket.emit('error-msg', 'User authentication failed.');

      const room = await requireRoomMember(socket, roomCode);
      if (!room) return;

      socket.join(roomCode);
      console.log(`Socket ${socket.id} (${user.name}) authorized and joined room ${roomCode}`);

      // Cancel any pending reconnect grace period for this user
      const timeoutKey = `${roomCode}:${socket.userId}`;
      if (reconnectTimeouts[timeoutKey]) {
        console.log(`Player ${socket.userId} reconnected to room ${roomCode}. Cancelling grace period.`);
        clearTimeout(reconnectTimeouts[timeoutKey]);
        delete reconnectTimeouts[timeoutKey];
      }

      // Broadcast verified player to others in room
      socket.to(roomCode).emit('player-joined', {
        user: { _id: user._id.toString(), name: user.name, profilePhoto: user.profilePhoto }
      });

      // If room is active in memory, catch player up to current state
      if (activeRooms[roomCode]) {
        const roomState = activeRooms[roomCode];
        socket.emit('room-updated', {
          players: roomState.players,
          gameMode: roomState.gameMode,
          currentQuestionIndex: roomState.currentQuestionIndex,
          isTransitioning: roomState.isTransitioning,
          phase: roomState.phase
        });

        if (roomState.currentQuestionIndex > 0) {
          const question = roomState.quiz.questions[roomState.currentQuestionIndex - 1];
          if (!roomState.isTransitioning) {
            if (question) {
              const questionStartedAt = roomState.questionStartTimestamp || Date.now();
              const now = Date.now();
              const elapsedMs = now - questionStartedAt;
              const remainingTime = Math.max(0, Math.ceil((10000 - elapsedMs) / 1000));
              socket.emit('new-question', {
                _id: question._id,
                question: question.question,
                type: question.type || 'MULTIPLE_CHOICE',
                options: question.options,
                index: roomState.currentQuestionIndex - 1,
                totalQuestions: roomState.quiz.questions.length,
                gameMode: roomState.gameMode,
                players: roomState.players,
                remainingTime,
                questionStartedAt,
                serverNow: now,
                duration: 10
              });
            }
          } else {
            socket.emit('show-reveal', {
              players: roomState.players,
              correctAnswer: question ? question.correctAnswer : null,
              questionIndex: roomState.currentQuestionIndex - 1,
              totalQuestions: roomState.quiz.questions.length,
              question: question ? question.question : '',
              type: question ? question.type || 'MULTIPLE_CHOICE' : 'MULTIPLE_CHOICE',
              options: question ? question.options : [],
              phase: roomState.phase || 'reveal'
            });
          }
        }
      } else if (room.status === 'finished') {
        socket.emit('game-over', {
          gameMode: room.gameMode,
          leaderboard: room.players.map(p => ({
            userId: p.userId.toString(),
            name: p.name,
            profilePhoto: p.profilePhoto,
            score: p.score || 0
          }))
        });
      } else {
        const plainPlayers = room.players.map(p => ({
          userId: p.userId.toString(),
          name: p.name,
          profilePhoto: p.profilePhoto,
          score: p.score || 0
        }));
        io.to(roomCode).emit('room-updated', { players: plainPlayers });
      }
    } catch (err) {
      console.error('Error in join-room handler:', err);
    }
  });

  // Leave Room
  socket.on('leave-room', async ({ roomCode }) => {
    if (!roomCode || !socket.userId) return;
    socket.leave(roomCode);
    console.log(`Socket ${socket.id} (user ${socket.userId}) left room ${roomCode}`);

    const timeoutKey = `${roomCode}:${socket.userId}`;
    if (reconnectTimeouts[timeoutKey]) {
      clearTimeout(reconnectTimeouts[timeoutKey]);
      delete reconnectTimeouts[timeoutKey];
    }

    await handlePlayerLeave(io, roomCode, socket.userId, {
      activeRooms,
      reconnectTimeouts,
      onEarlyRevealCheck: (code) => checkEarlyReveal(io, code)
    });
  });

  // Disconnecting socket (initiates 10-second grace period for active matches)
  socket.on('disconnecting', async () => {
    chatRateLimits.delete(socket.id);
    const userId = socket.userId;
    if (!userId) return;

    for (const roomCode of socket.rooms) {
      if (roomCode !== socket.id && activeRooms[roomCode]) {
        console.log(`Socket ${socket.id} disconnecting from active room ${roomCode}. Starting 10s grace period.`);

        const timeoutKey = `${roomCode}:${userId}`;
        if (reconnectTimeouts[timeoutKey]) {
          clearTimeout(reconnectTimeouts[timeoutKey]);
        }

        reconnectTimeouts[timeoutKey] = setTimeout(async () => {
          console.log(`Grace period expired for player ${userId} in room ${roomCode}. Removing player.`);
          delete reconnectTimeouts[timeoutKey];
          await handlePlayerLeave(io, roomCode, userId, {
            activeRooms,
            reconnectTimeouts,
            onEarlyRevealCheck: (code) => checkEarlyReveal(io, code)
          });
        }, 10000);
      }
    }
  });
};

module.exports = registerRoomHandlers;
