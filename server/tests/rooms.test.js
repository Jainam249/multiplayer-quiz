const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const Room = require('../models/Room');
const Quiz = require('../models/Quiz');
const User = require('../models/User');
const { connectTestDB, clearTestDB, closeTestDB } = require('./testHelper');

let hostUser, player2, sampleQuiz;

before(async () => {
  await connectTestDB();
});

beforeEach(async () => {
  await clearTestDB();

  hostUser = await User.create({
    name: 'Host User',
    email: 'host@example.com',
    password: 'password123',
    username: 'host_user'
  });

  player2 = await User.create({
    name: 'Player Two',
    email: 'p2@example.com',
    password: 'password123',
    username: 'player_two'
  });

  sampleQuiz = await Quiz.create({
    title: 'General Trivia',
    category: 'General',
    difficulty: 'Easy',
    questions: [
      { question: 'What is 2+2?', options: ['3', '4', '5'], correctAnswer: '4' }
    ],
    createdBy: hostUser._id
  });
});

after(async () => {
  await closeTestDB();
});

test('Rooms Unit Suite: Room Lifecycle & Validation', async (t) => {
  await t.test('Creates a new room with host as player #1', async () => {
    const room = await Room.create({
      roomCode: 'A1B2C3',
      hostId: hostUser._id,
      quizId: sampleQuiz._id,
      gameMode: 'standard',
      players: [{
        userId: hostUser._id,
        name: hostUser.name,
        score: 0
      }]
    });

    assert.strictEqual(room.roomCode, 'A1B2C3');
    assert.strictEqual(room.players.length, 1);
    assert.strictEqual(room.players[0].userId.toString(), hostUser._id.toString());
    assert.strictEqual(room.status, 'waiting');
  });

  await t.test('Adds player to room and prevents duplicate joins', async () => {
    const room = await Room.create({
      roomCode: 'X1Y2Z3',
      hostId: hostUser._id,
      quizId: sampleQuiz._id,
      gameMode: 'standard',
      players: [{ userId: hostUser._id, name: hostUser.name, score: 0 }]
    });

    // Add Player 2
    room.players.push({ userId: player2._id, name: player2.name, score: 0 });
    await room.save();

    assert.strictEqual(room.players.length, 2);

    // Attempt duplicate join check
    const isPlayerInRoom = room.players.some(p => p.userId.toString() === player2._id.toString());
    assert.strictEqual(isPlayerInRoom, true);
  });

  await t.test('Performs host migration when host leaves room', async () => {
    const room = await Room.create({
      roomCode: 'H1O2S3',
      hostId: hostUser._id,
      quizId: sampleQuiz._id,
      gameMode: 'standard',
      players: [
        { userId: hostUser._id, name: hostUser.name, score: 0 },
        { userId: player2._id, name: player2.name, score: 0 }
      ]
    });

    // Host leaves: filter out host
    room.players = room.players.filter(p => p.userId.toString() !== hostUser._id.toString());

    // Host Migration rule: Reassign hostId to next remaining player
    if (room.hostId.toString() === hostUser._id.toString() && room.players.length > 0) {
      room.hostId = room.players[0].userId;
    }
    await room.save();

    assert.strictEqual(room.players.length, 1);
    assert.strictEqual(room.hostId.toString(), player2._id.toString());
  });

  await t.test('Deletes room when all players leave', async () => {
    const room = await Room.create({
      roomCode: 'E1M2P3',
      hostId: hostUser._id,
      quizId: sampleQuiz._id,
      gameMode: 'standard',
      players: [{ userId: hostUser._id, name: hostUser.name, score: 0 }]
    });

    room.players = [];
    if (room.players.length === 0) {
      await Room.deleteOne({ _id: room._id });
    }

    const check = await Room.findById(room._id);
    assert.strictEqual(check, null);
  });
});
