const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Create a new support ticket
// @route   POST /api/tickets
// @access  Private
const createTicket = asyncHandler(async (req, res) => {
  const { title, description, category, priority } = req.body;

  if (!title || !description) {
    throw new ApiError(400, 'Title and description are required');
  }

  const ticket = await Ticket.create({
    user: req.user._id,
    title,
    description,
    category,
    priority,
    status: 'Open',
    responses: []
  });

  res.status(201).json({
    success: true,
    message: 'Support ticket submitted successfully',
    data: ticket
  });
});

// @desc    Get user's support tickets
// @route   GET /api/tickets
// @access  Private
const getUserTickets = asyncHandler(async (req, res) => {
  const tickets = await Ticket.find({ user: req.user._id }).sort({ createdAt: -1 });

  res.json({
    success: true,
    data: tickets
  });
});

// @desc    Get single ticket details
// @route   GET /api/tickets/:id
// @access  Private
const getTicketDetails = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findById(req.params.id);

  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }

  // Check ownership unless admin
  if (ticket.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'Not authorized to view this ticket');
  }

  res.json({
    success: true,
    data: ticket
  });
});

// @desc    Add response/message to a support ticket
// @route   POST /api/tickets/:id/responses
// @access  Private
const addTicketResponse = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message) {
    throw new ApiError(400, 'Message body is required');
  }

  const ticket = await Ticket.findById(req.params.id);

  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }

  // Check authorization (must be ticket owner or admin)
  const isOwner = ticket.user.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'Not authorized to comment on this ticket');
  }

  // Add the response
  ticket.responses.push({
    message,
    senderId: req.user._id,
    senderName: req.user.name,
    senderRole: isAdmin ? 'admin' : 'student'
  });

  // If student replies to a non-open/closed ticket, set back to Open/In Progress
  if (isOwner && ticket.status === 'Closed') {
    ticket.status = 'Open';
  } else if (isAdmin) {
    // If admin replies, set status to In Progress
    ticket.status = 'In Progress';
  }

  await ticket.save();

  res.status(201).json({
    success: true,
    message: 'Response added successfully',
    data: ticket
  });
});

// @desc    Get all support tickets (Admin only)
// @route   GET /api/tickets/admin/all
// @access  Private (Admin)
const getAllTickets = asyncHandler(async (req, res) => {
  const tickets = await Ticket.find()
    .populate('user', 'name email college')
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    data: tickets
  });
});

// @desc    Update ticket status (Admin only)
// @route   PATCH /api/tickets/:id/status
// @access  Private (Admin)
const updateTicketStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!['Open', 'In Progress', 'Resolved', 'Closed'].includes(status)) {
    throw new ApiError(400, 'Invalid status update value');
  }

  const ticket = await Ticket.findById(req.params.id);

  if (!ticket) {
    throw new ApiError(404, 'Ticket not found');
  }

  ticket.status = status;
  await ticket.save();

  res.json({
    success: true,
    message: `Ticket status updated to ${status}`,
    data: ticket
  });
});

module.exports = {
  createTicket,
  getUserTickets,
  getTicketDetails,
  addTicketResponse,
  getAllTickets,
  updateTicketStatus
};
