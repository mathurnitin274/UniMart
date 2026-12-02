const express = require('express');
const { body } = require('express-validator');
const {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getCategoryCounts,
} = require('../controllers/productController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');
const { uploadProductImages } = require('../middleware/uploadMiddleware');
const { CATEGORIES, CONDITIONS, STATUSES } = require('../models/Product');

const router = express.Router();

const createValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('category').isIn(CATEGORIES).withMessage('Invalid category'),
  body('price').isFloat({ min: 0 }).withMessage('Enter a valid price'),
  body('condition').isIn(CONDITIONS).withMessage('Invalid condition'),
];

const updateValidation = [
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('category').optional().isIn(CATEGORIES).withMessage('Invalid category'),
  body('price').optional().isFloat({ min: 0 }).withMessage('Enter a valid price'),
  body('condition').optional().isIn(CONDITIONS).withMessage('Invalid condition'),
  body('status').optional().isIn(STATUSES).withMessage('Invalid status'),
];

// Static sub-paths must be declared before '/:id'.
router.get('/meta/categories', getCategoryCounts);

router.get('/', getProducts);
router.post('/', protect, uploadProductImages, createValidation, validate, createProduct);

router.get('/:id', getProduct);
router.put('/:id', protect, uploadProductImages, updateValidation, validate, updateProduct);
router.delete('/:id', protect, deleteProduct);

module.exports = router;
