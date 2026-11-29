const asyncHandler = require('../utils/asyncHandler');
const { COOKIE_NAME } = require('../middleware/auth');
const authService = require('../services/auth.service');
const emailVerificationService = require('../services/emailVerification.service');

const grantPlacementCoordinator = asyncHandler(async (req, res) => {
  const user = await authService.grantPlacementCoordinator(
    req.params.userId,
    req.user
  );
  res.status(200).json({
    success: true,
    message: 'Placement Coordinator role granted',
    data: { user },
  });
});

const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.registerUser(req.body);
  res.cookie(COOKIE_NAME, token, authService.getCookieOptions());
  res.status(201).json({
    success: true,
    message:
      user.role === 'candidate' && !user.emailVerified
        ? 'Account created. Verify your email to access offers addressed to you.'
        : 'Account created successfully',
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

const showEmailVerification = asyncHandler(async (req, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.type('html').send(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Verify OfferTrust email</title><body><main><h1>Verify your email</h1><p>Confirm this address to access offers sent to it.</p><form method="post" action="/api/auth/verify-email"><input type="hidden" name="token" value="${req.query.token}"><button type="submit">Verify email</button></form></main></body></html>`
  );
});

const verifyEmail = asyncHandler(async (req, res) => {
  const user = await emailVerificationService.verifyEmailToken(req.body.token);
  res.status(200).json({
    success: true,
    message: 'Email verified successfully',
    data: { user },
  });
});

const resendEmailVerification = asyncHandler(async (req, res) => {
  await emailVerificationService.resendEmailVerification(req.body.email);
  res.status(200).json({
    success: true,
    message: 'If an unverified candidate account exists for that email, a verification link has been sent.',
  });
});

module.exports = {
  grantPlacementCoordinator,
  register,
  login,
  logout,
  getMe,
  updateProfile,
  showEmailVerification,
  verifyEmail,
  resendEmailVerification,
};
