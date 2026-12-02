const express = require('express');
const {
  createTicket,
  getUserTickets,
  getTicketDetails,
  addTicketResponse,
  getAllTickets,
  updateTicketStatus,
} = require('../controllers/ticketController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

// Admin routes MUST come before '/:id', otherwise Express matches
// GET /api/tickets/admin/all against '/:id' with id="admin" and 400s.
router.get('/admin/all', authorize('admin'), getAllTickets);

// Student ticket routes
router.post('/', createTicket);
router.get('/', getUserTickets);
router.get('/:id', getTicketDetails);
router.post('/:id/responses', addTicketResponse);

// Admin status change
router.patch('/:id/status', authorize('admin'), updateTicketStatus);

module.exports = router;
