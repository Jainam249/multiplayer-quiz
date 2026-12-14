const crypto = require('crypto');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const sendOTPEmail = require('../utils/sendEmail');

// Generate a random 6-character unique code starting with #
const generateUniqueCode = () => {
  return '#' + crypto.randomBytes(3).toString('hex').toUpperCase();
};

// Generate 6-digit cryptographically secure OTP
const generateOTP = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

// Auth cookie options supporting cross-origin authentication in production
const getAuthCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
});

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { name, email, password, username } = req.body;

    if (!name || !email || !password || !username) {
      return res.status(400).json({ message: 'Please add all fields' });
    }

    // Validate username rules
    if (!/^[a-zA-Z0-9_]{4,12}$/.test(username) || /^_+$/.test(username)) {
      return res.status(400).json({ message: 'Username must be 4-12 characters, only letters/numbers/underscores, and not just underscores.' });
    }

    const emailLower = email.toLowerCase().trim();

    // Check if user exists (by email or username)
    const userExists = await User.findOne({ $or: [{ email: emailLower }, { username: username.toLowerCase() }] });

    if (userExists) {
      if (userExists.email === emailLower) {
        if (!userExists.isVerified) {
          // Resend OTP for unverified existing user
          const otp = generateOTP();
          userExists.otp = otp;
          userExists.otpExpire = Date.now() + 10 * 60 * 1000;
          await userExists.save();
          try {
            await sendOTPEmail(emailLower, userExists.name, otp);
          } catch (emailErr) {
            console.error('Failed to dispatch OTP to unverified existing user:', emailErr);
            return res.status(502).json({
              message: 'Failed to deliver verification email. Please check your email address or try again later.'
            });
          }
          return res.status(200).json({
            message: 'An unverified account exists with this email. A new verification code has been sent.',
            email: emailLower,
            requiresVerification: true
          });
        }
        return res.status(400).json({ message: 'User already exists' });
      } else {
        return res.status(400).json({ message: 'Username is already taken' });
      }
    }

    // Generate unique user code
    let uniqueCode;
    let codeIsUnique = false;
    while (!codeIsUnique) {
      uniqueCode = generateUniqueCode();
      const codeExists = await User.findOne({ uniqueCode });
      if (!codeExists) codeIsUnique = true;
    }

    const otp = generateOTP();
    const otpExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    const user = await User.create({
      name,
      email: emailLower,
      password,
      username: username.toLowerCase(),
      uniqueCode,
      isVerified: false,
      otp,
      otpExpire
    });

    if (user) {
      // Send verification email
      try {
        await sendOTPEmail(emailLower, name, otp);
      } catch (err) {
        console.error("Email send failed during registration:", err);
        // Rollback user creation so user is not stuck with an unverified account that received no code
        await User.findByIdAndDelete(user._id);
        return res.status(502).json({
          message: 'Failed to send verification email. Please check your email address or try again later.'
        });
      }

      res.status(201).json({
        message: 'Verification code sent to your email!',
        email: user.email,
        requiresVerification: true
      });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Username or email already in use.' });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Verify OTP
// @route   POST /api/auth/verify-otp
// @access  Public
const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and verification code are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+otp +otpExpire');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Account is already verified. Please log in.' });
    }

    if (user.otp !== otp.trim()) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    if (user.otpExpire < Date.now()) {
      return res.status(400).json({ message: 'Verification code has expired. Please request a new one.' });
    }

    // Mark user as verified
    user.isVerified = true;
    user.otp = undefined;
    user.otpExpire = undefined;
    await user.save();

    const token = generateToken(user._id);

    res.cookie('token', token, getAuthCookieOptions());

    res.status(200).json({
      _id: user.id,
      name: user.name,
      username: user.username,
      uniqueCode: user.uniqueCode,
      renamesLeft: user.renamesLeft,
      email: user.email,
      profilePhoto: user.profilePhoto,
      token,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Resend OTP
// @route   POST /api/auth/resend-otp
// @access  Public
const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Account is already verified.' });
    }

    const otp = generateOTP();
    user.otp = otp;
    user.otpExpire = Date.now() + 10 * 60 * 1000;
    await user.save();

    try {
      await sendOTPEmail(user.email, user.name, otp);
    } catch (emailErr) {
      console.error('Failed to dispatch OTP during resend:', emailErr);
      return res.status(502).json({
        message: 'Failed to send verification email. Please try again later.'
      });
    }

    res.status(200).json({ message: 'New verification code sent to your email!' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

    if (user && (await user.matchPassword(password))) {
      if (!user.isVerified) {
        // Send new OTP if not verified
        const otp = generateOTP();
        user.otp = otp;
        user.otpExpire = Date.now() + 10 * 60 * 1000;
        await user.save();
        try {
          await sendOTPEmail(user.email, user.name, otp);
        } catch (err) {
          console.error("Failed to send OTP during unverified login:", err);
          return res.status(502).json({
            message: 'Your account is not verified, but we were unable to send a verification code to your email. Please try again later.'
          });
        }

        return res.status(403).json({
          message: 'Please verify your email before logging in. A new verification code has been sent!',
          email: user.email,
          requiresVerification: true
        });
      }

      const token = generateToken(user._id);

      res.cookie('token', token, getAuthCookieOptions());

      res.json({
        _id: user.id,
        name: user.name,
        username: user.username,
        uniqueCode: user.uniqueCode,
        renamesLeft: user.renamesLeft,
        email: user.email,
        profilePhoto: user.profilePhoto,
        token,
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Logout user / clear auth cookie
// @route   POST /api/auth/logout
// @access  Public
const logoutUser = (req, res) => {
  res.cookie('token', '', {
    ...getAuthCookieOptions(),
    expires: new Date(0),
    maxAge: 0
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

// @desc    Get user data
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .populate('friends', 'name profilePhoto')
      .populate('friendRequests', 'name profilePhoto')
      .lean();

    const initSocket = require('../config/socket');
    const onlineUsers = initSocket.onlineUsers || new Map();

    if (user.friends) {
      user.friends = user.friends.map(friend => ({
        ...friend,
        isOnline: onlineUsers.has(friend._id.toString())
      }));
    }

    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (req.body.profilePhoto) {
      user.profilePhoto = req.body.profilePhoto;
    }

    const updatedUser = await user.save();
    res.status(200).json(updatedUser);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  verifyOTP,
  resendOTP,
  loginUser,
  logoutUser,
  getMe,
  updateProfile,
};
