const User = require('../models/User');
const Product = require('../models/Product');
const Ticket = require('../models/Ticket');
const Chat = require('../models/Chat');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { STATUSES } = require('../models/Product');

// @desc    Get all users
// @route   GET /api/admin/users
const getUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { college: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: users,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// @desc    Get all products (including sold/removed)
// @route   GET /api/admin/products
const getAllProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status && STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { category: rx }];
  }

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('sellerId', 'name email college')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: products,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// @desc    Update product status
// @route   PATCH /api/admin/products/:id/status
const updateProductStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!STATUSES.includes(status)) {
    throw new ApiError(400, `Status must be one of: ${STATUSES.join(', ')}`);
  }

  const product = await Product.findByIdAndUpdate(
    req.params.id,
    { status },
    { new: true, runValidators: true }
  ).populate('sellerId', 'name email');

  if (!product) throw new ApiError(404, 'Product not found');

  res.json({ success: true, message: 'Product status updated', data: product });
});

// @desc    Aggregate dashboard stats
// @route   GET /api/admin/stats
const getStats = asyncHandler(async (req, res) => {
  const [totalUsers, totalProducts, available, sold, removed, openTickets, totalChats] =
    await Promise.all([
      User.countDocuments(),
      Product.countDocuments(),
      Product.countDocuments({ status: 'available' }),
      Product.countDocuments({ status: 'sold' }),
      Product.countDocuments({ status: 'removed' }),
      Ticket.countDocuments({ status: { $in: ['Open', 'In Progress'] } }),
      Chat.countDocuments(),
    ]);

  const valueAgg = await Product.aggregate([
    { $match: { status: 'available' } },
    { $group: { _id: null, total: { $sum: '$price' } } },
  ]);

  const byCategory = await Product.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  res.json({
    success: true,
    data: {
      users: totalUsers,
      products: totalProducts,
      available,
      sold,
      removed,
      openTickets,
      chats: totalChats,
      inventoryValue: valueAgg[0]?.total || 0,
      byCategory: byCategory.map((c) => ({ category: c._id, count: c.count })),
    },
  });
});

module.exports = { getUsers, getAllProducts, updateProductStatus, getStats };
