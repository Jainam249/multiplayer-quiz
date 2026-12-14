const User = require('../models/User');
const { chatRateLimits } = require('./state');
const { requireRoomMember } = require('../services/roomService');

const registerChatHandlers = (io, socket) => {
  // Realtime Chat (Server constructs identity, sanitizes text & enforces rate limits)
  socket.on('send-message', async (data) => {
    const { roomCode, text } = data || {};
    if (!roomCode || !text || typeof text !== 'string') return;

    if (!socket.rooms.has(roomCode)) {
      return socket.emit('error-msg', 'You are not a member of this room.');
    }

    const room = await requireRoomMember(socket, roomCode);
    if (!room) return;

    // Chat rate limiting (max 5 messages per 1 second per socket)
    const now = Date.now();
    let timestamps = chatRateLimits.get(socket.id) || [];
    timestamps = timestamps.filter(t => now - t < 1000);

    if (timestamps.length >= 5) {
      return socket.emit('error-msg', 'Chat rate limit exceeded. Max 5 messages/sec.');
    }
    timestamps.push(now);
    chatRateLimits.set(socket.id, timestamps);

    // Sanitize and enforce maximum 300 characters
    const sanitizedText = text.trim().slice(0, 300);
    if (!sanitizedText) return;

    // Securely derive user identity from database
    const user = await User.findById(socket.userId).select('name');
    if (!user) return socket.emit('error-msg', 'User identity verification failed.');

    const messagePayload = {
      senderId: socket.userId.toString(),
      sender: user.name,
      text: sanitizedText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    // Broadcast authoritative message to all members in the room
    io.to(roomCode).emit('receive-message', messagePayload);
  });
};

module.exports = registerChatHandlers;
