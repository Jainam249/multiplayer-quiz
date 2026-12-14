/**
 * Central in-memory state stores for live rooms and socket sessions
 */

// In-memory store for active quiz sessions (key: roomCode)
const activeRooms = {};

// In-memory store for reconnect timers (key: `roomCode:userId`)
const reconnectTimeouts = {};

// In-memory store for chat rate limiting (key: socketId -> array of timestamps)
const chatRateLimits = new Map();

// In-memory store for rematch ready statuses (key: roomCode -> object of userId: boolean)
const rematchReadyState = {};

const clearRoomReconnectTimeouts = (roomCode) => {
  Object.keys(reconnectTimeouts).forEach(key => {
    if (key.startsWith(`${roomCode}:`)) {
      clearTimeout(reconnectTimeouts[key]);
      delete reconnectTimeouts[key];
    }
  });
};

module.exports = {
  activeRooms,
  reconnectTimeouts,
  chatRateLimits,
  rematchReadyState,
  clearRoomReconnectTimeouts
};
