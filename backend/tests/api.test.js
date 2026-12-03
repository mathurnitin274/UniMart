const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Otp = require('../models/Otp');
const User = require('../models/User');

process.env.JWT_SECRET = 'test-secret-key-for-unimart';
process.env.JWT_EXPIRES_IN = '1d';

// The test process must not inherit whatever real mail credentials sit in
// backend/.env — otherwise OTP delivery flips on and the login tests, which
// assume the direct-token path, start failing.
delete process.env.EMAIL_USER;
delete process.env.EMAIL_PASS;
delete process.env.EMAIL_HOST;
delete process.env.EMAIL_SERVICE;

// Google mock sign-in is a dev feature; keep it on for the auth tests.
process.env.ALLOW_MOCK_GOOGLE = 'true';
process.env.MOCK_GOOGLE_EMAILS = 'newgoogle@college.edu,google.demo@college.edu';
process.env.GOOGLE_CLIENT_ID = '';

let mongoServer;
let app;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
  app = require('../server');

  // server.js runs dotenv.config(), which re-reads backend/.env and puts the
  // real mail credentials back. Clear them again so the auth tests exercise
  // the direct-token path rather than the OTP path.
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_PASS;
  delete process.env.EMAIL_HOST;
  delete process.env.EMAIL_SERVICE;
});

after(async () => {
  await mongoose.connection.close();
  if (mongoServer) await mongoServer.stop();
});

describe('UniMart API', () => {
  let token;
  let userId;
  let productId;
  let sellerToken;
  let sellerId;
  let chatId;

  it('GET /api/health returns 200', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('POST /api/auth/register creates user with valid OTP', async () => {
    await request(app).post('/api/auth/otp/send').send({
      email: 'test@college.edu',
      phone: '9876543210',
    });

    const otpRecord = await Otp.findOne({ target: '9876543210' });
    assert.ok(otpRecord);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'test@college.edu',
      password: 'secret123',
      college: 'Test College',
      department: 'CS',
      year: '3rd',
      phone: '9876543210',
      otp: otpRecord.otp,
    });

    assert.equal(res.status, 201);
    assert.ok(res.body.data.token);
    token = res.body.data.token;
    userId = res.body.data.user.id;
  });

  it('POST /api/auth/login completes with a token (OTP-gated only when mail is configured)', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'test@college.edu',
      password: 'secret123',
    });

    assert.equal(loginRes.status, 200);

    // With no mail transport configured the API returns the token directly;
    // otherwise it issues a code and the client must verify it.
    if (!loginRes.body.requiresOTP) {
      assert.ok(loginRes.body.data.token);
      return;
    }

    const otpRecord = await Otp.findOne({ target: 'test@college.edu' });
    assert.ok(otpRecord);

    const verifyRes = await request(app).post('/api/auth/login/verify').send({
      email: 'test@college.edu',
      otp: otpRecord.otp,
    });

    assert.equal(verifyRes.status, 200);
    assert.ok(verifyRes.body.data.token);
  });

  it('POST /api/auth/google rejects a mock sign-in for a non-demo address', async () => {
    const res = await request(app).post('/api/auth/google').send({
      email: 'attacker@evil.com',
      name: 'Attacker',
      idToken: 'mock_token_attacker@evil.com',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(await User.findOne({ email: 'attacker@evil.com' }), null);
  });

  it('POST /api/auth/google rejects an unverifiable ID token', async () => {
    const res = await request(app).post('/api/auth/google').send({
      idToken: 'eyJhbGciOiJSUzI1NiJ9.eyJlbWFpbCI6ImZha2VAZXZpbC5jb20ifQ.sig',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('POST /api/auth/google registers a new user with the demo mock token', async () => {
    const res = await request(app).post('/api/auth/google').send({
      email: 'newgoogle@college.edu',
      name: 'New Google User',
      idToken: 'mock_token_newgoogle@college.edu',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.googleVerified, false);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'newgoogle@college.edu');
    assert.equal(res.body.data.user.college, 'Global Campus');
  });

  it('POST /api/auth/google logins an existing user with the demo mock token', async () => {
    const res = await request(app).post('/api/auth/google').send({
      email: 'newgoogle@college.edu',
      name: 'New Google User',
      idToken: 'mock_token_newgoogle@college.edu',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'newgoogle@college.edu');
  });

  it('GET /api/auth/profile requires auth', async () => {
    const res = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.email, 'test@college.edu');
  });

  it('registers seller for product tests', async () => {
    await request(app).post('/api/auth/otp/send').send({
      email: 'seller@college.edu',
    });

    const otpRecord = await Otp.findOne({ target: 'seller@college.edu' });
    assert.ok(otpRecord);

    const res = await request(app).post('/api/auth/register').send({
      name: 'Seller User',
      email: 'seller@college.edu',
      password: 'secret123',
      college: 'Test College',
      department: 'EE',
      year: '4th',
      otp: otpRecord.otp,
    });

    assert.equal(res.status, 201);
    sellerToken = res.body.data.token;
    sellerId = res.body.data.user.id;
  });

  it('POST /api/products creates product', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        title: 'Dell Laptop',
        description: 'Good condition laptop for students',
        category: 'Electronics',
        price: 22000,
        condition: 'Good',
        specifications: '8GB RAM, 512GB SSD',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.title, 'Dell Laptop');
    productId = res.body.data._id;
  });

  it('GET /api/products lists products', async () => {
    const res = await request(app).get('/api/products');
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
    assert.ok(res.body.pagination);
  });

  it('GET /api/products/:id returns product', async () => {
    const res = await request(app).get(`/api/products/${productId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.title, 'Dell Laptop');
  });

  it('POST /api/wishlist/:productId adds item', async () => {
    const res = await request(app)
      .post(`/api/wishlist/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 201);
  });

  it('GET /api/wishlist returns items', async () => {
    const res = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
  });

  it('POST /api/chat creates thread', async () => {
    const res = await request(app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId, sellerId });

    assert.equal(res.status, 201);
    chatId = res.body.data._id;
  });

  it('POST /api/chat/message sends message', async () => {
    const res = await request(app)
      .post('/api/chat/message')
      .set('Authorization', `Bearer ${token}`)
      .send({ chatId, message: 'Is this still available?' });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.message, 'Is this still available?');
  });

  it('GET /api/chat/:chatId/messages returns messages', async () => {
    const res = await request(app)
      .get(`/api/chat/${chatId}/messages`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
  });

  it('DELETE /api/wishlist/:productId removes item', async () => {
    const res = await request(app)
      .delete(`/api/wishlist/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
  });

  it('POST /api/ai/generate fails if unauthorized', async () => {
    const res = await request(app)
      .post('/api/ai/generate')
      .send({
        title: 'Dell Laptop',
        condition: 'Good',
        usage: '1 Year',
        specifications: '8GB RAM, 256GB SSD',
      });
    assert.equal(res.status, 401);
  });

  it('POST /api/ai/generate succeeds with valid payload and token', async () => {
    const res = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Dell Laptop',
        condition: 'Good',
        usage: '1 Year',
        specifications: '8GB RAM, 256GB SSD',
      });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.description);
    assert.ok(res.body.data.priceRange);
    assert.equal(res.body.data.category, 'Electronics');
  });

  it('POST /api/tickets creates a ticket', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Need help with login',
        description: 'I cannot log in on my phone.',
        category: 'Account Access',
        priority: 'High'
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, 'Need help with login');
    productId = res.body.data._id; // reuse productId variable for ticketId temporarily
  });

  it('GET /api/tickets retrieves user tickets', async () => {
    const res = await request(app)
      .get('/api/tickets')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.length > 0);
  });

  it('GET /api/tickets/:id retrieves single ticket details', async () => {
    const res = await request(app)
      .get(`/api/tickets/${productId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, 'Need help with login');
  });

  it('POST /api/tickets/:id/responses adds a response', async () => {
    const res = await request(app)
      .post(`/api/tickets/${productId}/responses`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        message: 'Still having issues.'
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.responses[0].message, 'Still having issues.');
  });

  it('POST /api/auth/logout returns success', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });
});
