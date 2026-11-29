process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase2_suite';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { HrInvite } = require('../models/HrInvite');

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
    HrInvite.deleteMany({}),
  ]);
});

async function registerAgent(payload) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(payload).expect(201);
  return { agent, user: res.body.data.user };
}

test('Company registration rejects free domains and requires verification document', async () => {
  const { agent } = await registerAgent({
    name: 'Admin One',
    email: 'founder@acme.io',
    password: 'Password123',
    role: 'company_admin',
  });

  // Missing file
  await agent
    .post('/api/companies/register')
    .field('name', 'Acme Corp')
    .field('officialDomain', 'acme.io')
    .expect(400);

  // Free domain rejected
  await agent
    .post('/api/companies/register')
    .field('name', 'Gmail Corp')
    .field('officialDomain', 'gmail.com')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 fake pdf'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(400);

  // Valid corporate domain + PDF accepted
  const res = await agent
    .post('/api/companies/register')
    .field('name', 'Acme Systems')
    .field('officialDomain', 'acme.io')
    .field('industry', 'Enterprise Software')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 valid cert'), {
      filename: 'acme-incorp.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);

  assert.equal(res.body.data.company.officialDomain, 'acme.io');
  assert.equal(res.body.data.company.verificationStatus, 'pending');
  assert.equal(res.body.data.company.adminDomainAligned, true);
  assert.equal(res.body.data.company.verificationDocument.storedName, undefined);
});

test('Company document download, Platform Admin approval, HR isolation, and verified gate', async () => {
  const { agent: adminAAgent } = await registerAgent({
    name: 'Admin A',
    email: 'admin@alpha.io',
    password: 'Password123',
    role: 'company_admin',
  });
  const { agent: adminBAgent } = await registerAgent({
    name: 'Admin B',
    email: 'admin@beta.io',
    password: 'Password123',
    role: 'company_admin',
  });
  const { agent: candidateAgent } = await registerAgent({
    name: 'Candidate',
    email: 'student@gmail.com',
    password: 'Password123',
    role: 'candidate',
  });

  // Register Company Alpha
  const alphaRes = await adminAAgent
    .post('/api/companies/register')
    .field('name', 'Alpha Technologies')
    .field('officialDomain', 'alpha.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 alpha doc'), {
      filename: 'alpha.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const alphaId = alphaRes.body.data.company._id;

  // Register Company Beta
  await adminBAgent
    .post('/api/companies/register')
    .field('name', 'Beta Labs')
    .field('officialDomain', 'beta.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 beta doc'), {
      filename: 'beta.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);

  // Document download isolation
  await request(app).get(`/api/companies/${alphaId}/document`).expect(401);
  await candidateAgent.get(`/api/companies/${alphaId}/document`).expect(403);
  await adminBAgent.get(`/api/companies/${alphaId}/document`).expect(403);
  await adminAAgent.get(`/api/companies/${alphaId}/document`).expect(200);

  // HR onboarding domain checks
  const { agent: freeHrAgent } = await registerAgent({
    name: 'Free HR',
    email: 'recruiter@gmail.com',
    password: 'Password123',
    role: 'hr',
  });
  await freeHrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId: alphaId })
    .expect(400);

  const { agent: alphaHrAgent, user: alphaHrUser } = await registerAgent({
    name: 'Alpha HR',
    email: 'talent@alpha.io',
    password: 'Password123',
    role: 'hr',
  });
  await alphaHrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId: alphaId, designation: 'Lead Recruiter' })
    .expect(200);

  // Company isolation: Admin B cannot approve Alpha's HR
  await adminBAgent
    .patch(`/api/companies/hr/${alphaHrUser._id}/review`)
    .send({ status: 'approved' })
    .expect(403);

  // Admin A approves Alpha's HR
  const approvedHr = await adminAAgent
    .patch(`/api/companies/hr/${alphaHrUser._id}/review`)
    .send({ status: 'approved' })
    .expect(200);
  assert.equal(approvedHr.body.data.hrUser.hrApprovalStatus, 'approved');

  // Gate MUST still block because Alpha is not yet verified by Platform Admin
  await alphaHrAgent.get('/api/companies/hr/issuance-eligibility').expect(403);

  // Create Platform Admin and verify Alpha
  const passwordHash = await bcrypt.hash('PlatformAdmin123', 10);
  await User.create({
    name: 'Platform Admin',
    email: 'root@offertrust.local',
    passwordHash,
    role: 'platform_admin',
  });
  const platformAgent = request.agent(app);
  await platformAgent
    .post('/api/auth/login')
    .send({ email: 'root@offertrust.local', password: 'PlatformAdmin123' })
    .expect(200);

  // Non-admin blocked from reviewing company
  await adminAAgent
    .patch(`/api/companies/${alphaId}/review`)
    .send({ status: 'verified', decisionReason: 'Self approve attempt' })
    .expect(403);

  // Platform admin approves Alpha
  const verifyRes = await platformAgent
    .patch(`/api/companies/${alphaId}/review`)
    .send({ status: 'verified', decisionReason: 'Certificate and domain verified' })
    .expect(200);
  assert.equal(verifyRes.body.data.company.verificationStatus, 'verified');

  // Now HR passes verified company gate
  const gateRes = await alphaHrAgent.get('/api/companies/hr/issuance-eligibility').expect(200);
  assert.equal(gateRes.body.data.company.name, 'Alpha Technologies');

  // Invite redemption flow
  const inviteRes = await adminAAgent
    .post('/api/companies/hr/invite')
    .send({ email: 'hr2@alpha.io', designation: 'Campus Recruiter' })
    .expect(201);
  const inviteCode = inviteRes.body.data.invite.inviteCode;

  const { agent: hr2Agent } = await registerAgent({
    name: 'Alpha HR 2',
    email: 'hr2@alpha.io',
    password: 'Password123',
    role: 'hr',
  });
  const redeemRes = await hr2Agent
    .post('/api/companies/hr/redeem-invite')
    .send({ inviteCode })
    .expect(200);
  assert.equal(redeemRes.body.data.user.hrApprovalStatus, 'approved');
});
