const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const COOKIE_NAME = 'offertrust_token';

/**
 * Verifies the `offertrust_token` httpOnly JWT cookie and attaches the active
 * User document to `req.user`.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 * @throws {AppError} 401 when token is missing, invalid, expired, or user is inactive.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    throw new AppError('Authentication required', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch (_err) {
    throw new AppError('Invalid or expired authentication session', 401);
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new AppError('User account is unavailable or deactivated', 401);
  }

  req.user = user;
  next();
});

module.exports = { authenticate, COOKIE_NAME };
