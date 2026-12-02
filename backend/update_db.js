require('dotenv').config();
const mongoose = require('mongoose');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const Product = require('./models/Product');
  // Safe, non-destructive migration: only set `subcategory` where it is missing or the stale 'Electronics' default.
  const res = await Product.updateMany(
    { $or: [{ subcategory: { $exists: false } }, { subcategory: '' }, { subcategory: 'Electronics' }] },
    { $set: { subcategory: 'Other Electronics' } }
  );
  console.log('Update result:', res);
  process.exit(0);
}

run().catch(console.error);
