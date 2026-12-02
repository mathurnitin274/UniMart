const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uploadImages } = require('../services/cloudinaryService');
const { CATEGORIES, CONDITIONS, STATUSES } = require('../models/Product');

/** Express gives repeated params as arrays; normalise to a flat string list. */
const toList = (value) => {
  if (value === undefined || value === null) return [];
  const raw = Array.isArray(value) ? value : String(value).split(',');
  return raw.map((v) => String(v).trim()).filter(Boolean);
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildProductFilter = (query) => {
  const filter = {};

  // Text search. $text needs an index and gives relevance ordering; a regex
  // fallback keeps search working even if the index was never built.
  if (query.q && String(query.q).trim()) {
    filter.$or = [
      { title: { $regex: escapeRegex(String(query.q).trim()), $options: 'i' } },
      { description: { $regex: escapeRegex(String(query.q).trim()), $options: 'i' } },
      { subcategory: { $regex: escapeRegex(String(query.q).trim()), $options: 'i' } },
    ];
  }

  const categories = toList(query.category).filter((c) => CATEGORIES.includes(c));
  if (categories.length === 1) filter.category = categories[0];
  else if (categories.length > 1) filter.category = { $in: categories };

  const subcategories = toList(query.subcategory);
  if (subcategories.length) filter.subcategory = { $in: subcategories };

  const conditions = toList(query.condition).filter((c) => CONDITIONS.includes(c));
  if (conditions.length === 1) filter.condition = conditions[0];
  else if (conditions.length > 1) filter.condition = { $in: conditions };

  if (query.status && STATUSES.includes(String(query.status))) {
    filter.status = String(query.status);
  } else if (query.includeAllStatuses !== 'true') {
    filter.status = 'available';
  }

  const min = Number(query.minPrice);
  const max = Number(query.maxPrice);
  if (query.minPrice !== undefined && query.minPrice !== '' && !Number.isNaN(min)) {
    filter.price = { ...(filter.price || {}), $gte: min };
  }
  if (query.maxPrice !== undefined && query.maxPrice !== '' && !Number.isNaN(max)) {
    filter.price = { ...(filter.price || {}), $lte: max };
  }

  if (query.sellerId) filter.sellerId = query.sellerId;

  return filter;
};

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  title: { title: 1 },
};

// @desc    Get all products
// @route   GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(60, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const skip = (page - 1) * limit;

  const filter = buildProductFilter(req.query);
  const sort = SORT_OPTIONS[req.query.sort] || SORT_OPTIONS.newest;

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('sellerId', 'name college department profileImage year')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: products,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
      hasMore: skip + products.length < total,
    },
  });
});

// @desc    Get single product
// @route   GET /api/products/:id
const getProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).populate(
    'sellerId',
    'name college department year phone profileImage'
  );

  if (!product) throw new ApiError(404, 'Product not found');

  res.json({ success: true, data: product });
});

// @desc    Create product
// @route   POST /api/products
const createProduct = asyncHandler(async (req, res) => {
  const { title, description, category, price, condition, specifications, subcategory } = req.body;

  let images = [];
  if (req.files?.length) {
    images = await uploadImages(req.files);
  }

  const product = await Product.create({
    title,
    description,
    category,
    price: Number(price),
    condition,
    specifications: specifications || '',
    subcategory: subcategory || '',
    images,
    sellerId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: 'Product created',
    data: product,
  });
});

// @desc    Update product
// @route   PUT /api/products/:id
const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');

  const isOwner = product.sellerId.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to update this product');
  }

  const { title, description, category, price, condition, specifications, status, subcategory } =
    req.body;

  if (title !== undefined) product.title = title;
  if (description !== undefined) product.description = description;
  if (category !== undefined) product.category = category;
  if (price !== undefined) product.price = Number(price);
  if (condition !== undefined) product.condition = condition;
  if (specifications !== undefined) product.specifications = specifications;
  if (subcategory !== undefined) product.subcategory = subcategory;
  if (status !== undefined && STATUSES.includes(status)) product.status = status;

  if (req.files?.length) {
    const newImages = await uploadImages(req.files);
    product.images = [...product.images, ...newImages];
  }

  await product.save();

  res.json({
    success: true,
    message: 'Product updated',
    data: product,
  });
});

// @desc    Delete product (soft delete)
// @route   DELETE /api/products/:id
const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');

  const isOwner = product.sellerId.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to delete this product');
  }

  product.status = 'removed';
  await product.save();

  res.json({ success: true, message: 'Product removed' });
});

// @desc    Category counts for the marketplace sidebar
// @route   GET /api/products/meta/categories
const getCategoryCounts = asyncHandler(async (req, res) => {
  const rows = await Product.aggregate([
    { $match: { status: 'available' } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const counts = {};
  CATEGORIES.forEach((c) => {
    counts[c] = 0;
  });
  rows.forEach((r) => {
    counts[r._id] = r.count;
  });

  res.json({ success: true, data: counts });
});

module.exports = {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getCategoryCounts,
};
