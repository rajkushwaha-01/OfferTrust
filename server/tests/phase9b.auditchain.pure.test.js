process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_audit_chain_32char_secret!!';

const test = require('node:test');
const assert = require('node:assert/strict');

// Pure hash chain verification logic (extracted for unit testing)
function computeHash({ sequence, actorId, actorRole, action, entityType, entityId, companyId, metadata, timestamp, previousHash }) {
  const crypto = require('crypto');
  const canonical = JSON.stringify({
    sequence, actorId: actorId ? actorId.toString() : null, actorRole, action,
    entityType, entityId: String(entityId), companyId: companyId ? companyId.toString() : null,
    metadata: metadata || {}, timestamp: new Date(timestamp).toISOString(), previousHash,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

const GENESIS = '0000000000000000000000000000000000000000000000000000000000000000';

test('audit hash chain: sequential entries link correctly', () => {
  const now = new Date();
  const entry1 = {
    sequence: 1, actorId: null, actorRole: 'system', action: 'SYSTEM_START',
    entityType: 'System', entityId: 'boot', companyId: null,
    metadata: {}, timestamp: now, previousHash: GENESIS,
  };
  entry1.currentHash = computeHash(entry1);

  const entry2 = {
    sequence: 2, actorId: null, actorRole: 'system', action: 'USER_LOGIN',
    entityType: 'User', entityId: 'user1', companyId: null,
    metadata: { role: 'candidate' }, timestamp: new Date(now.getTime() + 1000), previousHash: entry1.currentHash,
  };
  entry2.currentHash = computeHash(entry2);

  // Verify chain
  assert.ok(entry1.currentHash.length === 64, 'Hash should be 64 hex chars');
  assert.equal(entry2.previousHash, entry1.currentHash, 'Chain link should be valid');
  assert.notEqual(entry1.currentHash, entry2.currentHash, 'Hashes should differ');
});

test('audit hash chain: tampered entry detected', () => {
  const now = new Date();
  const entry = {
    sequence: 1, actorId: null, actorRole: 'hr', action: 'OFFER_ISSUED',
    entityType: 'Offer', entityId: 'OT-2024-999', companyId: null,
    metadata: { companyName: 'Corp' }, timestamp: now, previousHash: GENESIS,
  };
  const originalHash = computeHash(entry);

  // Tamper with metadata
  const tamperedEntry = { ...entry, metadata: { companyName: 'Evil Corp' } };
  const tamperedHash = computeHash(tamperedEntry);

  assert.notEqual(originalHash, tamperedHash, 'Tampered entry should produce different hash');
});

test('sha256Text from hash.service produces consistent 64-char hex', () => {
  const { sha256Text } = require('../services/hash.service');
  const h1 = sha256Text('hello world');
  const h2 = sha256Text('hello world');
  assert.equal(h1, h2, 'Same input should produce same hash');
  assert.equal(h1.length, 64, 'SHA-256 hex should be 64 characters');
  assert.notEqual(sha256Text('a'), sha256Text('b'), 'Different inputs should produce different hashes');
});
