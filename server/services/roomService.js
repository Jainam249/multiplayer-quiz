const Room = require('../models/Room');
const Quiz = require('../models/Quiz');

/**
 * Verifies that the requesting socket belongs to an authenticated member of the room
 */
const requireRoomMember = async (socket, roomCode) => {
  if (!roomCode || !socket.userId) {
    socket.emit('error-msg', 'Authentication or Room Code required.');
    return null;
  }

  const room = await Room.findOne({ roomCode });
  if (!room) {
    socket.emit('error-msg', 'Room not found.');
    return null;
  }

  const isMember = room.players.some(
    p => p.userId.toString() === socket.userId.toString()
  );

  if (!isMember) {
    socket.emit('error-msg', 'You are not a member of this room.');
    return null;
  }

  return room;
};

/**
 * Updates DB Room status to finished and syncs final player scores
 */
const markRoomFinished = async (roomCode, memoryPlayers = []) => {
  const room = await Room.findOne({ roomCode });
  if (!room) return null;

  room.status = 'finished';
  room.players = room.players.map(p => {
    const memP = memoryPlayers.find(mp => mp.userId === p.userId.toString());
    if (memP) p.score = memP.score;
    return p;
  });
  return await room.save();
};

/**
 * Handles room departure, host migration, and room destruction
 */
const handlePlayerLeave = async (io, roomCode, userId, { activeRooms, reconnectTimeouts, onEarlyRevealCheck }) => {
  if (!roomCode || !userId) return;

  const roomState = activeRooms[roomCode];

  // Remove player from active memory state if game is live
  if (roomState) {
    console.log(`Removing player ${userId} from active room ${roomCode}`);
    roomState.players = roomState.players.filter(p => p.userId !== userId);

    if (roomState.players.length === 0) {
      console.log(`Room ${roomCode} abandoned (no players left), cleaning up.`);
      if (roomState.timerTimeout) clearTimeout(roomState.timerTimeout);

      Object.keys(reconnectTimeouts).forEach(key => {
        if (key.startsWith(`${roomCode}:`)) {
          clearTimeout(reconnectTimeouts[key]);
          delete reconnectTimeouts[key];
        }
      });

      delete activeRooms[roomCode];

      try {
        const room = await Room.findOne({ roomCode });
        if (room) {
          if (room.quizId) {
            const quiz = await Quiz.findById(room.quizId);
            if (quiz && quiz.isGenerated) await Quiz.deleteOne({ _id: quiz._id });
          }
          await Room.deleteOne({ _id: room._id });
        }
      } catch (err) {
        console.error(err);
      }
      return;
    }
  }

  // Update DB representation and broadcast update to remaining players
  try {
    const room = await Room.findOne({ roomCode });
    if (room) {
      room.players = room.players.filter(p => p.userId.toString() !== userId.toString());

      if (room.players.length === 0) {
        if (roomState && roomState.timerTimeout) clearTimeout(roomState.timerTimeout);
        Object.keys(reconnectTimeouts).forEach(key => {
          if (key.startsWith(`${roomCode}:`)) {
            clearTimeout(reconnectTimeouts[key]);
            delete reconnectTimeouts[key];
          }
        });
        if (roomState) delete activeRooms[roomCode];
        if (room.quizId) {
          const quiz = await Quiz.findById(room.quizId);
          if (quiz && quiz.isGenerated) await Quiz.deleteOne({ _id: quiz._id });
        }
        await Room.deleteOne({ _id: room._id });
        io.to(roomCode).emit('host-left');
        return;
      }

      // Host Migration: Reassign host leadership to the next remaining player if host left
      if (room.hostId.toString() === userId.toString()) {
        const newHost = room.players[0];
        room.hostId = newHost.userId;
        console.log(`Host ${userId} left room ${roomCode}. Migrated host leadership to ${newHost.name} (${newHost.userId}).`);
      }

      await room.save();

      const populatedRoom = await Room.findOne({ roomCode }).populate({
        path: 'quizId',
        select: '-questions.correctAnswer'
      }).lean();

      io.to(roomCode).emit('room-updated', populatedRoom);
    }
  } catch (err) {
    console.error('Error in handlePlayerLeave:', err);
  }

  // Early reveal check if in live session
  if (roomState && typeof onEarlyRevealCheck === 'function') {
    onEarlyRevealCheck(roomCode);
  }
};

module.exports = {
  requireRoomMember,
  markRoomFinished,
  handlePlayerLeave
};
