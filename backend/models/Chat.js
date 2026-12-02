const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema(
  {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
    lastMessageText: {
      type: String,
      default: '',
      maxlength: 200,
    },
    // Denormalised unread counters so the inbox renders without extra queries.
    unreadForBuyer: { type: Number, default: 0 },
    unreadForSeller: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// One thread per buyer + seller + product.
chatSchema.index({ buyerId: 1, sellerId: 1, productId: 1 }, { unique: true });
chatSchema.index({ lastMessageAt: -1 });

module.exports = mongoose.model('Chat', chatSchema);
