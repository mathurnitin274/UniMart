const cloudinary = require('cloudinary').v2;

const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
const api_key = process.env.CLOUDINARY_API_KEY;
const api_secret = process.env.CLOUDINARY_API_SECRET;

if (cloud_name && api_key && api_secret) {
  cloudinary.config({ cloud_name, api_key, api_secret });
} else {
  console.warn('[Cloudinary] Configuration incomplete (missing CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET). Falling back to local data-URI uploads.');
}

module.exports = cloudinary;
