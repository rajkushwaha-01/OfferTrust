process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase4_suite';
process.env.PUBLIC_APP_URL = 'http://localhost:5173';

const test = require('node:test');
const assert = require('node:assert/strict');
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

async function issueSampleOffer() {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/register')
    .send({
      name: 'Admin',
      email: 'admin@kestrel.io',
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);

  const compRes = await adminAgent
    .post('/api/companies/register')
    .field('name', 'Kestrel Systems')
    .field('officialDomain', 'kestrel.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 cert'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const companyId = compRes.body.data.company._id;

  const passwordHash = await bcrypt.hash('RootPass123', 10);
  await User.create({
    name: 'Platform Admin',
    email: 'root@offertrust.local',
    passwordHash,
    role: 'platform_admin',
  });
  const platformAgent = request.agent(app);
  await platformAgent
    .post('/api/auth/login')
    .send({ email: 'root@offertrust.local', password: 'RootPass123' })
    .expect(200);

  await platformAgent
    .patch(`/api/companies/${companyId}/review`)
    .send({ status: 'verified', decisionReason: 'Verified' })
    .expect(200);

  const hrAgent = request.agent(app);
  const hrReg = await hrAgent
    .post('/api/auth/register')
    .send({
      name: 'Secret HR Name',
      email: 'hr@kestrel.io',
      password: 'Password123',
      role: 'hr',
    })
    .expect(201);

  await hrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId })
    .expect(200);

  await adminAgent
    .patch(`/api/companies/hr/${hrReg.body.data.user._id}/review`)
    .send({ status: 'approved' })
    .expect(200);

  const issueRes = await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'secret.candidate@gmail.com',
      candidateName: 'Confidential Candidate Name',
      jobRole: 'Principal Engineer',
      location: 'Mumbai',
      currency: 'INR',
      ctc: 2500000,
      fixedSalary: 2200000,
      variableSalary: 300000,
      joiningDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      expiryDate: new Date(Date.now() + 14 * 86400000).toISOString(),
    })
    .expect(201);

  return { offer: issueRes.body.data.offer, companyId };
}

test('Public verification exposes ONLY company, status, issueDate, and result; hides all PII and salary', async () => {
  const { offer, companyId } = await issueSampleOffer();

  const pubRes = await request(app)
    .get(`/api/public/verify/${offer.offerId}`)
    .expect(200);

  assert.equal(pubRes.body.success, true);
  assert.deepEqual(Object.keys(pubRes.body.data).sort(), [
    'issueDate',
    'issuingCompany',
    'offerId',
    'result',
    'verificationStatus',
  ]);
  assert.equal(pubRes.body.data.result, 'Genuine');
  assert.equal(pubRes.body.data.issuingCompany, 'Kestrel Systems');
  assert.equal(pubRes.body.data.verificationStatus, 'Verified');

  const rawJson = JSON.stringify(pubRes.body);
  assert.equal(rawJson.includes('secret.candidate@gmail.com'), false);
  assert.equal(rawJson.includes('Confidential Candidate Name'), false);
  assert.equal(rawJson.includes('2500000'), false);
  assert.equal(rawJson.includes('hr@kestrel.io'), false);
  assert.equal(rawJson.includes('Principal Engineer'), false);

  // Hash verification endpoint
  const matchRes = await request(app)
    .post(`/api/public/verify/${offer.offerId}/hash`)
    .send({ sha256Hash: offer.document.sha256Hash })
    .expect(200);
  assert.equal(matchRes.body.data.hashMatch, true);

  const mismatchRes = await request(app)
    .post(`/api/public/verify/${offer.offerId}/hash`)
    .send({ sha256Hash: 'a'.repeat(64) })
    .expect(200);
  assert.equal(mismatchRes.body.data.hashMatch, false);

  // Unknown Offer ID returns 404 Not Found
  const missingRes = await request(app)
    .get('/api/public/verify/OT-2026-000000')
    .expect(404);
  assert.equal(missingRes.body.data.result, 'Not Found');

  // Blacklisted company is not reported as Genuine
  await Company.findByIdAndUpdate(companyId, { isBlacklisted: true });
  const blkRes = await request(app)
    .get(`/api/public/verify/${offer.offerId}`)
    .expect(200);
  assert.equal(blkRes.body.data.result, 'Not Found');
  assert.equal(blkRes.body.data.verificationStatus, 'Company Blacklisted');
});
