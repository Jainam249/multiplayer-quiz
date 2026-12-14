const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const ioClient = require('socket.io-client');
const jwt = require('jsonwebtoken');

const { connectTestDB, clearTestDB, closeTestDB } = require('./testHelper');
const { server } = require('../server');
const User = require('../models/User');
const Quiz = require('../models/Quiz');
const Room = require('../models/Room');
const Match = require('../models/Match');
const { activeRooms, reconnectTimeouts, rematchReadyState } = require('../sockets/state');

let baseUrl;
let socketsToClose = [];

const createClientSocket = (url, token) => {
  const socket = ioClient(url, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false
  });
  socketsToClose.push(socket);
  return socket;
};

const waitForEvent = (socket, event, timeout = 12000) => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout waiting for event: ${event}`));
    }, timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
};

const generateAuthToken = (userId) => {
  return jwt.sign({ id: userId.toString() }, process.env.JWT_SECRET || 'test_jwt_secret_123', { expiresIn: '1h' });
};

before(async () => {
  await connectTestDB();
  process.env.JWT_SECRET = process.env.JWT_SECRET || '8f4a9b2c5e7d1a3f6b8e0c2d4f7a9b1c3e5f8a0b2c4d6e8f1a3b5c7d9e1f2a4b';
  
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

beforeEach(async () => {
  await clearTestDB();
  for (const s of socketsToClose) {
    if (s.connected) s.disconnect();
  }
  socketsToClose = [];
  Object.keys(activeRooms).forEach(k => delete activeRooms[k]);
  Object.keys(reconnectTimeouts).forEach(k => {
    clearTimeout(reconnectTimeouts[k]);
    delete reconnectTimeouts[k];
  });
  Object.keys(rematchReadyState).forEach(k => delete rematchReadyState[k]);
});

after(async () => {
  for (const s of socketsToClose) {
    if (s.connected) s.disconnect();
  }
  await new Promise((resolve) => server.close(resolve));
  await closeTestDB();
});

test('Multiplayer Real-Time Suite: Multi-Session Room Flow', async (t) => {
  await t.test('Two players join room, start quiz, and both receive synchronized new-question', async () => {
    const hostUser = await User.create({
      name: 'Host Alice',
      email: 'host@test.com',
      password: 'password123',
      username: 'host_alice',
      isVerified: true
    });
    const guestUser = await User.create({
      name: 'Guest Bob',
      email: 'guest@test.com',
      password: 'password123',
      username: 'guest_bob',
      isVerified: true
    });

    const quiz = await Quiz.create({
      title: 'General Trivia',
      category: 'General',
      difficulty: 'Medium',
      createdBy: hostUser._id,
      questions: [
        {
          question: 'What is 2 + 2?',
          options: ['3', '4', '5', '6'],
          correctAnswer: '4',
          type: 'MULTIPLE_CHOICE'
        },
        {
          question: 'Capital of France?',
          options: ['Paris', 'London', 'Berlin', 'Rome'],
          correctAnswer: 'Paris',
          type: 'MULTIPLE_CHOICE'
        }
      ]
    });

    const roomCode = 'ROOM01';
    await Room.create({
      roomCode,
      hostId: hostUser._id,
      quizId: quiz._id,
      gameMode: 'standard',
      status: 'waiting',
      players: [
        { userId: hostUser._id, name: hostUser.name, score: 0 },
        { userId: guestUser._id, name: guestUser.name, score: 0 }
      ]
    });

    const hostSocket = createClientSocket(baseUrl, generateAuthToken(hostUser._id));
    const guestSocket = createClientSocket(baseUrl, generateAuthToken(guestUser._id));

    await Promise.all([
      waitForEvent(hostSocket, 'connect'),
      waitForEvent(guestSocket, 'connect')
    ]);

    hostSocket.emit('join-room', { roomCode });
    guestSocket.emit('join-room', { roomCode });

    const hostQuizStartPromise = waitForEvent(hostSocket, 'quiz-started');
    const guestQuizStartPromise = waitForEvent(guestSocket, 'quiz-started');

    hostSocket.emit('start-quiz', roomCode);

    const [hostStart, guestStart] = await Promise.all([hostQuizStartPromise, guestQuizStartPromise]);
    assert.strictEqual(hostStart.gameMode, 'standard');
    assert.strictEqual(guestStart.gameMode, 'standard');

    const [hostQ, guestQ] = await Promise.all([
      waitForEvent(hostSocket, 'new-question'),
      waitForEvent(guestSocket, 'new-question')
    ]);

    assert.strictEqual(hostQ.question, guestQ.question, 'Both players must receive the exact same question');
    assert.strictEqual(hostQ.index, 0);
  });

  await t.test('Rejects duplicate answers from the same player in the same round', async () => {
    const user1 = await User.create({
      name: 'Dup Tester 1',
      email: 'dup1@test.com',
      password: 'password123',
      username: 'dup_tester1',
      isVerified: true
    });
    const user2 = await User.create({
      name: 'Dup Tester 2',
      email: 'dup2@test.com',
      password: 'password123',
      username: 'dup_tester2',
      isVerified: true
    });

    const quiz = await Quiz.create({
      title: 'Dup Quiz',
      category: 'General',
      difficulty: 'Medium',
      createdBy: user1._id,
      questions: [
        {
          question: 'Sun color?',
          options: ['Yellow', 'Blue', 'Green', 'Purple'],
          correctAnswer: 'Yellow',
          type: 'MULTIPLE_CHOICE'
        }
      ]
    });

    const roomCode = 'DUPRM1';
    await Room.create({
      roomCode,
      hostId: user1._id,
      quizId: quiz._id,
      gameMode: 'standard',
      status: 'waiting',
      players: [
        { userId: user1._id, name: user1.name, score: 0 },
        { userId: user2._id, name: user2.name, score: 0 }
      ]
    });

    const socket1 = createClientSocket(baseUrl, generateAuthToken(user1._id));
    const socket2 = createClientSocket(baseUrl, generateAuthToken(user2._id));

    await Promise.all([waitForEvent(socket1, 'connect'), waitForEvent(socket2, 'connect')]);
    socket1.emit('join-room', { roomCode });
    socket2.emit('join-room', { roomCode });

    const qPromise = waitForEvent(socket1, 'new-question');
    socket1.emit('start-quiz', roomCode);
    await qPromise;

    socket1.emit('submit-answer', { roomCode, answer: 'Yellow' });

    await new Promise(r => setTimeout(r, 100));
    const scoreBeforeDuplicate = activeRooms[roomCode]?.players.find(p => p.userId === user1._id.toString())?.score || 0;
    assert.ok(scoreBeforeDuplicate > 0, 'First answer should earn points');

    socket1.emit('submit-answer', { roomCode, answer: 'Yellow' });
    await new Promise(r => setTimeout(r, 100));

    const scoreAfterDuplicate = activeRooms[roomCode]?.players.find(p => p.userId === user1._id.toString())?.score || 0;
    assert.strictEqual(scoreBeforeDuplicate, scoreAfterDuplicate, 'Duplicate answer must not add additional score');
  });

  await t.test('Player disconnects and reconnects within grace period without losing state', async () => {
    const user1 = await User.create({
      name: 'P1 Stay',
      email: 'p1stay@test.com',
      password: 'password123',
      username: 'p1_stay',
      isVerified: true
    });
    const user2 = await User.create({
      name: 'P2 Drop',
      email: 'p2drop@test.com',
      password: 'password123',
      username: 'p2_drop',
      isVerified: true
    });

    const quiz = await Quiz.create({
      title: 'Grace Quiz',
      category: 'General',
      difficulty: 'Medium',
      createdBy: user1._id,
      questions: [
        {
          question: 'Earth shape?',
          options: ['Round', 'Flat', 'Triangle', 'Square'],
          correctAnswer: 'Round',
          type: 'MULTIPLE_CHOICE'
        }
      ]
    });

    const roomCode = 'GRACE1';
    await Room.create({
      roomCode,
      hostId: user1._id,
      quizId: quiz._id,
      gameMode: 'standard',
      status: 'waiting',
      players: [
        { userId: user1._id, name: user1.name, score: 0 },
        { userId: user2._id, name: user2.name, score: 0 }
      ]
    });

    const s1 = createClientSocket(baseUrl, generateAuthToken(user1._id));
    const s2 = createClientSocket(baseUrl, generateAuthToken(user2._id));

    await Promise.all([waitForEvent(s1, 'connect'), waitForEvent(s2, 'connect')]);
    s1.emit('join-room', { roomCode });
    s2.emit('join-room', { roomCode });

    const qPromise = waitForEvent(s1, 'new-question');
    s1.emit('start-quiz', roomCode);
    await qPromise;

    s2.disconnect();

    await new Promise(r => setTimeout(r, 200));
    const timeoutKey = `${roomCode}:${user2._id}`;
    assert.ok(reconnectTimeouts[timeoutKey], 'Grace period timer must be established upon unexpected disconnect');

    const s2Reconnected = createClientSocket(baseUrl, generateAuthToken(user2._id));
    await waitForEvent(s2Reconnected, 'connect');

    const catchUpPromise = waitForEvent(s2Reconnected, 'new-question');
    s2Reconnected.emit('join-room', { roomCode });

    const catchUpData = await catchUpPromise;
    assert.strictEqual(catchUpData.question, 'Earth shape?');
    assert.strictEqual(reconnectTimeouts[timeoutKey], undefined, 'Reconnecting must cancel and clear grace period timeout');
  });

  await t.test('Interactive Rematch: both players ready-up, room resets, and history records placements', async () => {
    const p1 = await User.create({
      name: 'Rematch P1',
      email: 'rm1@test.com',
      password: 'password123',
      username: 'rm_p1',
      isVerified: true
    });
    const p2 = await User.create({
      name: 'Rematch P2',
      email: 'rm2@test.com',
      password: 'password123',
      username: 'rm_p2',
      isVerified: true
    });

    const quiz = await Quiz.create({
      title: 'Quick Match',
      category: 'Science',
      difficulty: 'Medium',
      createdBy: p1._id,
      questions: [
        {
          question: 'H2O is?',
          options: ['Water', 'Oxygen', 'Hydrogen', 'Helium'],
          correctAnswer: 'Water',
          type: 'MULTIPLE_CHOICE'
        }
      ]
    });

    const roomCode = 'REMTCH';
    await Room.create({
      roomCode,
      hostId: p1._id,
      quizId: quiz._id,
      gameMode: 'standard',
      status: 'waiting',
      players: [
        { userId: p1._id, name: p1.name, score: 0 },
        { userId: p2._id, name: p2.name, score: 0 }
      ]
    });

    const s1 = createClientSocket(baseUrl, generateAuthToken(p1._id));
    const s2 = createClientSocket(baseUrl, generateAuthToken(p2._id));

    await Promise.all([waitForEvent(s1, 'connect'), waitForEvent(s2, 'connect')]);
    s1.emit('join-room', { roomCode });
    s2.emit('join-room', { roomCode });

    const qPromise = waitForEvent(s1, 'new-question');
    s1.emit('start-quiz', roomCode);
    await qPromise;

    s1.emit('submit-answer', { roomCode, answer: 'Water' });
    s2.emit('submit-answer', { roomCode, answer: 'Water' });

    const [gameOverP1] = await Promise.all([
      waitForEvent(s1, 'game-over'),
      waitForEvent(s2, 'game-over')
    ]);

    assert.strictEqual(gameOverP1.leaderboard.length, 2);

    const readyUpdatedPromise = waitForEvent(s1, 'rematch-status-updated');
    s1.emit('toggle-rematch-ready', { roomCode });
    await readyUpdatedPromise;

    const readyUpdatedPromise2 = waitForEvent(s1, 'rematch-status-updated');
    s2.emit('toggle-rematch-ready', { roomCode });
    const readyState = await readyUpdatedPromise2;

    assert.strictEqual(readyState.readyMap[p1._id.toString()], true);
    assert.strictEqual(readyState.readyMap[p2._id.toString()], true);

    const rematchedPromise = waitForEvent(s2, 'room-rematched');
    s1.emit('rematch-room', roomCode);
    await rematchedPromise;

    const resetRoom = await Room.findOne({ roomCode });
    assert.strictEqual(resetRoom.status, 'waiting');
    assert.strictEqual(resetRoom.players[0].score, 0);
    assert.strictEqual(resetRoom.players[1].score, 0);

    const savedMatch = await Match.findOne({ roomCode });
    assert.ok(savedMatch, 'Match record must be saved in database');
    assert.strictEqual(savedMatch.players.length, 2);
    assert.strictEqual(savedMatch.players[0].placement, 1);
    assert.strictEqual(savedMatch.players[1].placement, 2);
  });

  await t.test('Battle Royale: Early termination when only 1 survivor remains', async () => {
    const p1 = await User.create({
      name: 'BR Winner',
      email: 'brwin@test.com',
      password: 'password123',
      username: 'br_win',
      isVerified: true
    });
    const p2 = await User.create({
      name: 'BR Loser',
      email: 'brlose@test.com',
      password: 'password123',
      username: 'br_lose',
      isVerified: true
    });

    const quiz = await Quiz.create({
      title: 'BR Elimination',
      category: 'General',
      difficulty: 'Medium',
      createdBy: p1._id,
      questions: [
        {
          question: 'Q1',
          options: ['A', 'B', 'C', 'D'],
          correctAnswer: 'A',
          type: 'MULTIPLE_CHOICE'
        },
        {
          question: 'Q2',
          options: ['A', 'B', 'C', 'D'],
          correctAnswer: 'A',
          type: 'MULTIPLE_CHOICE'
        }
      ]
    });

    const roomCode = 'BRELIM';
    await Room.create({
      roomCode,
      hostId: p1._id,
      quizId: quiz._id,
      gameMode: 'battle_royale',
      status: 'waiting',
      players: [
        { userId: p1._id, name: p1.name, score: 0 },
        { userId: p2._id, name: p2.name, score: 0 }
      ]
    });

    const s1 = createClientSocket(baseUrl, generateAuthToken(p1._id));
    const s2 = createClientSocket(baseUrl, generateAuthToken(p2._id));

    await Promise.all([waitForEvent(s1, 'connect'), waitForEvent(s2, 'connect')]);
    s1.emit('join-room', { roomCode });
    s2.emit('join-room', { roomCode });

    const qPromise = waitForEvent(s1, 'new-question');
    s1.emit('start-quiz', roomCode);
    await qPromise;

    // Simulate P2 already at 1 life, so a wrong answer eliminates them
    activeRooms[roomCode].players.find(p => p.userId === p2._id.toString()).lives = 1;

    // P1 answers correctly, P2 answers incorrectly
    s1.emit('submit-answer', { roomCode, answer: 'A' });
    s2.emit('submit-answer', { roomCode, answer: 'B' });

    // Early termination should trigger game-over directly without waiting for Q2
    const gameOverData = await waitForEvent(s1, 'game-over');

    assert.strictEqual(gameOverData.gameMode, 'battle_royale');
    assert.strictEqual(gameOverData.leaderboard[0].userId, p1._id.toString());
    assert.strictEqual(gameOverData.leaderboard[0].isEliminated, false, 'Winner must be the survivor');
    assert.strictEqual(gameOverData.leaderboard[1].userId, p2._id.toString());
    assert.strictEqual(gameOverData.leaderboard[1].isEliminated, true, 'Loser must be marked eliminated');
  });
});
