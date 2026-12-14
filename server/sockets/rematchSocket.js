const Room = require('../models/Room');
const { activeRooms, rematchReadyState } = require('./state');
const { requireRoomMember } = require('../services/roomService');

const registerRematchHandlers = (io, socket) => {
  // Toggle Rematch Ready status
  socket.on('toggle-rematch-ready', async ({ roomCode }) => {
    try {
      if (!roomCode || !socket.userId) return;
      const room = await requireRoomMember(socket, roomCode);
      if (!room) return;

      if (!rematchReadyState[roomCode]) {
        rematchReadyState[roomCode] = {};
      }

      const currentStatus = !!rematchReadyState[roomCode][socket.userId];
      rematchReadyState[roomCode][socket.userId] = !currentStatus;

      io.to(roomCode).emit('rematch-status-updated', {
        readyMap: rematchReadyState[roomCode]
      });
    } catch (err) {
      console.error('Error in toggle-rematch-ready:', err);
    }
  });

  // Trigger Rematch (Host Only)
  socket.on('rematch-room', async (roomCode) => {
    try {
      const room = await requireRoomMember(socket, roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.userId.toString()) {
        socket.emit('error-msg', 'Only the host can start a rematch.');
        return;
      }

      // Filter room.players to only include players currently connected in roomSockets
      const roomSockets = io.sockets.adapter.rooms.get(roomCode);
      const connectedUserIds = new Set();
      if (roomSockets) {
        for (const socketId of roomSockets) {
          const clientSocket = io.sockets.sockets.get(socketId);
          if (clientSocket && clientSocket.userId) {
            connectedUserIds.add(clientSocket.userId.toString());
          }
        }
      }

      // Enforce Option B: All connected players must be marked ready in rematchReadyState
      const roomPlayers = room.players.filter(p => connectedUserIds.has(p.userId.toString()));
      const allReady = roomPlayers.length > 0 && roomPlayers.every(p => !!rematchReadyState[roomCode]?.[p.userId.toString()]);

      if (!allReady) {
        socket.emit('error-msg', 'All connected players must be Ready before starting the rematch.');
        return;
      }

      room.status = 'waiting';
      room.currentQuestionIndex = -1;

      // Filter out players who left or navigated away from the room
      room.players = room.players
        .filter(p => connectedUserIds.has(p.userId.toString()) || p.userId.toString() === socket.userId.toString())
        .map(p => {
          p.score = 0;
          return p;
        });

      await room.save();

      // Clear memory activeRoom state and rematch ready state
      if (activeRooms[roomCode]) {
        if (activeRooms[roomCode].timerTimeout) {
          clearTimeout(activeRooms[roomCode].timerTimeout);
        }
        delete activeRooms[roomCode];
      }
      delete rematchReadyState[roomCode];

      const populatedRoom = await Room.findOne({ roomCode }).populate({
        path: 'quizId',
        select: '-questions.correctAnswer'
      }).lean();

      io.to(roomCode).emit('rematch-room-started', { readyMap: {} });
      io.to(roomCode).emit('room-rematched', { roomCode });
      io.to(roomCode).emit('room-updated', populatedRoom);
    } catch (err) {
      console.error('Failed to rematch room:', err);
    }
  });
};

module.exports = registerRematchHandlers;
