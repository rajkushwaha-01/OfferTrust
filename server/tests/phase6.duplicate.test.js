process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase6_suite';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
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
const { uploadAndVerifyOffer } = require('../services/verification.service');
const { detectOfferDuplicates } = require('../services/duplicate.service');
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

test('Exact hash match shows reference to owner and redacts peer candidate details', async () => {
  const candA = await User.create({
    name: 'Alice',
    email: 'alice@edu.org',
    passwordHash: 'hash',
    role: 'candidate',
  });
  const candB = await User.create({
    name: 'Bob',
    email: 'bob@edu.org',
    passwordHash: 'hash',
    role: 'candidate',
  });

  const sharedBytes = Buffer.from('%PDF-1.4 identical duplicate offer document');
  const f1 = `dup1-${Date.now()}.pdf`;
  const f2 = `dup2-${Date.now()}.pdf`;
  const f3 = `dup3-${Date.now()}.pdf`;
  fs.writeFileSync(path.join(OFFER_DOCS_DIR, f1), sharedBytes);
  fs.writeFileSync(path.join(OFFER_DOCS_DIR, f2), sharedBytes);
  fs.writeFileSync(path.join(OFFER_DOCS_DIR, f3), sharedBytes);

  const mockClient = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            companyName: 'Nova Cloud',
            jobRole: 'Platform Engineer',
            ctc: 1600000,
            fixedSalary: 1400000,
            variableSalary: 200000,
            joiningDate: '2026-08-01',
            location: 'Bengaluru',
            hrName: 'HR',
            hrEmail: 'hr@novacloud.io',
            offerId: '',
            signatory: 'Director',
            paymentOrDepositDemands: false,
            paymentDemandDetails: '',
            urgencyLanguageDetected: false,
            formattingAnomaliesDetected: false,
            missingCompanyInfo: false,
            promptInjectionDetected: false,
            aiFraudIndicators: [],
            summary: 'Offer letter',
          }),
        };
      },
    },
  };

  // Alice uploads first
  const resA1 = await uploadAndVerifyOffer(
    candA,
    {
      path: path.join(OFFER_DOCS_DIR, f1),
      filename: f1,
      originalname: 'offer.pdf',
      mimetype: 'application/pdf',
      size: sharedBytes.length,
    },
    { geminiClient: mockClient }
  );

  // Alice uploads again -> sees reference to her own offer
  const resA2 = await uploadAndVerifyOffer(
    candA,
    {
      path: path.join(OFFER_DOCS_DIR, f2),
      filename: f2,
      originalname: 'offer-copy.pdf',
      mimetype: 'application/pdf',
      size: sharedBytes.length,
    },
    { geminiClient: mockClient }
  );

  const hashMatchForAlice = resA2.report.duplicates.find(
    (d) => d.matchType === 'exact_hash'
  );
  assert.ok(hashMatchForAlice);
  assert.equal(hashMatchForAlice.redacted, false);
  assert.equal(hashMatchForAlice.reference.offerId, resA1.offer.offerId);

  // Bob uploads identical bytes -> MUST NOT see Alice's offerId/company/role
  const resB = await uploadAndVerifyOffer(
    candB,
    {
      path: path.join(OFFER_DOCS_DIR, f3),
      filename: f3,
      originalname: 'stolen-offer.pdf',
      mimetype: 'application/pdf',
      size: sharedBytes.length,
    },
    { geminiClient: mockClient }
  );

  const hashMatchForBob = resB.report.duplicates.find(
    (d) => d.matchType === 'exact_hash'
  );
  assert.ok(hashMatchForBob);
  assert.equal(hashMatchForBob.severity, 'critical');
  assert.equal(hashMatchForBob.redacted, true);
  assert.equal(hashMatchForBob.reference, null);
});

test('Reused Offer ID, exact (candidate, company, role), and fuzzy matching work accurately', async () => {
  const candA = await User.create({
    name: 'Rohan Mehta',
    email: 'rohan@college.edu',
    passwordHash: 'hash',
    role: 'candidate',
    emailVerified: true,
  });
  const candB = await User.create({
    name: 'Sneha Rao',
    email: 'sneha@college.edu',
    passwordHash: 'hash',
    role: 'candidate',
    emailVerified: true,
  });

  await Offer.create({
    offerId: 'OT-2026-777111',
    source: 'issued',
    companyName: 'Apex Systems Pvt Ltd',
    candidateId: candA._id,
    candidateEmail: 'rohan@college.edu',
    candidateName: 'Rohan Mehta',
    jobRole: 'Software Engineer',
    location: 'Pune',
    ctc: 1500000,
    fixedSalary: 1300000,
    variableSalary: 200000,
    joiningDate: new Date('2026-07-01'),
    expiryDate: new Date('2026-06-15'),
  });

  // 1. Reused Offer ID by Sneha -> critical & redacted
  const reusedCheck = await detectOfferDuplicates({
    claimedOfferId: 'OT-2026-777111',
    candidateEmail: 'sneha@college.edu',
    candidateName: 'Sneha Rao',
    companyName: 'Apex Systems Pvt Ltd',
    jobRole: 'Software Engineer',
    ctc: 1500000,
    viewerUser: candB,
  });
  const reusedFinding = reusedCheck.find((d) => d.matchType === 'reused_offer_id');
  assert.ok(reusedFinding);
  assert.equal(reusedFinding.severity, 'critical');
  assert.equal(reusedFinding.redacted, true);
  assert.equal(reusedFinding.reference, null);

  // 2. Exact candidate + company + role for Rohan -> detected & visible to Rohan
  const exactCcr = await detectOfferDuplicates({
    candidateEmail: 'rohan@college.edu',
    candidateName: 'Rohan Mehta',
    companyName: 'Apex Systems Pvt Ltd',
    jobRole: 'Software Engineer',
    ctc: 1500000,
    viewerUser: candA,
  });
  const exactFinding = exactCcr.find(
    (d) => d.matchType === 'same_candidate_company_role'
  );
  assert.ok(exactFinding);
  assert.equal(exactFinding.redacted, false);
  assert.equal(exactFinding.reference.offerId, 'OT-2026-777111');

  // 3. Fuzzy match (slightly varied company name, role, and CTC) for Rohan
  const fuzzyCheck = await detectOfferDuplicates({
    candidateEmail: 'rohan@college.edu',
    candidateName: 'Rohan Mehta',
    companyName: 'Apex Systems',
    jobRole: 'Software Engineer II',
    ctc: 1550000,
    viewerUser: candA,
  });
  const fuzzyFinding = fuzzyCheck.find((d) => d.matchType === 'fuzzy_match');
  assert.ok(fuzzyFinding);
  assert.ok(fuzzyFinding.similarityScore >= 72);
  assert.equal(fuzzyFinding.reference.offerId, 'OT-2026-777111');

  // 4. HTTP endpoint check
  const candAAgent = request.agent(app);
  await candAAgent
    .post('/api/auth/login')
    .send({ email: 'rohan@college.edu', password: 'Password123' })
    .expect(401); // hash wasn't real bcrypt; verify endpoint blocks unauthenticated
  await request(app).get('/api/offers/OT-2026-777111/duplicates').expect(401);
});
