process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase10_suite';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');
const { Appeal } = require('../models/Appeal');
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
    FraudReport.deleteMany({}),
    BlacklistEntry.deleteMany({}),
    Appeal.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

test('Fraud reporting, Platform Admin blacklist decision, appeal approval & revocation work end-to-end', async () => {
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

  // Company Admin registers Target Corp
  const compAdminAgent = request.agent(app);
  await compAdminAgent
    .post('/api/auth/register')
    .send({
      name: 'Target Admin',
      email: 'admin@targetcorp.io',
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);

  const compRes = await compAdminAgent
    .post('/api/companies/register')
    .field('name', 'Target Corp')
    .field('officialDomain', 'targetcorp.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 cert'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const companyId = compRes.body.data.company._id;

  // Candidate 1 & Candidate 2
  const cand1 = request.agent(app);
  await cand1
    .post('/api/auth/register')
    .send({
      name: 'Reporter',
      email: 'reporter@edu.org',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  const cand2 = request.agent(app);
  await cand2
    .post('/api/auth/register')
    .send({
      name: 'Other',
      email: 'other@edu.org',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);

  // 1. Candidate 1 submits fraud report with evidence
  const reportRes = await cand1
    .post('/api/governance/fraud-reports')
    .field('targetType', 'domain')
    .field('targetIdentifier', 'targetcorp.io')
    .field('category', 'registration_fee_demand')
    .field('description', 'Recruiter demanded Rs 4500 registration fee before interview.')
    .attach('evidence', Buffer.from('%PDF-1.4 invoice screenshot'), {
      filename: 'evidence.pdf',
      contentType: 'application/pdf',
    })
    .expect(201);

  const report = reportRes.body.data.report;
  assert.match(report.reportCode, /^FR-\d{4}-/);
  assert.equal(report.evidence.storedName, undefined);

  // Evidence download access control
  await cand2.get(`/api/governance/fraud-reports/${report._id}/evidence`).expect(403);
  await cand1.get(`/api/governance/fraud-reports/${report._id}/evidence`).expect(200);
  await platformAgent
    .get(`/api/governance/fraud-reports/${report._id}/evidence`)
    .expect(200);

  // 2. Non-admin cannot decide fraud reports or manage blacklist
  await cand1
    .patch(`/api/governance/fraud-reports/${report._id}/decision`)
    .send({ status: 'confirmed_fraud', decisionReason: 'Self decide' })
    .expect(403);

  await compAdminAgent
    .post('/api/governance/blacklist')
    .send({ entityType: 'domain', entityValue: 'evil.io', reason: 'Attempt' })
    .expect(403);

  // 3. Platform Admin confirms fraud & blacklists targetcorp.io
  const decisionRes = await platformAgent
    .patch(`/api/governance/fraud-reports/${report._id}/decision`)
    .send({
      status: 'confirmed_fraud',
      decisionReason: 'Verified registration fee demand evidence.',
      blacklistTarget: true,
    })
    .expect(200);
  assert.equal(decisionRes.body.data.report.status, 'confirmed_fraud');
  assert.ok(decisionRes.body.data.report.blacklistEntryId);

  const blacklistedCompany = await Company.findById(companyId);
  assert.equal(blacklistedCompany.isBlacklisted, true);

  // 4. Company Admin submits an appeal
  const appealRes = await compAdminAgent
    .post('/api/governance/appeals')
    .field('targetIdentifier', 'targetcorp.io')
    .field(
      'reason',
      'Rogue third-party agency impersonated us; we have secured our domain and terminated the vendor.'
    )
    .expect(201);
  const appeal = appealRes.body.data.appeal;
  assert.equal(appeal.status, 'pending');

  // Non-admin cannot approve appeals
  await compAdminAgent
    .patch(`/api/governance/appeals/${appeal._id}/decision`)
    .send({ status: 'approved', decisionReason: 'Self approve' })
    .expect(403);

  // 5. Platform Admin approves appeal -> automatically revokes blacklist & unblacklists company
  const appealDecision = await platformAgent
    .patch(`/api/governance/appeals/${appeal._id}/decision`)
    .send({
      status: 'approved',
      decisionReason: 'Verified remediation and official corporate domain controls.',
    })
    .expect(200);
  assert.equal(appealDecision.body.data.appeal.status, 'approved');

  const unblacklistedCompany = await Company.findById(companyId);
  assert.equal(unblacklistedCompany.isBlacklisted, false);

  const blEntry = await BlacklistEntry.findById(
    decisionRes.body.data.report.blacklistEntryId
  );
  assert.equal(blEntry.status, 'revoked');

  // Audit chain remains valid
  const chain = await verifyAuditChainIntegrity();
  assert.equal(chain.valid, true);
});
