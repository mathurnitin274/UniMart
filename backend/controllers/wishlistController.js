const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Add a product to the wishlist
// @route   POST /api/wishlist/:productId
const addToWishlist = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);
  if (!product) throw new ApiError(404, 'Product not found');

  const existing = await Wishlist.findOne({
    userId: req.user._id,
    productId: product._id,
  });

  if (existing) {
    return res.json({ success: true, message: 'Already in your wishlist', data: existing });
  }

  const item = await Wishlist.create({
    userId: req.user._id,
    productId: product._id,
  });

  res.status(201).json({ success: true, message: 'Saved to wishlist', data: item });
});

// @desc    Get the current user's wishlist
// @route   GET /api/wishlist
const getWishlist = asyncHandler(async (req, res) => {
  const items = await Wishlist.find({ userId: req.user._id })
    .populate({
      path: 'productId',
      populate: { path: 'sellerId', select: 'name college profileImage' },
    })
    .sort({ createdAt: -1 })
    .lean();

  // Drop entries whose product was hard-deleted so the UI never sees null.
  const data = items.filter((item) => item.productId);

  res.json({ success: true, data, count: data.length });
});

// @desc    Remove a product from the wishlist
// @route   DELETE /api/wishlist/:productId
const removeFromWishlist = asyncHandler(async (req, res) => {
  const item = await Wishlist.findOneAndDelete({
    userId: req.user._id,
    productId: req.params.productId,
  });

  if (!item) throw new ApiError(404, 'That item is not in your wishlist');

  res.json({ success: true, message: 'Removed from wishlist' });
});

// @desc    Lightweight list of wishlisted product IDs (for heart icons)
// @route   GET /api/wishlist/ids
const getWishlistIds = asyncHandler(async (req, res) => {
  const items = await Wishlist.find({ userId: req.user._id }).select('productId').lean();
  res.json({ success: true, data: items.map((i) => String(i.productId)) });
});

module.exports = { addToWishlist, getWishlist, removeFromWishlist, getWishlistIds };
