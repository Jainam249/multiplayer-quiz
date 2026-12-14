const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const Room = require('../models/Room');
const User = require('../models/User');
const initQuizSocket = require('../sockets/quizSocket');

// Map of userId -> Set(socketId)
const onlineUsers = new Map();

const initSocket = (server) => {
  const allowedOrigins = process.env.CLIENT_URL 
    ? process.env.CLIENT_URL.split(',').map(url => url.trim())
    : ['http://localhost:5173', 'http://localhost:5174'];

  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  // JWT Authentication Middleware for Socket.io (Supports HttpOnly cookies & Auth token)
  io.use((socket, next) => {
    let token = socket.handshake.auth?.token;

    // Check HttpOnly cookie in socket request headers
    if (!token && socket.request.headers.cookie) {
      const cookies = {};
      socket.request.headers.cookie.split(';').forEach(c => {
        const parts = c.split('=');
        const name = parts[0]?.trim();
        if (name) cookies[name] = decodeURIComponent(parts.slice(1).join('=').trim());
      });
      token = cookies.token;
    }

    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);
    
    // Auto-register user as online immediately upon authenticated connection
    const userId = socket.userId;
    if (userId) {
      if (!onlineUsers.has(userId)) {
        onlineUsers.set(userId, new Set());
      }
      onlineUsers.get(userId).add(socket.id);
      
      // Only emit user-online status change on the first active tab connection
      if (onlineUsers.get(userId).size === 1) {
        io.emit('user-status-changed', { userId, status: 'online' });
      }
    }
    
    // Fallback: Global presence tracking event
    socket.on('user-online', () => {
      const uId = socket.userId;
      if (uId) {
        if (!onlineUsers.has(uId)) {
          onlineUsers.set(uId, new Set());
        }
        onlineUsers.get(uId).add(socket.id);
        if (onlineUsers.get(uId).size === 1) {
          io.emit('user-status-changed', { userId: uId, status: 'online' });
        }
      }
    });
    
    // Handle friend invites (verifies authorization and constructs payload from DB)
    socket.on('invite-friend', async (data) => {
      try {
        const { targetUserId, roomCode } = data || {};
        const userId = socket.userId;

        if (!userId || !targetUserId || !roomCode) {
          return socket.emit('error-msg', 'Invalid invitation parameters.');
        }

        // 1. Verify room exists
        const room = await Room.findOne({ roomCode });
        if (!room) {
          return socket.emit('error-msg', 'Room does not exist.');
        }

        // 2. Verify sender is a member of the room
        const isMember = room.players.some(p => p.userId.toString() === userId.toString());
        if (!isMember) {
          return socket.emit('error-msg', 'You are not a member of this room.');
        }

        // 3. Verify sender is the room host
        if (room.hostId.toString() !== userId.toString()) {
          return socket.emit('error-msg', 'Only the room host can send invitations.');
        }

        // 4. Verify room is accepting players
        if (room.status !== 'waiting') {
          return socket.emit('error-msg', 'The room is no longer accepting players.');
        }

        // 5. Verify target user exists
        const targetUser = await User.findById(targetUserId);
        if (!targetUser) {
          return socket.emit('error-msg', 'Target user not found.');
        }

        // 6. Verify target user is not already in the room
        const isTargetAlreadyInRoom = room.players.some(p => p.userId.toString() === targetUserId.toString());
        if (isTargetAlreadyInRoom) {
          return socket.emit('error-msg', 'User is already in this room.');
        }

        // 7. Derive host name from database
        const hostUser = await User.findById(userId).select('name');
        const hostName = hostUser ? hostUser.name : 'Host';

        const targetSockets = onlineUsers.get(targetUserId);
        if (targetSockets && targetSockets.size > 0) {
          targetSockets.forEach(socketId => {
            io.to(socketId).emit('room-invite', { roomCode, hostName });
          });
        }
      } catch (err) {
        console.error('Error handling invite-friend:', err);
      }
    });
    
    // Initialize quiz-related events
    initQuizSocket(io, socket);

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
      if (socket.userId && onlineUsers.has(socket.userId)) {
        const sockets = onlineUsers.get(socket.userId);
        sockets.delete(socket.id);
        
        // Only mark user offline if no active socket connections remain
        if (sockets.size === 0) {
          onlineUsers.delete(socket.userId);
          io.emit('user-status-changed', { userId: socket.userId, status: 'offline' });
        }
      }
    });
  });

  // Export onlineUsers map for other controllers/sockets if needed
  initSocket.onlineUsers = onlineUsers;
  return io;
};

module.exports = initSocket;
