const express = require('express');
const router = express.Router();
const {
  createRoom,
  joinRoom,
  getRoom,
  leaveRoom,
  updateRoomSettings
} = require('../controllers/roomController');
const { protect } = require('../middleware/authMiddleware');

router.post('/create', protect, createRoom);
router.post('/join', protect, joinRoom);
router.post('/leave', protect, leaveRoom);
router.get('/:code', protect, getRoom);
router.put('/:code/settings', protect, updateRoomSettings);

module.exports = router;
