process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase11_suite';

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
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');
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
    FraudReport.deleteMany({}),
    BlacklistEntry.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
});

test('Placement Coordinator analytics suppress groups < 5 offers and never expose individual records', async () => {
  const coordinatorAgent = request.agent(app);
  const coordinatorRegistration = await coordinatorAgent
    .post('/api/auth/register')
    .send({
      name: 'Placement Officer',
      email: 'tpo@college.edu',
      password: 'Password123',
      role: 'candidate',
      collegeName: 'Demo Engineering College',
    })
    .expect(201);
  await coordinatorAgent
    .patch(
      `/api/auth/users/${coordinatorRegistration.body.data.user._id}/placement-coordinator`
    )
    .expect(403);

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
  const grantedRole = await platformAgent
    .patch(
      `/api/auth/users/${coordinatorRegistration.body.data.user._id}/placement-coordinator`
    )
    .expect(200);
  assert.equal(grantedRole.body.data.user.role, 'placement_coordinator');

  const candAgent = request.agent(app);
  const candidateReg = await candAgent
    .post('/api/auth/register')
    .send({
      name: 'Student CSE',
      email: 'cse.student@college.edu',
      password: 'Password123',
      role: 'candidate',
      branch: 'CSE',
    })
    .expect(201);
  await User.updateOne(
    { _id: candidateReg.body.data.user._id },
    { $set: { emailVerified: true } }
  );

  const eceCandidate = await User.create({
    name: 'Student ECE',
    email: 'ece.student@college.edu',
    passwordHash: 'hash',
    role: 'candidate',
    emailVerified: true,
    profile: { branch: 'ECE' },
  });

  // 6 offers for BigCorp (CSE) -> >= 5, should appear
  const statuses = ['Accepted', 'Accepted', 'Joined', 'Declined', 'Offered', 'Joined'];
  for (let i = 0; i < 6; i += 1) {
    await Offer.create({
      offerId: `OT-2026-BIG00${i}`,
      source: 'issued',
      companyName: 'BigCorp Systems',
      candidateId: candidateReg.body.data.user._id,
      candidateEmail: 'cse.student@college.edu',
      jobRole: 'Software Engineer',
      location: 'Bengaluru',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: new Date('2026-07-01'),
      expiryDate: new Date('2026-06-15'),
      status: statuses[i],
    });
  }

  // 3 offers for SmallStartup (ECE) -> < 5, MUST BE SUPPRESSED
  for (let i = 0; i < 3; i += 1) {
    await Offer.create({
      offerId: `OT-2026-SML00${i}`,
      source: 'issued',
      companyName: 'SmallStartup Secret',
      candidateId: eceCandidate._id,
      candidateEmail: 'ece.student@college.edu',
      jobRole: 'Developer',
      location: 'Pune',
      ctc: 1200000,
      fixedSalary: 1100000,
      variableSalary: 100000,
      joiningDate: new Date('2026-07-01'),
      expiryDate: new Date('2026-06-15'),
      status: 'Accepted',
    });
  }

  // Candidate blocked from placement endpoint
  await candAgent.get('/api/analytics/placement').expect(403);

  const placementRes = await coordinatorAgent
    .get('/api/analytics/dashboard')
    .expect(200);
  const analytics = placementRes.body.data.analytics;

  assert.equal(analytics.minGroupSize, 5);
  assert.equal(analytics.companyStats.length, 1);
  assert.equal(analytics.companyStats[0].companyName, 'BigCorp Systems');
  assert.equal(analytics.companyStats[0].totalOffers, 6);
  assert.equal(analytics.companyStats[0].accepted, 2);
  assert.equal(analytics.companyStats[0].joined, 2);
  assert.equal(analytics.companyStats[0].declined, 1);
  assert.equal(analytics.suppressedCompanyGroups, 1);

  assert.equal(analytics.branchStats.length, 1);
  assert.equal(analytics.branchStats[0].branch, 'CSE');
  assert.equal(analytics.suppressedBranchGroups, 1);

  const rawJson = JSON.stringify(placementRes.body);
  assert.equal(rawJson.includes('SmallStartup Secret'), false);
  assert.equal(rawJson.includes('OT-2026-BIG000'), false);
  assert.equal(rawJson.includes('cse.student@college.edu'), false);
  assert.equal(rawJson.includes('1800000'), false);

  // Candidate dashboard real stats
  const candDash = await candAgent.get('/api/analytics/dashboard').expect(200);
  assert.equal(candDash.body.data.analytics.kpis.totalOffers, 6);
  assert.equal(candDash.body.data.analytics.kpis.verifiedOffers, 6);

  // Platform Admin dashboard real stats
  const adminDash = await platformAgent.get('/api/analytics/dashboard').expect(200);
  assert.equal(adminDash.body.data.analytics.kpis.totalOffers, 9);
  assert.equal(adminDash.body.data.analytics.kpis.issuedOffers, 9);
});
