const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const POPULATE = [
  { path: 'buyerId', select: 'name profileImage college' },
  { path: 'sellerId', select: 'name profileImage college' },
  { path: 'productId', select: 'title price images status condition' },
];

const isParticipant = (chat, userId) =>
  chat.buyerId._id
    ? chat.buyerId._id.toString() === userId.toString()
    : chat.buyerId.toString() === userId.toString();

// @desc    Create or get a chat thread
// @route   POST /api/chat
const createChat = asyncHandler(async (req, res) => {
  const { productId, sellerId } = req.body;

  const product = await Product.findById(productId);
  if (!product) throw new ApiError(404, 'Product not found');

  const productSellerId = product.sellerId.toString();

  // Trust the product as the source of truth for the seller; the client's
  // sellerId is only a hint (it can be stale or omitted).
  if (productSellerId === req.user._id.toString()) {
    throw new ApiError(400, 'You cannot start a chat about your own listing');
  }

  if (sellerId && String(sellerId) !== productSellerId) {
    throw new ApiError(400, 'Seller does not match this product');
  }

  let chat = await Chat.findOne({
    buyerId: req.user._id,
    sellerId: productSellerId,
    productId: product._id,
  }).populate(POPULATE);

  if (!chat) {
    const created = await Chat.create({
      buyerId: req.user._id,
      sellerId: productSellerId,
      productId: product._id,
    });
    chat = await Chat.findById(created._id).populate(POPULATE);
  }

  res.status(201).json({ success: true, data: chat });
});

// @desc    Get the current user's chat threads
// @route   GET /api/chat
const getChats = asyncHandler(async (req, res) => {
  const chats = await Chat.find({
    $or: [{ buyerId: req.user._id }, { sellerId: req.user._id }],
  })
    .populate(POPULATE)
    .sort({ lastMessageAt: -1 })
    .lean();

  const withPreview = chats.map((chat) => {
    const isBuyer = String(chat.buyerId?._id) === String(req.user._id);
    const partner = isBuyer ? chat.sellerId : chat.buyerId;
    return {
      ...chat,
      partner,
      unread: isBuyer ? chat.unreadForBuyer : chat.unreadForSeller,
      lastMessage: chat.lastMessageText
        ? { message: chat.lastMessageText, createdAt: chat.lastMessageAt }
        : null,
    };
  });

  res.json({ success: true, data: withPreview });
});

// @desc    Send a message
// @route   POST /api/chat/message
const sendMessage = asyncHandler(async (req, res) => {
  const { chatId, message } = req.body;

  const chat = await Chat.findById(chatId);
  if (!chat) throw new ApiError(404, 'Chat not found');

  const userId = req.user._id.toString();
  const buyerId = chat.buyerId.toString();
  const sellerId = chat.sellerId.toString();

  if (userId !== buyerId && userId !== sellerId) {
    throw new ApiError(403, 'You are not part of this conversation');
  }

  const created = await Message.create({
    chatId: chat._id,
    senderId: req.user._id,
    message: String(message).trim(),
  });

  chat.lastMessageAt = new Date();
  chat.lastMessageText = String(message).trim().slice(0, 200);

  // Increment the other party's unread counter; the sender is caught up.
  if (userId === buyerId) {
    chat.unreadForSeller += 1;
    chat.unreadForBuyer = 0;
  } else {
    chat.unreadForBuyer += 1;
    chat.unreadForSeller = 0;
  }

  await chat.save();

  const populated = await Message.findById(created._id)
    .populate('senderId', 'name profileImage')
    .lean();

  res.status(201).json({ success: true, data: populated });
});

// @desc    Get messages in a thread
// @route   GET /api/chat/:chatId/messages
const getMessages = asyncHandler(async (req, res) => {
  const chat = await Chat.findById(req.params.chatId);
  if (!chat) throw new ApiError(404, 'Chat not found');

  const userId = req.user._id.toString();
  const buyerId = chat.buyerId.toString();
  const sellerId = chat.sellerId.toString();

  if (userId !== buyerId && userId !== sellerId) {
    throw new ApiError(403, 'You are not part of this conversation');
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const filter = { chatId: chat._id };
  if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };

  const [messages, total] = await Promise.all([
    Message.find(filter)
      .populate('senderId', 'name profileImage')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Message.countDocuments({ chatId: chat._id }),
  ]);

  // Opening a thread marks it read for the viewer.
  if (userId === buyerId && chat.unreadForBuyer > 0) {
    chat.unreadForBuyer = 0;
    await chat.save();
  } else if (userId === sellerId && chat.unreadForSeller > 0) {
    chat.unreadForSeller = 0;
    await chat.save();
  }

  res.json({
    success: true,
    data: messages.reverse(),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// @desc    Total unread message count (for the navbar badge)
// @route   GET /api/chat/unread/count
const getUnreadCount = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [asBuyer, asSeller] = await Promise.all([
    Chat.aggregate([
      { $match: { buyerId: userId } },
      { $group: { _id: null, total: { $sum: '$unreadForBuyer' } } },
    ]),
    Chat.aggregate([
      { $match: { sellerId: userId } },
      { $group: { _id: null, total: { $sum: '$unreadForSeller' } } },
    ]),
  ]);

  const count = (asBuyer[0]?.total || 0) + (asSeller[0]?.total || 0);
  res.json({ success: true, data: { unread: count } });
});

module.exports = { createChat, getChats, sendMessage, getMessages, getUnreadCount };
