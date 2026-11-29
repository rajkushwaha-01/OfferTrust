const nodemailer = require('nodemailer');
const { env } = require('../config/env');
const AppError = require('../utils/AppError');

let testEmailSender = null;

function assertEmailDeliveryConfigured() {
  if (env.NODE_ENV === 'test') return;
  if (!env.SMTP_HOST || !env.SMTP_FROM) {
    throw new AppError('Candidate email verification is not configured', 503);
  }
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) {
    throw new AppError('SMTP_USER and SMTP_PASS must be configured together', 503);
  }
  let apiUrl;
  try {
    apiUrl = new URL(env.API_BASE_URL);
  } catch (_error) {
    throw new AppError('API_BASE_URL must be an absolute HTTP(S) URL', 503);
  }
  if (
    !['http:', 'https:'].includes(apiUrl.protocol) ||
    (env.NODE_ENV === 'production' && apiUrl.protocol !== 'https:')
  ) {
    throw new AppError('API_BASE_URL must use HTTPS in production', 503);
  }
}

async function sendVerificationEmail(user, token) {
  assertEmailDeliveryConfigured();
  const verificationUrl = new URL('/api/auth/verify-email', env.API_BASE_URL);
  verificationUrl.searchParams.set('token', token);

  if (env.NODE_ENV === 'test') {
    if (testEmailSender) {
      await testEmailSender({ email: user.email, verificationUrl: verificationUrl.toString() });
    }
    return;
  }

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
    requireTLS: env.NODE_ENV === 'production' && env.SMTP_PORT !== 465,
    ...(env.SMTP_USER
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : {}),
  });

  try {
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: user.email,
      subject: 'Verify your OfferTrust email',
      text: `Verify your email address within 24 hours: ${verificationUrl.toString()}`,
      html: `<p>Verify your email address within 24 hours.</p><p><a href="${verificationUrl.toString()}">Verify email</a></p>`,
    });
  } catch (error) {
    console.error('OfferTrust verification email delivery failed:', error.code || 'SMTP_ERROR');
    throw new AppError('Unable to send verification email. Please try again later.', 503);
  }
}

function setTestEmailSender(sender) {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Test email sender can only be set in test mode');
  }
  testEmailSender = sender;
}

function resetTestEmailSender() {
  testEmailSender = null;
}

module.exports = {
  assertEmailDeliveryConfigured,
  sendVerificationEmail,
  setTestEmailSender,
  resetTestEmailSender,
};
