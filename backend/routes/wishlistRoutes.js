const express = require('express');
const {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
  getWishlistIds,
} = require('../controllers/wishlistController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getWishlist);
router.get('/ids', getWishlistIds);
router.post('/:productId', addToWishlist);
router.delete('/:productId', removeFromWishlist);

module.exports = router;
