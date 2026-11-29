process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase3_suite';
process.env.PUBLIC_APP_URL = 'http://localhost:5173';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
const { GENERATED_PDFS_DIR } = require('../config/upload');
const { sha256File } = require('../services/hash.service');
const { verifyAuditChainIntegrity } = require('../services/audit.service');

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
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

async function setupVerifiedCompanyAndHr(domain = 'veritas.io', name = 'Veritas Labs') {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/register')
    .send({
      name: 'Company Admin',
      email: `admin@${domain}`,
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);

  const compRes = await adminAgent
    .post('/api/companies/register')
    .field('name', name)
    .field('officialDomain', domain)
    .attach('verificationDocument', Buffer.from('%PDF-1.4 cert'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const companyId = compRes.body.data.company._id;

  const passwordHash = await bcrypt.hash('RootPass123', 10);
  await User.findOneAndUpdate(
    { email: 'root@offertrust.local' },
    {
      name: 'Platform Admin',
      email: 'root@offertrust.local',
      passwordHash,
      role: 'platform_admin',
    },
    { upsert: true, new: true }
  );

  const platformAgent = request.agent(app);
  await platformAgent
    .post('/api/auth/login')
    .send({ email: 'root@offertrust.local', password: 'RootPass123' })
    .expect(200);

  await platformAgent
    .patch(`/api/companies/${companyId}/review`)
    .send({ status: 'verified', decisionReason: 'Verified for issuance' })
    .expect(200);

  const hrAgent = request.agent(app);
  const hrReg = await hrAgent
    .post('/api/auth/register')
    .send({
      name: 'HR Manager',
      email: `hr@${domain}`,
      password: 'Password123',
      role: 'hr',
    })
    .expect(201);

  await hrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId, designation: 'Hiring Lead' })
    .expect(200);

  await adminAgent
    .patch(`/api/companies/hr/${hrReg.body.data.user._id}/review`)
    .send({ status: 'approved' })
    .expect(200);

  return { adminAgent, hrAgent, companyId };
}

test('Offer issuance validates CTC math, generates QR PDF, SHA-256, notification, audit chain, and PDF access control', async () => {
  const { adminAgent, hrAgent } = await setupVerifiedCompanyAndHr();

  const candidateAgent = request.agent(app);
  const candidateReg = await candidateAgent
    .post('/api/auth/register')
    .send({
      name: 'Neha Verma',
      email: 'neha@college.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);
  await User.updateOne(
    { _id: candidateReg.body.data.user._id },
    { $set: { emailVerified: true } }
  );

  const otherCandidateAgent = request.agent(app);
  await otherCandidateAgent
    .post('/api/auth/register')
    .send({
      name: 'Other Student',
      email: 'other@college.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  const futureJoin = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const futureExpiry = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const pastExpiry = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);

  // 1. Fixed + Variable != CTC rejected
  await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'neha@college.edu',
      jobRole: 'Backend Engineer',
      location: 'Bengaluru',
      ctc: 1800000,
      fixedSalary: 1400000,
      variableSalary: 200000,
      joiningDate: futureJoin,
      expiryDate: futureExpiry,
    })
    .expect(400);

  // 2. Past expiry date rejected
  await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'neha@college.edu',
      jobRole: 'Backend Engineer',
      location: 'Bengaluru',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: futureJoin,
      expiryDate: pastExpiry,
    })
    .expect(400);

  // 3. Valid offer issuance
  const issueRes = await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'neha@college.edu',
      candidateName: 'Neha Verma',
      jobRole: 'Backend Engineer',
      location: 'Bengaluru',
      currency: 'INR',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: futureJoin,
      expiryDate: futureExpiry,
    })
    .expect(201);

  const offer = issueRes.body.data.offer;
  assert.match(offer.offerId, /^OT-\d{4}-/);
  assert.equal(offer.verificationStatus, 'Verified');
  assert.equal(offer.qrPayloadUrl, `http://localhost:5173/verify/${offer.offerId}`);
  assert.equal(offer.document.storedName, undefined);
  assert.equal(offer.document.sha256Hash.length, 64);

  // Official issuance also persists a signed passport without returning its salts.
  const publicKeyRes = await request(app)
    .get(`/api/companies/${offer.companyId}/public-key`)
    .expect(200);
  assert.equal(publicKeyRes.body.data.algorithm, 'Ed25519');
  const keyedCompany = await Company.findById(offer.companyId).select(
    '+passportPrivateKeyEncrypted'
  );
  assert.ok(keyedCompany.passportPublicKey);
  assert.match(keyedCompany.passportPrivateKeyEncrypted, /^[^.]+\.[^.]+\.[^.]+$/);
  assert.equal(keyedCompany.toJSON().passportPrivateKeyEncrypted, undefined);
  const candidatePassports = await candidateAgent.get('/api/passports/mine').expect(200);
  const candidatePassport = candidatePassports.body.data.passports.find(
    (item) => item.offerId === offer.offerId
  );
  assert.ok(candidatePassport);
  assert.equal(candidatePassport.claims.length, 14);
  assert.equal(offer.passport, undefined);
  assert.equal((await otherCandidateAgent.get('/api/passports/mine').expect(200)).body.data.passports.length, 0);
  await otherCandidateAgent
    .post('/api/passports/presentations')
    .send({ offerId: offer.offerId, claimNames: ['company'] })
    .expect(403);
  const createdPresentation = await candidateAgent
    .post('/api/passports/presentations')
    .send({ offerId: offer.offerId, claimNames: ['company', 'status_accepted'] })
    .expect(201);
  assert.deepEqual(
    createdPresentation.body.data.presentation.disclosedClaims.map((claim) => claim.name),
    ['company', 'status_accepted']
  );
  assert.ok(createdPresentation.body.data.qrCodeDataUrl.startsWith('data:image/png;base64,'));
  const presentationId = createdPresentation.body.data.presentation.presentationId;
  const publicPresentation = await request(app)
    .get(`/api/passports/presentations/${presentationId}`)
    .expect(200);
  assert.equal(publicPresentation.body.data.active, true);
  const hiddenRole = candidatePassport.claims.find((claim) => claim.name === 'role');
  assert.equal(
    JSON.stringify(publicPresentation.body.data.presentation).includes(hiddenRole.salt),
    false
  );
  await request(app)
    .post(`/api/passports/presentations/${presentationId}/verify`)
    .send({
      valid: true,
      reason: '',
      presentation: createdPresentation.body.data.presentation,
    })
    .expect(200);
  await candidateAgent
    .delete(`/api/passports/presentations/${presentationId}`)
    .expect(200);
  const revokedPresentation = await request(app)
    .get(`/api/passports/presentations/${presentationId}`)
    .expect(200);
  assert.equal(revokedPresentation.body.data.active, false);
  assert.equal(revokedPresentation.body.data.reason, 'Presentation revoked');
  const activePresentation = await candidateAgent
    .post('/api/passports/presentations')
    .send({ offerId: offer.offerId, claimNames: ['company'] })
    .expect(201);
  const activePresentationId =
    activePresentation.body.data.presentation.presentationId;
  const swappedRevokedProof = {
    ...createdPresentation.body.data.presentation,
    presentationId: activePresentationId,
  };
  const swappedAttempt = await request(app)
    .post(`/api/passports/presentations/${activePresentationId}/verify`)
    .send({ valid: true, reason: '', presentation: swappedRevokedProof })
    .expect(200);
  assert.equal(swappedAttempt.body.data.active, false);
  assert.match(
    swappedAttempt.body.data.reason,
    /does not match the stored proof/
  );

  const statusPresentation = await candidateAgent
    .post('/api/passports/presentations')
    .send({ offerId: offer.offerId, claimNames: ['status', 'status_accepted'] })
    .expect(201);
  const statusPresentationId =
    statusPresentation.body.data.presentation.presentationId;
  await candidateAgent
    .patch(`/api/offers/${offer.offerId}/status`)
    .send({ status: 'Accepted' })
    .expect(200);
  const refreshedPassport = await candidateAgent.get('/api/passports/mine').expect(200);
  const refreshedClaims = refreshedPassport.body.data.passports.find(
    (item) => item.offerId === offer.offerId
  ).claims;
  assert.equal(refreshedClaims.find((claim) => claim.name === 'status').value, 'Accepted');
  assert.equal(refreshedClaims.find((claim) => claim.name === 'status_accepted').value, true);
  const outdatedPresentation = await request(app)
    .get(`/api/passports/presentations/${statusPresentationId}`)
    .expect(200);
  assert.equal(outdatedPresentation.body.data.reason, 'Presentation revoked');

  // Verify PDF file exists on disk and SHA-256 matches
  const dbOffer = await Offer.findOne({ offerId: offer.offerId });
  const pdfPath = path.join(GENERATED_PDFS_DIR, dbOffer.document.storedName);
  assert.equal(fs.existsSync(pdfPath), true);
  const diskHash = await sha256File(pdfPath);
  assert.equal(diskHash, offer.document.sha256Hash);
  const pdfHeader = fs.readFileSync(pdfPath).subarray(0, 5).toString('utf8');
  assert.equal(pdfHeader, '%PDF-');

  // Verify notification created for candidate
  const notif = await Notification.findOne({ recipientEmail: 'neha@college.edu' });
  assert.ok(notif);
  assert.equal(notif.type, 'offer_issued');
  assert.equal(notif.entityId, offer.offerId);

  // Verify hash-chained audit log entry & integrity
  const chainCheck = await verifyAuditChainIntegrity();
  assert.equal(chainCheck.valid, true);
  assert.ok(chainCheck.totalRecords >= 1);
  assert.ok(await AuditLog.exists({ action: 'OFFER_ISSUED', entityId: offer.offerId }));

  // Verify Company Offer Register returns the offer
  const regRes = await adminAgent.get('/api/offers/company').expect(200);
  assert.equal(regRes.body.data.counts.all, 1);
  assert.equal(regRes.body.data.offers[0].offerId, offer.offerId);

  // Verify authorized PDF download permissions
  await request(app).get(`/api/offers/${offer.offerId}/pdf`).expect(401);
  await otherCandidateAgent.get(`/api/offers/${offer.offerId}/pdf`).expect(403);
  await candidateAgent.get(`/api/offers/${offer.offerId}/pdf`).expect(200);
  await hrAgent.get(`/api/offers/${offer.offerId}/pdf`).expect(200);
});

test('Pending HR company links cannot read company offer reports or duplicate details', async () => {
  const { adminAgent, hrAgent, companyId } = await setupVerifiedCompanyAndHr();
  const futureJoin = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const futureExpiry = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const issueRes = await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'candidate@college.edu',
      jobRole: 'Backend Engineer',
      location: 'Bengaluru',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: futureJoin,
      expiryDate: futureExpiry,
    })
    .expect(201);
  const offerId = issueRes.body.data.offer.offerId;

  const pendingHr = request.agent(app);
  const registration = await pendingHr
    .post('/api/auth/register')
    .send({
      name: 'Pending HR',
      email: 'pending@veritas.io',
      password: 'Password123',
      role: 'hr',
    })
    .expect(201);
  await pendingHr
    .post('/api/companies/hr/request-link')
    .send({ companyId, designation: 'Recruiter' })
    .expect(200);

  await pendingHr.get(`/api/offers/${offerId}/report`).expect(403);
  await pendingHr.get(`/api/offers/${offerId}/duplicates`).expect(403);

  await adminAgent
    .patch(`/api/companies/hr/${registration.body.data.user._id}/review`)
    .send({ status: 'approved' })
    .expect(200);

  await Company.updateOne(
    { _id: companyId },
    { $set: { verificationStatus: 'pending', isBlacklisted: false } }
  );
  await pendingHr.get(`/api/offers/${offerId}/report`).expect(403);
  await pendingHr.get(`/api/offers/${offerId}/duplicates`).expect(403);

  await Company.updateOne(
    { _id: companyId },
    { $set: { verificationStatus: 'verified', isBlacklisted: true } }
  );
  await pendingHr.get(`/api/offers/${offerId}/report`).expect(403);
  await pendingHr.get(`/api/offers/${offerId}/duplicates`).expect(403);

  await Company.updateOne(
    { _id: companyId },
    { $set: { verificationStatus: 'verified', isBlacklisted: false } }
  );
  await pendingHr.get(`/api/offers/${offerId}/report`).expect(200);
  await pendingHr.get(`/api/offers/${offerId}/duplicates`).expect(200);
});

test('Official offers are not linked to an unverified candidate account', async () => {
  const { hrAgent } = await setupVerifiedCompanyAndHr();
  const candidateAgent = request.agent(app);
  const candidateReg = await candidateAgent
    .post('/api/auth/register')
    .send({
      name: 'Unverified Candidate',
      email: 'unverified@college.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);
  const futureJoin = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const futureExpiry = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const issueRes = await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: candidateReg.body.data.user.email,
      jobRole: 'Backend Engineer',
      location: 'Bengaluru',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: futureJoin,
      expiryDate: futureExpiry,
    })
    .expect(201);

  assert.equal(issueRes.body.data.offer.candidateId, null);
  const mine = await candidateAgent.get('/api/offers/mine').expect(200);
  assert.equal(mine.body.data.offers.length, 0);
});
