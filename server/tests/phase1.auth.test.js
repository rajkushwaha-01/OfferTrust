process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase1_suite';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');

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
  await User.deleteMany({});
});

test('GET /api/health reports ok and connected DB', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.dbConnected, true);
});

test('POST /api/auth/register creates candidate, hashes password, sets httpOnly cookie', async () => {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({
      name: 'Aarav Sharma',
      email: 'aarav@example.edu',
      password: 'StrongPassword123',
      role: 'candidate',
      collegeName: 'IIT Demo',
      branch: 'CSE',
      graduationYear: 2026,
    })
    .expect(201);

  assert.equal(res.body.success, true);
  assert.equal(res.body.data.user.email, 'aarav@example.edu');
  assert.equal(res.body.data.user.role, 'candidate');
  assert.equal(res.body.data.user.emailVerified, false);
  assert.equal(res.body.data.user.passwordHash, undefined);

  const cookies = res.headers['set-cookie'];
  assert.ok(cookies && cookies.some((c) => c.startsWith('offertrust_token=')));
  assert.ok(cookies.some((c) => c.toLowerCase().includes('httponly')));

  const meRes = await agent.get('/api/auth/me').expect(200);
  assert.equal(meRes.body.data.user.email, 'aarav@example.edu');
  assert.equal(meRes.body.data.user.emailVerified, false);
});

test('POST /api/auth/register blocks platform_admin self-registration and duplicate emails', async () => {
  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Rogue Admin',
      email: 'rogue@example.com',
      password: 'StrongPassword123',
      role: 'platform_admin',
    })
    .expect(400);

  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Self-Appointed Coordinator',
      email: 'tpo@example.edu',
      password: 'StrongPassword123',
      role: 'placement_coordinator',
    })
    .expect(400);

  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'HR One',
      email: 'hr@acme.com',
      password: 'StrongPassword123',
      role: 'hr',
    })
    .expect(201);

  const dupRes = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'HR Duplicate',
      email: 'hr@acme.com',
      password: 'StrongPassword123',
      role: 'hr',
    })
    .expect(409);

  assert.equal(dupRes.body.success, false);
});

test('POST /api/auth/login, PATCH /api/auth/profile, and POST /api/auth/logout lifecycle', async () => {
  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Priya Nair',
      email: 'priya@acme.com',
      password: 'Password@2026',
      role: 'company_admin',
    })
    .expect(201);

  await request(app)
    .post('/api/auth/login')
    .send({ email: 'priya@acme.com', password: 'WrongPassword' })
    .expect(401);

  const agent = request.agent(app);
  const loginRes = await agent
    .post('/api/auth/login')
    .send({ email: 'priya@acme.com', password: 'Password@2026' })
    .expect(200);
  assert.equal(loginRes.body.data.user.role, 'company_admin');

  const patchRes = await agent
    .patch('/api/auth/profile')
    .send({ designation: 'Head of People' })
    .expect(200);
  assert.equal(patchRes.body.data.user.profile.designation, 'Head of People');

  await agent.post('/api/auth/logout').expect(200);
  await agent.get('/api/auth/me').expect(401);
});

test('Role middleware enforces platform_admin restriction (403 for non-admin, 200 for admin)', async () => {
  const candidateAgent = request.agent(app);
  await candidateAgent
    .post('/api/auth/register')
    .send({
      name: 'Student',
      email: 'student@college.edu',
      password: 'Password@2026',
      role: 'candidate',
    })
    .expect(201);

  await candidateAgent.get('/api/auth/admin-ping').expect(403);

  const bcrypt = require('bcrypt');
  const passwordHash = await bcrypt.hash('AdminPass@2026', 10);
  await User.create({
    name: 'Platform Admin',
    email: 'admin@offertrust.local',
    passwordHash,
    role: 'platform_admin',
  });

  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@offertrust.local', password: 'AdminPass@2026' })
    .expect(200);

  const adminPing = await adminAgent.get('/api/auth/admin-ping').expect(200);
  assert.equal(adminPing.body.success, true);
});
