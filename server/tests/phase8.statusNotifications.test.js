process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase8_suite';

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

async function setupIssuedOffers() {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/register')
    .send({
      name: 'Admin',
      email: 'admin@solaris.io',
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);

  const compRes = await adminAgent
    .post('/api/companies/register')
    .field('name', 'Solaris Corp')
    .field('officialDomain', 'solaris.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 doc'), {
      filename: 'doc.pdf',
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
      name: 'HR Solaris',
      email: 'hr@solaris.io',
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
      name: 'Kiran Das',
      email: 'kiran@edu.org',
      password: 'Password123',
      role: 'candidate',
    })
    .expect(201);
  await User.updateOne(
    { _id: candReg.body.data.user._id },
    { $set: { emailVerified: true } }
  );

  const basePayload = {
    candidateEmail: 'kiran@edu.org',
    candidateName: 'Kiran Das',
    location: 'Bengaluru',
    currency: 'INR',
    ctc: 1500000,
    fixedSalary: 1300000,
    variableSalary: 200000,
    joiningDate: new Date(Date.now() + 30 * 86400000).toISOString(),
    expiryDate: new Date(Date.now() + 14 * 86400000).toISOString(),
  };

  const o1 = await hrAgent
    .post('/api/offers/issue')
    .send({ ...basePayload, jobRole: 'Backend Engineer' })
    .expect(201);
  const o2 = await hrAgent
    .post('/api/offers/issue')
    .send({ ...basePayload, jobRole: 'Frontend Engineer' })
    .expect(201);

  return {
    hrAgent,
    candAgent,
    offer1Id: o1.body.data.offer.offerId,
    offer2Id: o2.body.data.offer.offerId,
  };
}

test('Offer status transitions, history, and notification read/unread inbox work end-to-end', async () => {
  const { hrAgent, candAgent, offer1Id, offer2Id } = await setupIssuedOffers();

  // Candidate cannot mark Joined or Withdrawn
  await candAgent
    .patch(`/api/offers/${offer1Id}/status`)
    .send({ status: 'Joined' })
    .expect(400);

  // Candidate accepts offer1
  const acceptRes = await candAgent
    .patch(`/api/offers/${offer1Id}/status`)
    .send({ status: 'Accepted', reason: 'Excited to join' })
    .expect(200);
  assert.equal(acceptRes.body.data.offer.status, 'Accepted');
  assert.equal(acceptRes.body.data.offer.statusHistory.length, 2);

  // HR marks offer1 Joined
  const joinedRes = await hrAgent
    .patch(`/api/offers/${offer1Id}/status`)
    .send({ status: 'Joined' })
    .expect(200);
  assert.equal(joinedRes.body.data.offer.status, 'Joined');
  assert.equal(joinedRes.body.data.offer.statusHistory.length, 3);

  // HR withdraws offer2; candidate can no longer accept offer2
  await hrAgent
    .patch(`/api/offers/${offer2Id}/status`)
    .send({ status: 'Withdrawn', reason: 'Position closed' })
    .expect(200);

  await candAgent
    .patch(`/api/offers/${offer2Id}/status`)
    .send({ status: 'Accepted' })
    .expect(400);

  // Candidate notifications: 2 offer_issued + 2 status_change = 4 unread
  const inbox1 = await candAgent.get('/api/notifications').expect(200);
  assert.equal(inbox1.body.data.unreadCount, 4);

  const firstNotifId = inbox1.body.data.notifications[0]._id;
  await candAgent.patch(`/api/notifications/${firstNotifId}/read`).expect(200);

  const inbox2 = await candAgent.get('/api/notifications').expect(200);
  assert.equal(inbox2.body.data.unreadCount, 3);

  await candAgent.patch('/api/notifications/read-all').expect(200);
  const inbox3 = await candAgent.get('/api/notifications').expect(200);
  assert.equal(inbox3.body.data.unreadCount, 0);

  // HR also received candidate acceptance notification
  const hrInbox = await hrAgent.get('/api/notifications').expect(200);
  assert.ok(hrInbox.body.data.unreadCount >= 1);

  const chain = await verifyAuditChainIntegrity();
  assert.equal(chain.valid, true);
});
