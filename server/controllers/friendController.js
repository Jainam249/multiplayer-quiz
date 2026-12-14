const User = require('../models/User');
const Match = require('../models/Match');

// @desc    Get user public profile
// @route   GET /api/users/:id/public
// @access  Private
const getPublicProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('name profilePhoto gamesPlayed gamesWon highestScore');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Send a friend request
// @route   POST /api/users/:id/friend-request
// @access  Private
const sendFriendRequest = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user.id;

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Cannot add yourself' });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (targetUser.friends.includes(currentUserId)) {
      return res.status(400).json({ message: 'Already friends' });
    }

    if (targetUser.friendRequests.includes(currentUserId)) {
      return res.status(400).json({ message: 'Request already sent' });
    }

    targetUser.friendRequests.push(currentUserId);
    await targetUser.save();

    res.status(200).json({ message: 'Friend request sent' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Accept a friend request
// @route   POST /api/users/:id/accept-request
// @access  Private
const acceptFriendRequest = async (req, res) => {
  try {
    const requesterId = req.params.id;
    const currentUserId = req.user.id;

    const currentUser = await User.findById(currentUserId);
    const requester = await User.findById(requesterId);

    if (!requester) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!currentUser.friendRequests.includes(requesterId)) {
      return res.status(400).json({ message: 'No friend request from this user' });
    }

    // Remove from requests, add to friends
    currentUser.friendRequests = currentUser.friendRequests.filter(id => id.toString() !== requesterId);
    if (!currentUser.friends.includes(requesterId)) currentUser.friends.push(requesterId);
    
    if (!requester.friends.includes(currentUserId)) requester.friends.push(currentUserId);

    await currentUser.save();
    await requester.save();

    res.status(200).json({ message: 'Friend request accepted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Decline a friend request
// @route   POST /api/users/:id/decline-request
// @access  Private
const declineFriendRequest = async (req, res) => {
  try {
    const requesterId = req.params.id;
    const currentUserId = req.user.id;

    const currentUser = await User.findById(currentUserId);
    
    currentUser.friendRequests = currentUser.friendRequests.filter(id => id.toString() !== requesterId);
    await currentUser.save();

    res.status(200).json({ message: 'Friend request declined' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Remove a friend
// @route   DELETE /api/users/:id/friend
// @access  Private
const removeFriend = async (req, res) => {
  try {
    const friendId = req.params.id;
    const currentUserId = req.user.id;

    const currentUser = await User.findById(currentUserId);
    const friendUser = await User.findById(friendId);

    if (currentUser) {
      currentUser.friends = currentUser.friends.filter(id => id.toString() !== friendId);
      await currentUser.save();
    }
    
    if (friendUser) {
      friendUser.friends = friendUser.friends.filter(id => id.toString() !== currentUserId);
      await friendUser.save();
    }

    res.status(200).json({ message: 'Friend removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Generate a random 6-character unique code starting with #
const generateUniqueCode = () => {
  return '#' + Math.random().toString(36).substring(2, 8).toUpperCase();
};

// @desc    Update username
// @route   PUT /api/users/username
// @access  Private
const updateUsername = async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ message: 'Username is required' });

    if (!/^[a-zA-Z0-9_]{4,12}$/.test(username) || /^_+$/.test(username)) {
      return res.status(400).json({ message: 'Username must be 4-12 characters, only letters/numbers/underscores, and not just underscores.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Check if they have renames left OR if they don't have a username yet
    if (user.username && user.renamesLeft <= 0) {
      return res.status(400).json({ message: 'No renames left' });
    }

    // Check if username is taken
    const existing = await User.findOne({ username: username.toLowerCase() });
    if (existing && existing.id !== user.id) {
      return res.status(400).json({ message: 'Username is already taken' });
    }

    // If this is their first time setting a username, we also generate uniqueCode
    if (!user.uniqueCode) {
      let code;
      let codeIsUnique = false;
      while (!codeIsUnique) {
        code = generateUniqueCode();
        const codeExists = await User.findOne({ uniqueCode: code });
        if (!codeExists) codeIsUnique = true;
      }
      user.uniqueCode = code;
    } else if (user.username) {
      // It's a rename, deduct 1 from renamesLeft
      user.renamesLeft -= 1;
    }

    user.username = username.toLowerCase();
    await user.save();

    res.status(200).json({ 
      username: user.username, 
      uniqueCode: user.uniqueCode, 
      renamesLeft: user.renamesLeft 
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Username is already taken' });
    }
    res.status(500).json({ message: error.message });
  }
};

// Helper to escape special regex characters
const escapeRegex = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// @desc    Search for users by username or unique code
// @route   GET /api/users/search?q=...
// @access  Private
const searchUsers = async (req, res) => {
  try {
    const rawQuery = req.query.q;
    if (!rawQuery || typeof rawQuery !== 'string') return res.status(200).json([]);

    // Sanitize and cap length to 12 characters (max username length)
    const q = rawQuery.trim().slice(0, 12);
    if (!q) return res.status(200).json([]);

    let users;
    if (q.startsWith('#')) {
      // Exact unique code match (indexed lookup)
      const code = escapeRegex(q.toUpperCase());
      users = await User.find({ uniqueCode: code })
        .limit(10)
        .select('name username uniqueCode profilePhoto');
    } else {
      // Anchored prefix search using indexed username
      const sanitized = escapeRegex(q.toLowerCase());
      const prefixRegex = new RegExp('^' + sanitized, 'i');
      
      users = await User.find({
        $or: [
          { username: { $regex: prefixRegex } },
          { name: { $regex: prefixRegex } }
        ]
      })
        .limit(10)
        .select('name username uniqueCode profilePhoto');
    }

    // Filter out current user
    users = users.filter(u => u._id.toString() !== req.user.id.toString());

    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get paginated match history for authenticated user
// @route   GET /api/users/matches
// @access  Private
const getUserMatches = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const skip = (page - 1) * limit;

    const currentUserId = req.user.id;
    const query = { 'players.user': currentUserId };

    const total = await Match.countDocuments(query);
    const matches = await Match.find(query)
      .sort({ playedAt: -1 })
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      matches,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalMatches: total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getPublicProfile,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  updateUsername,
  searchUsers,
  getUserMatches
};
