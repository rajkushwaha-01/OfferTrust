process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase7_suite';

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
const { ConsentRequest } = require('../models/ConsentRequest');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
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
    ConsentRequest.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

async function setupHrAndCandidate() {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/register')
    .send({
      name: 'Admin',
      email: 'admin@helios.io',
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);

  const compRes = await adminAgent
    .post('/api/companies/register')
    .field('name', 'Helios Labs')
    .field('officialDomain', 'helios.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 doc'), {
      filename: 'doc.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const companyId = compRes.body.data.company._id;

  const hrAgent = request.agent(app);
  const hrReg = await hrAgent
    .post('/api/auth/register')
    .send({
      name: 'HR Recruiter',
      email: 'talent@helios.io',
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

  const candAgent = request.agent(app);
  const candReg = await candAgent
    .post('/api/auth/register')
    .send({
      name: 'Maya Patel',
      email: 'maya@college.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);
  await User.updateOne(
    { _id: candReg.body.data.user._id },
    { $set: { emailVerified: true } }
  );

  const otherCandAgent = request.agent(app);
  await otherCandAgent
    .post('/api/auth/register')
    .send({
      name: 'Other Cand',
      email: 'other@college.edu',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  await Offer.create({
    offerId: 'OT-2026-555111',
    source: 'issued',
    companyName: 'Orbit Systems',
    candidateId: candReg.body.data.user._id,
    candidateEmail: 'maya@college.edu',
    candidateName: 'Maya Patel',
    jobRole: 'Systems Engineer',
    location: 'Hyderabad',
    currency: 'INR',
    ctc: 2100000,
    fixedSalary: 1800000,
    variableSalary: 300000,
    joiningDate: new Date('2026-07-01'),
    expiryDate: new Date('2026-06-15'),
    privacy: {
      visibility: 'restricted',
      hiddenFields: ['ctc', 'fixedSalary', 'variableSalary'],
    },
  });

  await Offer.create({
    offerId: 'OT-2026-555222',
    source: 'issued',
    companyName: 'Stealth Corp',
    candidateId: candReg.body.data.user._id,
    candidateEmail: 'maya@college.edu',
    candidateName: 'Maya Patel',
    jobRole: 'Lead Architect',
    location: 'Remote',
    ctc: 3200000,
    fixedSalary: 3000000,
    variableSalary: 200000,
    joiningDate: new Date('2026-08-01'),
    expiryDate: new Date('2026-06-20'),
    privacy: {
      visibility: 'private',
      hiddenFields: [],
    },
  });

  return { hrAgent, candAgent, otherCandAgent };
}

test('Consent workflow enforces search privacy, field-level masking, immediate revocation, and expiry', async () => {
  const { hrAgent, candAgent, otherCandAgent } = await setupHrAndCandidate();

  // 1. HR searches Maya -> private offer is hidden; restricted offer reveals NO company/salary
  const searchRes = await hrAgent
    .get('/api/consent/hr/search')
    .query({ email: 'maya@college.edu' })
    .expect(200);
  assert.equal(searchRes.body.data.found, true);
  assert.equal(searchRes.body.data.offers.length, 1);
  assert.equal(searchRes.body.data.offers[0].offerId, 'OT-2026-555111');
  assert.equal(searchRes.body.data.offers[0].companyName, undefined);
  assert.equal(searchRes.body.data.offers[0].ctc, undefined);

  // 2. HR cannot request access to private offer
  await hrAgent
    .post('/api/consent/requests')
    .send({
      candidateEmail: 'maya@college.edu',
      offerId: 'OT-2026-555222',
      purpose: 'Background check',
      requestedFields: ['companyName'],
    })
    .expect(404);

  // 3. HR sends request for restricted offer
  const reqRes = await hrAgent
    .post('/api/consent/requests')
    .send({
      candidateEmail: 'maya@college.edu',
      offerId: 'OT-2026-555111',
      purpose: 'Verify prior offer role and joining timeline',
      requestedFields: ['companyName', 'jobRole', 'ctc', 'joiningDate'],
      expiresInDays: 7,
    })
    .expect(201);
  const requestId = reqRes.body.data.consentRequest._id;

  // Pending request blocks HR read
  await hrAgent.get(`/api/consent/hr/requests/${requestId}/data`).expect(403);

  // Other candidate cannot decide Maya's request
  await otherCandAgent
    .patch(`/api/consent/requests/${requestId}/decide`)
    .send({ decision: 'approve', approvedFields: ['companyName'] })
    .expect(403);

  // 4. Maya updates offer privacy keeping ctc hidden, and approves companyName, jobRole, ctc
  await candAgent
    .patch('/api/consent/offers/OT-2026-555111/privacy')
    .send({
      visibility: 'restricted',
      hiddenFields: ['ctc', 'fixedSalary', 'variableSalary'],
    })
    .expect(200);

  await candAgent
    .patch(`/api/consent/requests/${requestId}/decide`)
    .send({
      decision: 'approve',
      approvedFields: ['companyName', 'jobRole', 'ctc'],
    })
    .expect(200);

  // 5. HR reads approved data -> gets companyName & jobRole; ctc & joiningDate MUST be masked
  const dataRes = await hrAgent
    .get(`/api/consent/hr/requests/${requestId}/data`)
    .expect(200);
  assert.equal(dataRes.body.data.offerData.companyName, 'Orbit Systems');
  assert.equal(dataRes.body.data.offerData.jobRole, 'Systems Engineer');
  assert.equal(dataRes.body.data.offerData.ctc, undefined);
  assert.equal(dataRes.body.data.offerData.joiningDate, undefined);
  assert.ok(dataRes.body.data.maskedFields.includes('ctc'));
  assert.ok(dataRes.body.data.maskedFields.includes('joiningDate'));

  // 6. Maya revokes consent -> HR is immediately blocked (403)
  await candAgent.patch(`/api/consent/requests/${requestId}/revoke`).expect(200);
  await hrAgent.get(`/api/consent/hr/requests/${requestId}/data`).expect(403);

  // 7. Expired grant test
  const req2 = await hrAgent
    .post('/api/consent/requests')
    .send({
      candidateEmail: 'maya@college.edu',
      offerId: 'OT-2026-555111',
      purpose: 'Follow up check',
      requestedFields: ['companyName'],
    })
    .expect(201);
  const req2Id = req2.body.data.consentRequest._id;

  await candAgent
    .patch(`/api/consent/requests/${req2Id}/decide`)
    .send({ decision: 'approve', approvedFields: ['companyName'] })
    .expect(200);

  await ConsentRequest.findByIdAndUpdate(req2Id, {
    expiresAt: new Date(Date.now() - 1000),
  });
  await hrAgent.get(`/api/consent/hr/requests/${req2Id}/data`).expect(403);

  const updatedExpired = await ConsentRequest.findById(req2Id);
  assert.equal(updatedExpired.status, 'expired');

  // Audit chain remains valid across all consent actions
  const chain = await verifyAuditChainIntegrity();
  assert.equal(chain.valid, true);
});
