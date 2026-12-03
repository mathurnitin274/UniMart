const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Otp = require('../models/Otp');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uploadImage } = require('../services/cloudinaryService');
const { sendOtpEmail, isEmailConfigured } = require('../services/emailService');

const OTP_TTL_MS = 5 * 60 * 1000;

const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

/**
 * Whether OTP delivery is actually possible. When email is not configured we
 * must NOT gate login behind an undeliverable code, or nobody can sign in.
 */
const otpDeliveryAvailable = () => isEmailConfigured();

const verifyOtpHelper = async (target, enteredOtp) => {
  if (!enteredOtp) return false;
  const otpRecord = await Otp.findOne({ target });
  if (!otpRecord || otpRecord.otp !== String(enteredOtp).trim()) return false;

  const age = Date.now() - new Date(otpRecord.createdAt).getTime();
  if (age > OTP_TTL_MS) {
    await Otp.deleteOne({ _id: otpRecord._id });
    return false;
  }

  await Otp.deleteOne({ _id: otpRecord._id });
  return true;
};

const issueOtp = async (target, label) => {
  const otp = generateOtp();
  await Otp.findOneAndUpdate(
    { target },
    { otp, createdAt: new Date() },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Never returned in an HTTP response — console only, for local development.
  console.log('\n==========================================');
  console.log(`[OTP] ${label} code for ${target}: ${otp}  (valid 5 minutes)`);
  console.log('==========================================\n');

  return otp;
};

const generateToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const formatUser = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  college: user.college,
  department: user.department,
  year: user.year,
  phone: user.phone,
  profileImage: user.profileImage,
  role: user.role,
  createdAt: user.createdAt,
});

const roleFor = (email) =>
  process.env.ADMIN_EMAIL && email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()
    ? 'admin'
    : 'student';

// @desc    Register user
// @route   POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password, college, department, year, phone, otp } = req.body;

  if (!name || !email || !password || !college || !department || !year) {
    throw new ApiError(400, 'Name, email, password, college, department and year are required');
  }

  const exists = await User.findOne({ email });
  if (exists) {
    throw new ApiError(400, 'Email already registered');
  }

  // Only demand the code when we can actually deliver one.
  if (otpDeliveryAvailable()) {
    const target = phone || email;
    const isOtpValid = await verifyOtpHelper(target, otp);
    if (!isOtpValid) {
      throw new ApiError(400, 'Invalid or expired OTP. Request a new code and try again.');
    }
  }

  const user = await User.create({
    name,
    email,
    password,
    college,
    department,
    year,
    phone,
    role: roleFor(email),
  });

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: {
      user: formatUser(user),
      token: generateToken(user._id, user.role),
    },
  });
});

// @desc    Login user — returns a token directly when OTP delivery is off,
//          otherwise sends a code and asks the client to verify it.
// @route   POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.matchPassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!otpDeliveryAvailable()) {
    return res.json({
      success: true,
      requiresOTP: false,
      message: 'Login successful',
      data: {
        user: formatUser(user),
        token: generateToken(user._id, user.role),
      },
    });
  }

  const otp = await issueOtp(email, 'login');
  try {
    await sendOtpEmail(email, otp);
  } catch (err) {
    console.error('Failed to send OTP email:', err.message);
  }

  res.json({
    success: true,
    requiresOTP: true,
    message: 'We emailed you a 6-digit code. Enter it to finish signing in.',
  });
});

// @desc    Get profile
// @route   GET /api/auth/profile
const getProfile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: formatUser(req.user) });
});

// @desc    Update profile
// @route   PUT /api/auth/profile
const updateProfile = asyncHandler(async (req, res) => {
  const { name, college, department, year, phone } = req.body;
  const user = req.user;

  if (name !== undefined && String(name).trim()) user.name = String(name).trim();
  if (college !== undefined) user.college = college;
  if (department !== undefined) user.department = department;
  if (year !== undefined) user.year = year;
  if (phone !== undefined) user.phone = phone;

  if (req.file) {
    const uploaded = await uploadImage(req.file.buffer, 'unimart/profiles');
    user.profileImage = uploaded.url;
  }

  await user.save();

  res.json({
    success: true,
    message: 'Profile updated',
    data: formatUser(user),
  });
});

// @desc    Logout (client clears the token)
// @route   POST /api/auth/logout
const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// @desc    Google Sign-in / Registration
// @route   POST /api/auth/google
const googleLogin = asyncHandler(async (req, res) => {
  const { idToken, email: bodyEmail, name: bodyName, profileImage: bodyImage } = req.body;

  let email, name, profileImage, googleId;
  let tokenVerified = false;

  // Real Google ID tokens are always verified against Google's endpoint.
  // Anything else is an offline development shortcut, opt-in only, and must
  // never be reachable in production.
  const isMock = !idToken || String(idToken).startsWith('mock_token_');

  if (!isMock) {
    try {
      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!response.ok) throw new Error('Google rejected the token');
      const payload = await response.json();

      if (!process.env.GOOGLE_CLIENT_ID) {
        throw new Error('Google Sign-In is not configured on this server');
      }
      if (payload.aud !== process.env.GOOGLE_CLIENT_ID) {
        throw new Error('Token audience does not match this application');
      }
      if (payload.email_verified === 'false') {
        throw new Error('Google account email is not verified');
      }
      if (!payload.email) throw new Error('Google did not return an email address');

      email = payload.email;
      name = payload.name || payload.email.split('@')[0];
      profileImage = payload.picture || '';
      googleId = payload.sub;
      tokenVerified = true;
    } catch (err) {
      throw new ApiError(401, `Google token verification failed: ${err.message}`);
    }
  } else {
    if (process.env.ALLOW_MOCK_GOOGLE !== 'true') {
      throw new ApiError(
        401,
        'Google Sign-In is not configured. Sign in with your email and password instead.'
      );
    }

    // Dev-only shortcut. It must never mint a session for an arbitrary address,
    // otherwise it becomes an impersonation hole (e.g. signing in as the admin).
    email = String(bodyEmail || (idToken ? String(idToken).replace('mock_token_', '') : '')).toLowerCase();
    if (!email) throw new ApiError(400, 'Email or Google ID token is required');

    const demoAllowed = (process.env.MOCK_GOOGLE_EMAILS || 'google.demo@college.edu')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (!demoAllowed.includes(email)) {
      throw new ApiError(
        401,
        'Demo Google sign-in only works for the configured demo account. Use email and password.'
      );
    }

    googleId = `local_google_${email.replace(/[@.]/g, '_')}`;
    name = bodyName || 'Google Demo';
    profileImage = bodyImage || '';
  }

  let user = await User.findOne({ email });

  if (user) {
    if (!user.googleId) {
      user.googleId = googleId;
      await user.save();
    }
  } else {
    user = await User.create({
      name,
      email,
      googleId,
      college: 'Global Campus',
      department: 'General Studies',
      year: '1st Year',
      profileImage,
      role: roleFor(email),
    });
  }

  res.status(200).json({
    success: true,
    message: 'Google sign-in successful',
    googleVerified: tokenVerified,
    data: {
      user: formatUser(user),
      token: generateToken(user._id, user.role),
    },
  });
});

// @desc    Send an OTP (registration / password reset)
// @route   POST /api/auth/otp/send
const sendOtp = asyncHandler(async (req, res) => {
  const { email, phone } = req.body;
  if (!email && !phone) throw new ApiError(400, 'Email or phone is required');

  const target = phone || email;
  const otp = await issueOtp(target, 'registration');

  let delivered = false;
  if (email) {
    try {
      await sendOtpEmail(email, otp);
      delivered = true;
    } catch (err) {
      console.error('Failed to send OTP email:', err.message);
    }
  }

  res.status(200).json({
    success: true,
    delivered,
    // Deliberately does NOT include the code.
    message: delivered
      ? `Verification code sent to ${email}`
      : 'Email is not configured on this server, so no code was emailed. Use the code printed in the backend console.',
  });
});

// @desc    Verify a login OTP and return a token
// @route   POST /api/auth/login/verify
const verifyLoginOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) throw new ApiError(400, 'Email and OTP are required');

  const isOtpValid = await verifyOtpHelper(email, otp);
  if (!isOtpValid) throw new ApiError(400, 'Invalid or expired OTP');

  const user = await User.findOne({ email });
  if (!user) throw new ApiError(404, 'User not found');

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: formatUser(user),
      token: generateToken(user._id, user.role),
    },
  });
});

// @desc    Get Google Client ID (empty string when unconfigured)
// @route   GET /api/auth/google/client-id
const getGoogleClientId = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    mockAllowed: process.env.ALLOW_MOCK_GOOGLE === 'true',
  });
});

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  logout,
  googleLogin,
  sendOtp,
  verifyLoginOtp,
  getGoogleClientId,
};
