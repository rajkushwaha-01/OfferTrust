process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_email_verification_secret_32_chars';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Offer } = require('../models/Offer');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
const { EmailVerificationToken } = require('../models/EmailVerificationToken');
const { env, validateRequiredEnv } = require('../config/env');
const {
  resetTestEmailSender,
  setTestEmailSender,
} = require('../services/email.service');

let mongod;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test.afterEach(async () => {
  resetTestEmailSender();
  await Promise.all([
    User.deleteMany({}),
    Offer.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
    EmailVerificationToken.deleteMany({}),
  ]);
});

test('demo mode can register candidates without SMTP when verification is disabled', async () => {
  const originalSettings = {
    nodeEnv: env.NODE_ENV,
    required: env.EMAIL_VERIFICATION_REQUIRED,
    smtpHost: env.SMTP_HOST,
    smtpFrom: env.SMTP_FROM,
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
  };
  env.NODE_ENV = 'development';
  env.EMAIL_VERIFICATION_REQUIRED = false;
  env.SMTP_HOST = '';
  env.SMTP_FROM = '';
  env.MONGODB_URI = 'mongodb://localhost/offertrust-test';
  env.JWT_SECRET = 'test_only_email_verification_secret_32_chars';

  try {
    const registration = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Demo Candidate',
        email: 'demo-candidate@example.edu',
        password: 'Password123',
        role: 'candidate',
      })
      .expect(201);
    assert.equal(registration.body.data.user.emailVerified, true);
    assert.equal(await EmailVerificationToken.countDocuments(), 0);
  } finally {
    env.NODE_ENV = originalSettings.nodeEnv;
    env.EMAIL_VERIFICATION_REQUIRED = originalSettings.required;
    env.SMTP_HOST = originalSettings.smtpHost;
    env.SMTP_FROM = originalSettings.smtpFrom;
    env.MONGODB_URI = originalSettings.mongoUri;
    env.JWT_SECRET = originalSettings.jwtSecret;
  }
});

test('production cannot start with email verification disabled', () => {
  const originalSettings = {
    nodeEnv: env.NODE_ENV,
    required: env.EMAIL_VERIFICATION_REQUIRED,
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
  };
  env.NODE_ENV = 'production';
  env.EMAIL_VERIFICATION_REQUIRED = false;
  env.MONGODB_URI = 'mongodb://localhost/offertrust-test';
  env.JWT_SECRET = 'test_only_email_verification_secret_32_chars';
  try {
    assert.throws(validateRequiredEnv, /EMAIL_VERIFICATION_REQUIRED must be true/);
  } finally {
    env.NODE_ENV = originalSettings.nodeEnv;
    env.EMAIL_VERIFICATION_REQUIRED = originalSettings.required;
    env.MONGODB_URI = originalSettings.mongoUri;
    env.JWT_SECRET = originalSettings.jwtSecret;
  }
});

test('Candidate email verification links an existing offer and notification exactly once', async () => {
  let verificationUrl = '';
  setTestEmailSender(async (message) => {
    verificationUrl = message.verificationUrl;
  });

  const candidate = request.agent(app);
  const registration = await candidate
    .post('/api/auth/register')
    .send({
      name: 'Candidate One',
      email: 'candidate@example.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);
  const candidateId = registration.body.data.user._id;
  assert.equal(registration.body.data.user.emailVerified, false);
  assert.ok(verificationUrl);

  const offer = await Offer.create({
    offerId: 'OT-2026-123456',
    source: 'issued',
    companyName: 'Example Corp',
    candidateId,
    candidateEmail: 'candidate@example.edu',
    jobRole: 'Engineer',
    location: 'Remote',
    ctc: 1200000,
    fixedSalary: 1000000,
    variableSalary: 200000,
    joiningDate: new Date('2026-08-01'),
    expiryDate: new Date('2026-08-15'),
  });
  await Notification.create({
    recipientEmail: 'candidate@example.edu',
    type: 'offer_issued',
    title: 'New offer',
    message: 'A new offer is available.',
    entityType: 'Offer',
    entityId: offer.offerId,
  });

  const beforeVerification = await candidate.get('/api/offers/mine').expect(200);
  assert.equal(beforeVerification.body.data.offers.length, 0);
  const hiddenInbox = await candidate.get('/api/notifications').expect(200);
  assert.equal(hiddenInbox.body.data.notifications.length, 0);
  await candidate.get(`/api/offers/${offer.offerId}/report`).expect(403);
  await candidate
    .patch(`/api/offers/${offer.offerId}/status`)
    .send({ status: 'Accepted' })
    .expect(403);

  const token = new URL(verificationUrl).searchParams.get('token');
  const confirmPage = await request(app)
    .get('/api/auth/verify-email')
    .query({ token })
    .expect(200);
  assert.match(confirmPage.text, /Verify email/);
  const verified = await request(app)
    .post('/api/auth/verify-email')
    .send({ token })
    .expect(200);
  assert.equal(verified.body.data.user.emailVerified, true);

  const linkedOffer = await Offer.findById(offer._id);
  assert.equal(String(linkedOffer.candidateId), candidateId);
  const visibleOffers = await candidate.get('/api/offers/mine').expect(200);
  assert.equal(visibleOffers.body.data.offers.length, 1);
  const visibleInbox = await candidate.get('/api/notifications').expect(200);
  assert.equal(visibleInbox.body.data.notifications.length, 1);
  await candidate
    .patch(`/api/offers/${offer.offerId}/status`)
    .send({ status: 'Accepted' })
    .expect(200);

  await request(app)
    .post('/api/auth/verify-email')
    .send({ token })
    .expect(400);
});

test('Invalid and expired candidate email verification links are rejected', async () => {
  let verificationUrl = '';
  setTestEmailSender(async (message) => {
    verificationUrl = message.verificationUrl;
  });

  const registration = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Candidate Two',
      email: 'candidate2@example.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  await request(app)
    .post('/api/auth/verify-email')
    .send({ token: 'not-a-token' })
    .expect(400);

  const token = new URL(verificationUrl).searchParams.get('token');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await EmailVerificationToken.updateOne(
    { userId: registration.body.data.user._id },
    { $set: { expiresAt: new Date(Date.now() - 1000), tokenHash } }
  );
  await request(app)
    .post('/api/auth/verify-email')
    .send({ token })
    .expect(400);
});
