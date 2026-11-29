const asyncHandler = require('../utils/asyncHandler');
const { COOKIE_NAME } = require('../middleware/auth');
const authService = require('../services/auth.service');

const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.registerUser(req.body);
  res.cookie(COOKIE_NAME, token, authService.getCookieOptions());
  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: { user },
  });
});

const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.loginUser(req.body);
  res.cookie(COOKIE_NAME, token, authService.getCookieOptions());
  res.status(200).json({
    success: true,
    message: 'Signed in successfully',
    data: { user },
  });
});

const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  res.status(200).json({
    success: true,
    message: 'Signed out successfully',
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user.toJSON() },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateCurrentUserProfile(req.user._id, req.body);
  res.status(200).json({
    success: true,
    message: 'Profile updated',
    data: { user },
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
};
