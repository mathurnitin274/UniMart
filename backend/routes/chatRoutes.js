const express = require('express');
const { body } = require('express-validator');
const {
  createChat,
  getChats,
  sendMessage,
  getMessages,
  getUnreadCount,
} = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(protect);

// Static paths before parameterised ones.
router.get('/unread/count', getUnreadCount);

router.post(
  '/',
  [
    body('productId').notEmpty().withMessage('Product ID is required'),
    body('sellerId').optional().isString(),
  ],
  validate,
  createChat
);

router.get('/', getChats);

router.post(
  '/message',
  [
    body('chatId').notEmpty().withMessage('Chat ID is required'),
    body('message').trim().notEmpty().withMessage('Message cannot be empty'),
  ],
  validate,
  sendMessage
);

router.get('/:chatId/messages', getMessages);

module.exports = router;
