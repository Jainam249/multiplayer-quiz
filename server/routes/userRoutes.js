const express = require('express');
const router = express.Router();
const {
  getPublicProfile,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  updateUsername,
  searchUsers,
  getUserMatches
} = require('../controllers/friendController');
const { protect } = require('../middleware/authMiddleware');

router.get('/search', protect, searchUsers);
router.put('/username', protect, updateUsername);
router.get('/matches', protect, getUserMatches);
router.get('/:id/public', protect, getPublicProfile);
router.post('/:id/friend-request', protect, sendFriendRequest);
router.post('/:id/accept-request', protect, acceptFriendRequest);
router.post('/:id/decline-request', protect, declineFriendRequest);
router.delete('/:id/friend', protect, removeFriend);

module.exports = router;
