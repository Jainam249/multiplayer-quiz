const crypto = require('crypto');
const Room = require('../models/Room');
const Quiz = require('../models/Quiz');

// Generate random 6-character room code using crypto
const generateRoomCode = () => {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
};

// Helper to create a Mashup Quiz for Battle Royale
const createMashupQuiz = async (categories, userId) => {
  if (!categories.includes('Random') && categories.length !== 3) {
    throw new Error('Battle Royale requires selecting 3 categories or "Random"');
  }

  let sourceQuizzes = [];
  if (categories.includes('Random')) {
    sourceQuizzes = await Quiz.aggregate([{ $sample: { size: 3 } }]);
  } else {
    sourceQuizzes = await Quiz.find({ category: { $in: categories } });
  }

  let allQuestions = [];
  sourceQuizzes.forEach(q => {
    allQuestions = allQuestions.concat(q.questions);
  });

  if (allQuestions.length === 0) {
    throw new Error('No questions found for the selected categories');
  }

  // Fisher-Yates shuffle using cryptographically secure random integers
  for (let i = allQuestions.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [allQuestions[i], allQuestions[j]] = [allQuestions[j], allQuestions[i]];
  }

  const selectedQuestions = allQuestions.slice(0, 15);

  const mashupQuiz = await Quiz.create({
    title: categories.includes('Random') ? 'Battle Royale: Random Mashup' : `Battle Royale: ${categories.join(', ')}`,
    category: 'Mashup',
    difficulty: 'Mixed',
    questions: selectedQuestions,
    createdBy: userId,
    isGenerated: true,
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000) // Auto-expire generated quizzes after 2 hours
  });

  return mashupQuiz._id;
};

// @desc    Create a new room
// @route   POST /api/rooms/create
// @access  Private
const createRoom = async (req, res) => {
  try {
    const { quizId, gameMode = 'standard', categories = [] } = req.body || {};
    
    let finalQuizId = quizId;

    if (gameMode === 'battle_royale') {
      if (!categories || categories.length === 0 || (!categories.includes('Random') && categories.length !== 3)) {
        return res.status(400).json({ message: 'Battle Royale requires selecting 3 categories or "Random"' });
      }
      finalQuizId = await createMashupQuiz(categories, req.user.id);
    } else if (categories && categories.length > 0) {
      finalQuizId = await createMashupQuiz(categories, req.user.id);
    } else {
      if (!quizId) {
        return res.status(400).json({ message: 'Quiz ID or Categories required' });
      }
      const quiz = await Quiz.findById(quizId);
      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }
      if (!quiz.questions || quiz.questions.length === 0) {
        return res.status(400).json({ message: 'Selected quiz contains no questions' });
      }
    }

    let room;
    let retries = 5;
    while (retries > 0) {
      try {
        const roomCode = generateRoomCode();
        room = await Room.create({
          roomCode,
          hostId: req.user.id,
          quizId: finalQuizId,
          gameMode,
          players: [{
            userId: req.user.id,
            name: req.user.name,
            profilePhoto: req.user.profilePhoto,
            score: 0
          }]
        });
        break; // Successfully created the room!
      } catch (err) {
        if (err.code === 11000) {
          retries -= 1;
          if (retries === 0) {
            throw new Error('Failed to generate a unique room code. Please try again.');
          }
        } else {
          throw err;
        }
      }
    }

    const populatedRoom = await Room.findById(room._id).populate({
      path: 'quizId',
      select: '-questions.correctAnswer'
    });
    res.status(201).json(populatedRoom);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Join a room via code
// @route   POST /api/rooms/join
// @access  Private
const joinRoom = async (req, res) => {
  try {
    const { roomCode } = req.body || {};

    if (!roomCode) {
      return res.status(400).json({ message: 'Room code is required' });
    }

    const room = await Room.findOne({ roomCode });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    if (room.status !== 'waiting') {
      return res.status(400).json({ message: 'Room is no longer accepting players' });
    }

    // Check if player already in room
    const isPlayerInRoom = room.players.find(p => p.userId.toString() === req.user.id);
    
    if (!isPlayerInRoom) {
      room.players.push({
        userId: req.user.id,
        name: req.user.name,
        profilePhoto: req.user.profilePhoto,
        score: 0
      });
      await room.save();
    }

    const populatedRoom = await Room.findById(room._id).populate({
      path: 'quizId',
      select: '-questions.correctAnswer'
    });
    res.status(200).json(populatedRoom);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get room details
// @route   GET /api/rooms/:code
// @access  Private
const getRoom = async (req, res) => {
  try {
    const room = await Room.findOne({ roomCode: req.params.code }).populate({
      path: 'quizId',
      select: '-questions.correctAnswer'
    });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    // Verify user is a member of the room
    const isMember = room.players.some(p => p.userId.toString() === req.user.id.toString());
    if (!isMember) {
      return res.status(403).json({ message: 'Forbidden: You are not a member of this room' });
    }

    res.status(200).json(room);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Leave a room
// @route   POST /api/rooms/leave
// @access  Private
const leaveRoom = async (req, res) => {
  try {
    const { roomCode } = req.body || {};
    if (!roomCode) {
      return res.status(400).json({ message: 'Room code is required' });
    }

    const room = await Room.findOne({ roomCode });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    // Remove player from room
    room.players = room.players.filter(p => p.userId.toString() !== req.user.id);
    
    // If the room is empty, delete it from DB (and delete generated quiz if applicable)
    if (room.players.length === 0) {
      if (room.quizId) {
        const quiz = await Quiz.findById(room.quizId);
        if (quiz && quiz.isGenerated) {
          await Quiz.deleteOne({ _id: quiz._id });
        }
      }
      await Room.deleteOne({ _id: room._id });
    } else {
      // Host Migration: Reassign host leadership to the next remaining player if host left
      if (room.hostId.toString() === req.user.id) {
        room.hostId = room.players[0].userId;
      }
      await room.save();
    }

    res.status(200).json({ message: 'Left room successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update room quiz or categories
// @route   PUT /api/rooms/:code/settings
// @access  Private
const updateRoomSettings = async (req, res) => {
  try {
    const { code: roomCode } = req.params;
    const { quizId, categories = [] } = req.body || {};

    const room = await Room.findOne({ roomCode });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    if (room.hostId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Only the host can modify room settings' });
    }

    if (room.status !== 'waiting') {
      return res.status(400).json({ message: 'Cannot modify settings once game has started' });
    }

    let finalQuizId = quizId;

    if (room.gameMode === 'battle_royale') {
      if (!categories || categories.length === 0 || (!categories.includes('Random') && categories.length !== 3)) {
        return res.status(400).json({ message: 'Battle Royale requires selecting 3 categories or "Random"' });
      }
      finalQuizId = await createMashupQuiz(categories, req.user.id);
    } else if (room.gameMode === 'standard') {
      if (!quizId) {
        return res.status(400).json({ message: 'Quiz ID is required' });
      }
      const quiz = await Quiz.findById(quizId);
      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }
      if (!quiz.questions || quiz.questions.length === 0) {
        return res.status(400).json({ message: 'Selected quiz contains no questions' });
      }
    }

    // Clean up old generated quiz if room settings were updated
    if (room.quizId && room.quizId.toString() !== finalQuizId?.toString()) {
      const oldQuiz = await Quiz.findById(room.quizId);
      if (oldQuiz && oldQuiz.isGenerated) {
        await Quiz.deleteOne({ _id: oldQuiz._id });
      }
    }

    room.quizId = finalQuizId;
    await room.save();

    const populatedRoom = await Room.findById(room._id).populate({
      path: 'quizId',
      select: '-questions.correctAnswer'
    });
    res.status(200).json(populatedRoom);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createRoom,
  joinRoom,
  getRoom,
  leaveRoom,
  updateRoomSettings,
};
