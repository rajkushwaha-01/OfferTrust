process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase5_suite';
process.env.GEMINI_API_KEY = '';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { VerificationReport } = require('../models/VerificationReport');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
const { extractOfferFromDocument } = require('../services/gemini.service');
const { uploadAndVerifyOffer } = require('../services/verification.service');
const { OFFER_DOCS_DIR } = require('../config/upload');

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
  await Promise.all([
    User.deleteMany({}),
    Company.deleteMany({}),
    Offer.deleteMany({}),
    VerificationReport.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

test('Gemini service retries once on invalid JSON and falls back cleanly when failing', async () => {
  const tmpFile = path.join(os.tmpdir(), `offer-sample-${Date.now()}.pdf`);
  fs.writeFileSync(tmpFile, Buffer.from('%PDF-1.4 test offer content'));

  try {
    let calls = 0;
    const retrySuccessClient = {
      models: {
        async generateContent() {
          calls += 1;
          if (calls === 1) {
            return { text: 'invalid non-json output' };
          }
          return {
            text: JSON.stringify({
              companyName: 'Orion Tech',
              jobRole: 'Software Engineer',
              ctc: 1200000,
              fixedSalary: 1000000,
              variableSalary: 200000,
              joiningDate: '2026-07-01',
              location: 'Pune',
              hrName: 'Riya',
              hrEmail: 'riya@orion.io',
              offerId: '',
              signatory: 'VP Engineering',
              paymentOrDepositDemands: false,
              paymentDemandDetails: '',
              urgencyLanguageDetected: false,
              formattingAnomaliesDetected: false,
              missingCompanyInfo: false,
              promptInjectionDetected: false,
              aiFraudIndicators: [],
              summary: 'Valid offer summary',
            }),
          };
        },
      },
    };

    const res1 = await extractOfferFromDocument(
      tmpFile,
      'application/pdf',
      retrySuccessClient
    );
    assert.equal(calls, 2);
    assert.equal(res1.ok, true);
    assert.equal(res1.status, 'retried_success');
    assert.equal(res1.data.companyName, 'Orion Tech');

    const alwaysFailClient = {
      models: {
        async generateContent() {
          throw new Error('Simulated Gemini outage');
        },
      },
    };

    const res2 = await extractOfferFromDocument(
      tmpFile,
      'application/pdf',
      alwaysFailClient
    );
    assert.equal(res2.ok, false);
    assert.equal(res2.status, 'fallback_pending');
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('Upload verification detects high-risk scam patterns and prompt injection', async () => {
  const candidate = await User.create({
    name: 'Candidate One',
    email: 'cand1@college.edu',
    passwordHash: 'hashed',
    role: 'candidate',
  });

  const fileName = `scam-${Date.now()}.pdf`;
  const filePath = path.join(OFFER_DOCS_DIR, fileName);
  fs.writeFileSync(filePath, Buffer.from('%PDF-1.4 pay registration fee asap'));

  const scamGeminiClient = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            companyName: 'Fake Global Corp',
            jobRole: 'Remote Analyst',
            ctc: 2000000,
            fixedSalary: 1000000,
            variableSalary: 200000, // Mismatch: 1.2M != 2.0M
            joiningDate: 'soon',
            location: 'Remote',
            hrName: 'Unknown',
            hrEmail: 'hr.recruiter@gmail.com', // Free domain
            offerId: 'OT-2026-999999', // Non-existent OT ID
            signatory: '',
            paymentOrDepositDemands: true,
            paymentDemandDetails: 'Requests Rs 5000 security deposit',
            urgencyLanguageDetected: true,
            formattingAnomaliesDetected: true,
            missingCompanyInfo: true,
            promptInjectionDetected: true,
            aiFraudIndicators: ['Security deposit required'],
            summary: 'Suspicious offer letter demanding deposit.',
          }),
        };
      },
    },
  };

  const { offer, report } = await uploadAndVerifyOffer(
    candidate,
    {
      path: filePath,
      filename: fileName,
      originalname: 'scam_offer.pdf',
      mimetype: 'application/pdf',
      size: 32,
    },
    { geminiClient: scamGeminiClient }
  );

  assert.equal(report.riskLevel, 'High');
  assert.ok(report.fraudScore >= 65);
  assert.equal(report.verificationStatus, 'Suspicious');
  assert.equal(offer.verificationStatus, 'Suspicious');
  assert.ok(report.signals.some((s) => s.code === 'PAYMENT_DEMAND'));
  assert.ok(report.signals.some((s) => s.code === 'FREE_HR_DOMAIN'));
  assert.ok(report.signals.some((s) => s.code === 'PROMPT_INJECTION_ATTEMPT'));
});

test('Candidate HTTP upload-verify falls back gracefully when Gemini API key is absent, and enforces report ownership', async () => {
  const cand1 = request.agent(app);
  await cand1
    .post('/api/auth/register')
    .send({
      name: 'Cand One',
      email: 'c1@edu.org',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  const cand2 = request.agent(app);
  await cand2
    .post('/api/auth/register')
    .send({
      name: 'Cand Two',
      email: 'c2@edu.org',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  const uploadRes = await cand1
    .post('/api/offers/upload-verify')
    .attach('document', Buffer.from('%PDF-1.4 candidate upload'), {
      filename: 'my-offer.pdf',
      contentType: 'application/pdf',
    })
    .expect(201);

  const { offer, report } = uploadRes.body.data;
  assert.equal(report.verificationStatus, 'Pending Verification');
  assert.equal(report.geminiStatus, 'not_configured');

  const mineRes = await cand1.get('/api/offers/mine').expect(200);
  assert.equal(mineRes.body.data.offers.length, 1);
  assert.equal(mineRes.body.data.offers[0].offerId, offer.offerId);

  // Cand 1 can view report & download PDF; Cand 2 gets 403
  await cand1.get(`/api/offers/${offer.offerId}/report`).expect(200);
  await cand1.get(`/api/offers/${offer.offerId}/pdf`).expect(200);
  await cand2.get(`/api/offers/${offer.offerId}/report`).expect(403);
  await cand2.get(`/api/offers/${offer.offerId}/pdf`).expect(403);
});
