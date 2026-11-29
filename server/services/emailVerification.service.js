const crypto = require('crypto');
const { EmailVerificationToken } = require('../models/EmailVerificationToken');
const { User } = require('../models/User');
const { Offer } = require('../models/Offer');
const { ConsentRequest } = require('../models/ConsentRequest');
const { Notification } = require('../models/Notification');
const { appendAuditLog } = require('./audit.service');
const {
  assertEmailDeliveryConfigured,
  sendVerificationEmail,
} = require('./email.service');
const AppError = require('../utils/AppError');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function assertValidToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw new AppError('Invalid or expired email verification link', 400);
  }
}

async function createEmailVerification(user) {
  assertEmailDeliveryConfigured();
  const token = crypto.randomBytes(32).toString('hex');
  await EmailVerificationToken.findOneAndUpdate(
    { userId: user._id },
    {
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await sendVerificationEmail(user, token);
}

async function resendEmailVerification(email) {
  assertEmailDeliveryConfigured();
  const user = await User.findOne({
    email: String(email || '').toLowerCase().trim(),
    role: 'candidate',
  });
  if (user && !user.emailVerified) {
    await createEmailVerification(user);
  }
}

async function verifyEmailToken(token) {
  assertValidToken(token);
  const verification = await EmailVerificationToken.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!verification) {
    throw new AppError('Invalid or expired email verification link', 400);
  }

  const user = await User.findById(verification.userId);
  if (!user || user.role !== 'candidate') {
    throw new AppError('Account for this verification link was not found', 404);
  }

  const wasVerified = user.emailVerified;
  if (!wasVerified) {
    user.emailVerified = true;
    await user.save();
  }

  await Promise.all([
    Offer.updateMany(
      { candidateEmail: user.email, source: 'issued' },
      { $set: { candidateId: user._id } }
    ),
    ConsentRequest.updateMany(
      { candidateEmail: user.email },
      { $set: { candidateId: user._id } }
    ),
    Notification.updateMany(
      { recipientEmail: user.email },
      { $set: { recipientId: user._id } }
    ),
  ]);
  await EmailVerificationToken.deleteOne({ _id: verification._id });

  if (!wasVerified) {
    await appendAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'CANDIDATE_EMAIL_VERIFIED',
      entityType: 'User',
      entityId: user._id.toString(),
    });
  }

  return user.toJSON();
}

module.exports = {
  createEmailVerification,
  resendEmailVerification,
  verifyEmailToken,
};
