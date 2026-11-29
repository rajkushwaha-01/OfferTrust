process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_passport_signing_key_encryption_secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  createSignedPassport,
  createSignedPresentation,
  verifyPresentationProof,
} = require('../services/passport.service');

function fixture() {
  const keys = crypto.generateKeyPairSync('ed25519');
  const company = {
    _id: 'company-test-id',
    name: 'Passport Test Corp',
    verificationStatus: 'verified',
    isBlacklisted: false,
  };
  const offer = {
    offerId: 'OT-2026-123456',
    companyName: company.name,
    jobRole: 'Confidential Staff Engineer',
    ctc: 1800000,
    fixedSalary: 1500000,
    variableSalary: 300000,
    currency: 'INR',
    joiningDate: new Date('2027-01-15T00:00:00.000Z'),
    expiryDate: new Date(Date.now() + 60 * 60 * 1000),
    status: 'Accepted',
  };
  const publicKey = keys.publicKey
    .export({ format: 'der', type: 'spki' })
    .subarray(-32)
    .toString('base64url');
  const passport = createSignedPassport({
    offer,
    company,
    privateKey: keys.privateKey,
    publicKey,
  });
  const presentation = createSignedPresentation({
    passport,
    claimNames: ['company', 'ctc_ge_15L', 'status_accepted'],
    presentationId: 'a'.repeat(32),
    privateKey: keys.privateKey,
  });
  return { keys, publicKey, passport, presentation, offer };
}

test('valid selective-disclosure presentation verifies', () => {
  const { presentation, publicKey } = fixture();
  assert.deepEqual(verifyPresentationProof(presentation, publicKey), {
    valid: true,
    reason: '',
  });
});

test('browser Web Crypto verifier accepts a valid proof and rejects an edited claim', async () => {
  const { presentation, publicKey } = fixture();
  const { verifyPassportPresentation } = await import(
    '../../client/src/utils/passportCrypto.js'
  );
  assert.equal((await verifyPassportPresentation(presentation, publicKey)).valid, true);

  const edited = structuredClone(presentation);
  edited.disclosedClaims[0].value = 'Edited in the browser';
  const result = await verifyPassportPresentation(edited, publicKey);
  assert.equal(result.valid, false);
  assert.match(result.reason, /does not match its commitment/);
});

test('editing a disclosed claim fails commitment verification', () => {
  const { presentation, publicKey } = fixture();
  const edited = structuredClone(presentation);
  edited.disclosedClaims.find((claim) => claim.name === 'company').value =
    'Attacker Company';
  const result = verifyPresentationProof(edited, publicKey);
  assert.equal(result.valid, false);
  assert.match(result.reason, /does not match its commitment/);
});

test('changing the presentation ID invalidates the signed proof', () => {
  const { presentation, publicKey } = fixture();
  const swapped = structuredClone(presentation);
  swapped.presentationId = 'b'.repeat(32);

  const result = verifyPresentationProof(swapped, publicKey);
  assert.equal(result.valid, false);
  assert.match(result.reason, /presentation signature is invalid/i);
});

test('a different Ed25519 public key fails passport signature verification', () => {
  const { presentation } = fixture();
  const wrongKey = crypto.generateKeyPairSync('ed25519').publicKey
    .export({ format: 'der', type: 'spki' })
    .subarray(-32)
    .toString('base64url');
  const result = verifyPresentationProof(presentation, wrongKey);
  assert.equal(result.valid, false);
  assert.match(result.reason, /signature is invalid/);
});

test('expired presentation is rejected', () => {
  const { presentation, publicKey } = fixture();
  const afterExpiry = new Date(new Date(presentation.expiresAt).getTime() + 1);
  const result = verifyPresentationProof(presentation, publicKey, afterExpiry);
  assert.deepEqual(result, { valid: false, reason: 'Presentation expired' });
});

test('presentation contains only selected values and salts', () => {
  const { presentation, passport } = fixture();
  const disclosed = presentation.disclosedClaims.map(({ name }) => name).sort();
  assert.deepEqual(disclosed, ['company', 'ctc_ge_15L', 'status_accepted']);
  const undisclosedRole = passport.claims.find((claim) => claim.name === 'role');
  const serializedPresentation = JSON.stringify(presentation);
  assert.equal(serializedPresentation.includes(undisclosedRole.value), false);
  assert.equal(serializedPresentation.includes(undisclosedRole.salt), false);
  assert.equal(
    presentation.disclosedClaims.some((claim) => claim.name === 'role'),
    false
  );
});
