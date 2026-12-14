const registerRoomHandlers = require('./roomSocket');
const { registerGameHandlers } = require('./gameSocket');
const registerChatHandlers = require('./chatSocket');
const registerRematchHandlers = require('./rematchSocket');

/**
 * Initializes and coordinates all domain-specific socket handlers
 */
const initQuizSocket = (io, socket) => {
  registerRoomHandlers(io, socket);
  registerGameHandlers(io, socket);
  registerChatHandlers(io, socket);
  registerRematchHandlers(io, socket);
};

module.exports = initQuizSocket;
