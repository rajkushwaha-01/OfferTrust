const crypto = require('crypto');
const { env } = require('../../config/env');
const AppError = require('../../utils/AppError');

const FIELD_NAMES = [
  'company',
  'role',
  'ctc',
  'fixed',
  'variable',
  'joiningDate',
  'status',
];
const THRESHOLDS = [
  ['ctc_ge_5L', 500000],
  ['ctc_ge_8L', 800000],
  ['ctc_ge_12L', 1200000],
  ['ctc_ge_15L', 1500000],
  ['ctc_ge_20L', 2000000],
];
const CLAIM_NAMES = [
  ...FIELD_NAMES,
  ...THRESHOLDS.map(([name]) => name),
  'status_accepted',
  'company_verified',
];
const KEY_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const PRESENTATION_TTL_MS = 10 * 60 * 1000;

function base64Url(buffer) {
  return Buffer.from(buffer).toString('base64url');
}

function sortedCommitments(commitments) {
  return [...commitments].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * Computes the SHA-256 commitment for a salted passport claim.
 *
 * @param {string} salt - Random base64url salt.
 * @param {string} name - Claim name.
 * @param {unknown} value - Claim value.
 * @returns {string} Hex-encoded SHA-256 digest.
 */
function commitmentFor(salt, name, value) {
  return crypto
    .createHash('sha256')
    .update(`${salt}${name}${String(value)}`, 'utf8')
    .digest('hex');
}

/**
 * Builds the canonical JSON payload signed by Ed25519 for passports and presentations.
 *
 * @param {string} offerId - Offer ID.
 * @param {string|Date} expiresAt - Expiration timestamp.
 * @param {Array<Object>} commitments - Claim commitments list.
 * @param {string} [presentationId] - Optional presentation ID.
 * @returns {string} Canonical JSON string.
 */
function signaturePayload(offerId, expiresAt, commitments, presentationId) {
  const payload = {
    offerId: String(offerId),
    expiresAt: new Date(expiresAt).toISOString(),
  };
  if (presentationId !== undefined) {
    payload.presentationId = String(presentationId);
  }
  payload.commitments = sortedCommitments(commitments).map(({ name, commitment }) => ({
    name,
    commitment,
  }));
  return JSON.stringify(payload);
}

function deriveEncryptionKey() {
  const secret = env.PASSPORT_ENCRYPTION_KEY || env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Passport encryption key is not configured', 503);
  }
  return crypto
    .createHash('sha256')
    .update(`OfferTrust passport key encryption\0${secret}`, 'utf8')
    .digest();
}

function encryptPrivateKey(privateKey) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(privateKey, 'utf8'), cipher.final()]);
  return [base64Url(iv), base64Url(cipher.getAuthTag()), base64Url(ciphertext)].join('.');
}

function decryptPrivateKey(encrypted) {
  const [iv, authTag, ciphertext] = encrypted.split('.');
  if (!iv || !authTag || !ciphertext) {
    throw new AppError('Stored passport signing key is invalid', 500);
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveEncryptionKey(),
    Buffer.from(iv, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(authTag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

function createClaimValues(offer, company) {
  const values = {
    company: company.name,
    role: offer.jobRole,
    ctc: Number(offer.ctc),
    fixed: Number(offer.fixedSalary),
    variable: Number(offer.variableSalary),
    joiningDate: new Date(offer.joiningDate).toISOString().slice(0, 10),
    status: offer.status,
  };
  for (const [name, threshold] of THRESHOLDS) {
    values[name] = offer.currency === 'INR' && Number(offer.ctc) >= threshold;
  }
  values.status_accepted = offer.status === 'Accepted';
  values.company_verified = company.verificationStatus === 'verified' && !company.isBlacklisted;
  return values;
}

/**
 * Creates an Ed25519-signed selective-disclosure Offer Passport.
 *
 * @param {Object} input - Passport creation parameters.
 * @returns {Object} Signed Offer Passport object.
 */
function createSignedPassport({ offer, company, privateKey, publicKey }) {
  const values = createClaimValues(offer, company);
  const claims = CLAIM_NAMES.map((name) => {
    const salt = base64Url(crypto.randomBytes(32));
    return { name, value: values[name], salt };
  });
  const commitments = sortedCommitments(
    claims.map(({ name, value, salt }) => ({
      name,
      commitment: commitmentFor(salt, name, value),
    }))
  );
  const expiresAt = new Date(offer.expiryDate).toISOString();
  const signature = crypto
    .sign(
      null,
      Buffer.from(signaturePayload(offer.offerId, expiresAt, commitments), 'utf8'),
      privateKey
    )
    .toString('base64url');

  return {
    version: 1,
    companyId: String(company._id),
    companyName: company.name,
    publicKey,
    offerId: offer.offerId,
    expiresAt,
    commitments,
    claims,
    signature,
    revokedAt: null,
  };
}

/**
 * Creates a short-lived Ed25519-signed selective-disclosure presentation.
 *
 * @param {Object} input - Presentation inputs.
 * @returns {Object} Signed presentation payload.
 */
function createSignedPresentation({
  passport,
  claimNames,
  presentationId,
  privateKey,
  now = new Date(),
}) {
  const selected = new Set(claimNames);
  if (
    selected.size !== claimNames.length ||
    claimNames.length === 0 ||
    claimNames.some((name) => !CLAIM_NAMES.includes(name))
  ) {
    throw new AppError('Choose one or more valid passport claims', 400);
  }

  const passportExpiry = new Date(passport.expiresAt);
  if (Number.isNaN(passportExpiry.getTime()) || passportExpiry <= now) {
    throw new AppError('Offer passport has expired', 410);
  }
  const expiresAt = new Date(
    Math.min(now.getTime() + PRESENTATION_TTL_MS, passportExpiry.getTime())
  ).toISOString();
  const disclosedClaims = passport.claims
    .filter((claim) => selected.has(claim.name))
    .map(({ name, value, salt }) => ({ name, value, salt }));
  if (disclosedClaims.length !== selected.size) {
    throw new AppError('Passport is missing one or more requested claims', 500);
  }

  const presentation = {
    version: 1,
    presentationId,
    companyId: passport.companyId,
    companyName: passport.companyName,
    offerId: passport.offerId,
    passportExpiresAt: passport.expiresAt,
    passportSignature: passport.signature,
    expiresAt,
    commitments: sortedCommitments(passport.commitments),
    disclosedClaims,
  };
  presentation.signature = crypto
    .sign(
      null,
      Buffer.from(
        signaturePayload(
          presentation.offerId,
          presentation.expiresAt,
          presentation.commitments,
          presentation.presentationId
        ),
        'utf8'
      ),
      privateKey
    )
    .toString('base64url');
  return presentation;
}

function verifySignature({ offerId, expiresAt, commitments, presentationId, signature, publicKey }) {
  try {
    const key = crypto.createPublicKey({
      key: Buffer.concat([KEY_PREFIX, Buffer.from(publicKey, 'base64url')]),
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(
      null,
      Buffer.from(signaturePayload(offerId, expiresAt, commitments, presentationId), 'utf8'),
      key,
      Buffer.from(signature, 'base64url')
    );
  } catch (_error) {
    return false;
  }
}

function verifyPresentationClaims(presentation, commitments) {
  if (!Array.isArray(presentation.disclosedClaims) || presentation.disclosedClaims.length === 0) {
    return { valid: false, reason: 'Presentation contains no disclosed claims' };
  }
  const disclosedNames = new Set();
  for (const claim of presentation.disclosedClaims) {
    if (
      !claim ||
      typeof claim.name !== 'string' ||
      typeof claim.salt !== 'string' ||
      !commitments.has(claim.name) ||
      disclosedNames.has(claim.name)
    ) {
      return { valid: false, reason: 'Disclosed claim is invalid' };
    }
    disclosedNames.add(claim.name);
    if (commitmentFor(claim.salt, claim.name, claim.value) !== commitments.get(claim.name)) {
      return { valid: false, reason: `Claim "${claim.name}" does not match its commitment` };
    }
  }
  return { valid: true, reason: '' };
}

/**
 * Verifies a selective-disclosure presentation's signatures, expiry, and claim commitments.
 *
 * @param {Object} presentation - Submitted presentation object.
 * @param {string} publicKey - Base64url-encoded Ed25519 public key.
 * @param {Date} [now=new Date()] - Reference time for expiry checks.
 * @returns {{ valid: boolean, reason: string }} Verification outcome.
 */
function verifyPresentationProof(presentation, publicKey, now = new Date()) {
  if (!presentation || !Array.isArray(presentation.commitments)) {
    return { valid: false, reason: 'Presentation format is invalid' };
  }
  if (typeof presentation.presentationId !== 'string' || !presentation.presentationId) {
    return { valid: false, reason: 'Presentation ID is missing' };
  }
  if (!presentation.expiresAt || new Date(presentation.expiresAt) <= now) {
    return { valid: false, reason: 'Presentation expired' };
  }
  if (!presentation.passportExpiresAt || new Date(presentation.passportExpiresAt) <= now) {
    return { valid: false, reason: 'Offer passport expired' };
  }
  if (
    !verifySignature({
      offerId: presentation.offerId,
      expiresAt: presentation.passportExpiresAt,
      commitments: presentation.commitments,
      signature: presentation.passportSignature,
      publicKey,
    })
  ) {
    return { valid: false, reason: 'Offer passport signature is invalid' };
  }
  if (
    !verifySignature({
      offerId: presentation.offerId,
      expiresAt: presentation.expiresAt,
      commitments: presentation.commitments,
      presentationId: presentation.presentationId,
      signature: presentation.signature,
      publicKey,
    })
  ) {
    return { valid: false, reason: 'Presentation signature is invalid' };
  }

  const commitments = new Map();
  for (const item of presentation.commitments) {
    if (!item?.name || !item?.commitment || commitments.has(item.name)) {
      return { valid: false, reason: 'Passport commitments are invalid' };
    }
    commitments.set(item.name, item.commitment);
  }
  return verifyPresentationClaims(presentation, commitments);
}

module.exports = {
  FIELD_NAMES,
  THRESHOLDS,
  CLAIM_NAMES,
  base64Url,
  commitmentFor,
  signaturePayload,
  encryptPrivateKey,
  decryptPrivateKey,
  createSignedPassport,
  createSignedPresentation,
  verifyPresentationProof,
};
