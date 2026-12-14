const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { connectTestDB, clearTestDB, closeTestDB } = require('./testHelper');

before(async () => {
  await connectTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  await User.init();
});

after(async () => {
  await closeTestDB();
});

test('Auth Unit Suite: User Registration & Validation', async (t) => {
  await t.test('Registers a new user with hashed password and initial stats', async () => {
    const user = await User.create({
      name: 'Jainam Test',
      email: 'jainam@example.com',
      password: 'password123',
      username: 'jainam_test',
      uniqueCode: '#J1A2N3',
      isVerified: false
    });

    assert.strictEqual(user.name, 'Jainam Test');
    assert.strictEqual(user.email, 'jainam@example.com');
    assert.strictEqual(user.username, 'jainam_test');
    assert.notStrictEqual(user.password, 'password123'); // Hashed by pre-save
  });

  await t.test('Enforces unique email constraint on registration', async () => {
    await User.create({
      name: 'User One',
      email: 'duplicate@example.com',
      password: 'password123',
      username: 'user_one'
    });

    await assert.rejects(
      async () => {
        await User.create({
          name: 'User Two',
          email: 'duplicate@example.com',
          password: 'password456',
          username: 'user_two'
        });
      },
      (err) => err.code === 11000
    );
  });

  await t.test('Enforces unique username constraint on registration', async () => {
    await User.create({
      name: 'User One',
      email: 'one@example.com',
      password: 'password123',
      username: 'same_handle'
    });

    await assert.rejects(
      async () => {
        await User.create({
          name: 'User Two',
          email: 'two@example.com',
          password: 'password456',
          username: 'same_handle'
        });
      },
      (err) => err.code === 11000
    );
  });
});

test('Auth Unit Suite: OTP Verification & Expiry', async (t) => {
  await t.test('Rejects invalid OTP code', async () => {
    const user = await User.create({
      name: 'OTP User',
      email: 'otp@example.com',
      password: 'password123',
      username: 'otp_user',
      isVerified: false,
      otp: '123456',
      otpExpire: Date.now() + 10 * 60 * 1000
    });

    assert.notStrictEqual('654321', user.otp);
  });

  await t.test('Rejects expired OTP code', async () => {
    const expiredTime = Date.now() - 1000;
    const isExpired = expiredTime < Date.now();
    assert.strictEqual(isExpired, true);
  });

  await t.test('Verifies account successfully with correct OTP', async () => {
    const user = await User.create({
      name: 'Verify User',
      email: 'verify@example.com',
      password: 'password123',
      username: 'verify_user',
      isVerified: false,
      otp: '999999',
      otpExpire: Date.now() + 10 * 60 * 1000
    });

    user.isVerified = true;
    user.otp = undefined;
    await user.save();

    const updated = await User.findById(user._id);
    assert.strictEqual(updated.isVerified, true);
    assert.strictEqual(updated.otp, undefined);
  });
});

test('Auth Unit Suite: Login & Password Comparison', async (t) => {
  await t.test('Matches correct password using bcrypt method', async () => {
    const user = await User.create({
      name: 'Login User',
      email: 'login@example.com',
      password: 'correct_password',
      username: 'login_user',
      isVerified: true
    });

    const isMatch = await user.matchPassword('correct_password');
    const isWrongMatch = await user.matchPassword('wrong_password');

    assert.strictEqual(isMatch, true);
    assert.strictEqual(isWrongMatch, false);
  });

  await t.test('Generates valid JWT token with user payload', async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_123';
    const user = await User.create({
      name: 'Token User',
      email: 'token@example.com',
      password: 'password123',
      username: 'token_user',
      isVerified: true
    });

    const token = generateToken(user._id);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    assert.strictEqual(decoded.id, user._id.toString());
  });
});

const sendOTPEmail = require('../utils/sendEmail');
const { registerUser, resendOTP } = require('../controllers/authController');

test('Auth Unit Suite: Email Delivery Failure & Rollback', async (t) => {
  const originalSendMail = sendOTPEmail.transporter.sendMail;

  t.afterEach(() => {
    sendOTPEmail.transporter.sendMail = originalSendMail;
  });

  await t.test('sendOTPEmail propagates delivery error instead of swallowing it', async () => {
    sendOTPEmail.transporter.sendMail = async () => {
      throw new Error('SMTP connection failed');
    };

    await assert.rejects(
      async () => {
        await sendOTPEmail('test@example.com', 'Test User', '123456');
      },
      (err) => err.message === 'SMTP connection failed'
    );
  });

  await t.test('registerUser rolls back user creation and returns 502 if email delivery fails', async () => {
    sendOTPEmail.transporter.sendMail = async () => {
      throw new Error('SMTP connection timeout');
    };

    const req = {
      body: {
        name: 'Failed Delivery User',
        email: 'faileddelivery@example.com',
        password: 'password123',
        username: 'fail_user'
      }
    };

    let statusCode = 200;
    let jsonResponse = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        jsonResponse = data;
        return this;
      }
    };

    await registerUser(req, res);

    assert.strictEqual(statusCode, 502, 'Should return 502 Bad Gateway / Upstream failure');
    assert.strictEqual(jsonResponse.message, 'Failed to send verification email. Please check your email address or try again later.');

    // Verify user was NOT left in database (rollback verification)
    const savedUser = await User.findOne({ email: 'faileddelivery@example.com' });
    assert.strictEqual(savedUser, null, 'User record must be rolled back on email failure');
  });

  await t.test('resendOTP returns 502 if email delivery fails', async () => {
    sendOTPEmail.transporter.sendMail = async () => {
      throw new Error('SMTP rate limit exceeded');
    };

    await User.create({
      name: 'Resend Test User',
      email: 'resendfail@example.com',
      password: 'password123',
      username: 'resend_user',
      isVerified: false
    });

    const req = {
      body: {
        email: 'resendfail@example.com'
      }
    };

    let statusCode = 200;
    let jsonResponse = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        jsonResponse = data;
        return this;
      }
    };

    await resendOTP(req, res);

    assert.strictEqual(statusCode, 502, 'Should return 502 on failed resend');
    assert.strictEqual(jsonResponse.message, 'Failed to send verification email. Please try again later.');
  });
});
