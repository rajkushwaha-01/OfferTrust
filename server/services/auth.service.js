const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { env } = require('../config/env');
const { appendAuditLog } = require('./audit.service');
const AppError = require('../utils/AppError');

const SALT_ROUNDS = 12;

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

async function registerUser(payload) {
  const email = payload.email.toLowerCase().trim();
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(payload.password, SALT_ROUNDS);

  const user = await User.create({
    name: payload.name.trim(),
    email,
    passwordHash,
    role: payload.role,
    hrApprovalStatus: payload.role === 'hr' ? 'pending' : 'not_applicable',
    profile: {
      collegeName: payload.collegeName || '',
      branch: payload.branch || '',
      rollNumber: payload.rollNumber || '',
      graduationYear: payload.graduationYear || null,
      department: payload.department || '',
      designation: payload.designation || '',
      requestedCompanyName: payload.requestedCompanyName || '',
    },
  });

  const token = signAuthToken(user);
  return { user: user.toJSON(), token };
}

async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact support.', 403);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id.toString(),
    companyId: user.companyId || null,
    metadata: { role: user.role },
  });

  const token = signAuthToken(user);
  return { user: user.toJSON(), token };
}

async function updateCurrentUserProfile(userId, updates) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (updates.name !== undefined) {
    user.name = updates.name.trim();
  }

  const profileFields = [
    'collegeName',
    'branch',
    'rollNumber',
    'graduationYear',
    'department',
    'designation',
  ];
  for (const field of profileFields) {
    if (updates[field] !== undefined) {
      user.profile[field] = updates[field];
    }
  }

  await user.save();
  return user.toJSON();
}

module.exports = {
  registerUser,
  loginUser,
  updateCurrentUserProfile,
  getCookieOptions,
};
