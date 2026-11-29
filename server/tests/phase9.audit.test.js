process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase9_suite';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { AuditLog } = require('../models/AuditLog');
const {
  appendAuditLog,
  verifyAuditChainIntegrity,
} = require('../services/audit.service');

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
    AuditLog.deleteMany({}),
  ]);
});

test('concurrent audit appends allocate unique sequences and preserve the hash chain', async () => {
  await Promise.all(
    Array.from({ length: 16 }, (_, index) =>
      appendAuditLog({
        actorRole: 'system',
        action: 'CONCURRENT_TEST',
        entityType: 'Test',
        entityId: `concurrent-${index}`,
      })
    )
  );

  const entries = await AuditLog.find().sort({ sequence: 1 }).lean();
  assert.deepEqual(
    entries.map(({ sequence }) => sequence),
    Array.from({ length: 16 }, (_, index) => index + 1)
  );
  assert.equal((await verifyAuditChainIntegrity()).valid, true);
});

test('Audit log records logins, enforces append-only (no update/delete routes), scopes by role, and detects tampering', async () => {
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

  // Register a company admin & log in
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/register')
    .send({
      name: 'Alpha Admin',
      email: 'admin@alpha.io',
      password: 'Password123',
      role: 'company_admin',
    })
    .expect(201);
  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@alpha.io', password: 'Password123' })
    .expect(200);

  const compRes = await adminAgent
    .post('/api/companies/register')
    .field('name', 'Alpha Corp')
    .field('officialDomain', 'alpha.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 cert'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);

  // Append an event scoped to a different company
  const otherCompanyId = new mongoose.Types.ObjectId();
  await appendAuditLog({
    actorRole: 'hr',
    action: 'OFFER_ISSUED',
    entityType: 'Offer',
    entityId: 'OT-2026-999000',
    companyId: otherCompanyId,
  });

  // 1. Company admin only sees own company/self logs
  const adminLogs = await adminAgent.get('/api/audit/logs').expect(200);
  assert.equal(
    adminLogs.body.data.logs.some((l) => l.entityId === 'OT-2026-999000'),
    false
  );

  // 2. Platform admin sees global logs including USER_LOGIN
  const globalLogs = await platformAgent.get('/api/audit/logs').expect(200);
  assert.ok(globalLogs.body.data.logs.length >= 3);
  assert.ok(
    globalLogs.body.data.logs.some((l) => l.action === 'USER_LOGIN')
  );

  // 3. No update or delete routes exist
  const firstId = globalLogs.body.data.logs[0]._id;
  await platformAgent.delete(`/api/audit/logs/${firstId}`).expect(404);
  await platformAgent.patch(`/api/audit/logs/${firstId}`).send({}).expect(404);

  // 4. Integrity check passes before tampering
  const validRes = await platformAgent.post('/api/audit/verify').expect(200);
  assert.equal(validRes.body.data.integrity.valid, true);
  assert.equal(validRes.body.data.integrity.totalRecords, 3);

  // 5. Simulate tampering directly in DB on sequence 2
  await AuditLog.updateOne({ sequence: 2 }, { $set: { action: 'TAMPERED_ACTION' } });

  const tamperedRes = await platformAgent.post('/api/audit/verify').expect(200);
  assert.equal(tamperedRes.body.data.integrity.valid, false);
  assert.equal(tamperedRes.body.data.integrity.brokenAtSequence, 2);
});
