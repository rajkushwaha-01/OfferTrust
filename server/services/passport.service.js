const crypto = require('crypto');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { PassportPresentation } = require('../models/PassportPresentation');
const { env } = require('../config/env');
const { appendAuditLog } = require('./audit.service');
const AppError = require('../utils/AppError');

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

function commitmentFor(salt, name, value) {
  return crypto
    .createHash('sha256')
    .update(`${salt}${name}${String(value)}`, 'utf8')
    .digest('hex');
}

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
  const ciphertext = Buffer.concat([
    cipher.update(privateKey, 'utf8'),
    cipher.final(),
  ]);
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

async function ensureCompanyKeyPair(companyId) {
  let company = await Company.findById(companyId).select(
    '+passportPrivateKeyEncrypted'
  );
  if (!company) throw new AppError('Company not found', 404);

  if (!company.passportPublicKey || !company.passportPrivateKeyEncrypted) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const rawPublicKey = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    const encryptedPrivateKey = encryptPrivateKey(
      privateKey.export({ format: 'pem', type: 'pkcs8' })
    );
    const updated = await Company.findOneAndUpdate(
      {
        _id: companyId,
        $or: [{ passportPublicKey: { $exists: false } }, { passportPublicKey: '' }],
      },
      {
        $set: {
          passportPublicKey: base64Url(rawPublicKey),
          passportPrivateKeyEncrypted: encryptedPrivateKey,
        },
      },
      { new: true }
    ).select('+passportPrivateKeyEncrypted');
    company = updated || (await Company.findById(companyId).select('+passportPrivateKeyEncrypted'));
  }

  if (!company?.passportPublicKey || !company.passportPrivateKeyEncrypted) {
    throw new AppError('Company passport signing key is unavailable', 500);
  }
  return {
    company,
    publicKey: company.passportPublicKey,
    privateKey: decryptPrivateKey(company.passportPrivateKeyEncrypted),
  };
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
    values[name] =
      offer.currency === 'INR' && Number(offer.ctc) >= threshold;
  }
  values.status_accepted = offer.status === 'Accepted';
  values.company_verified =
    company.verificationStatus === 'verified' && !company.isBlacklisted;
  return values;
}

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

async function buildAndStorePassport(offer, company) {
  const keyPair = await ensureCompanyKeyPair(company._id);
  const passport = createSignedPassport({
    offer,
    company: keyPair.company,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
  });
  offer.passport = passport;
  await offer.save();
  await appendAuditLog({
    actorId: null,
    actorRole: 'system',
    action: 'PASSPORT_CREATED',
    entityType: 'OfferPassport',
    entityId: offer.offerId,
    companyId: company._id,
    metadata: {
      commitmentCount: passport.commitments.length,
      reason: 'offer_issued_or_status_updated',
    },
  });
  return passport;
}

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

function verifySignature({
  offerId,
  expiresAt,
  commitments,
  presentationId,
  signature,
  publicKey,
}) {
  try {
    const key = crypto.createPublicKey({
      key: Buffer.concat([KEY_PREFIX, Buffer.from(publicKey, 'base64url')]),
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(
      null,
      Buffer.from(
        signaturePayload(offerId, expiresAt, commitments, presentationId),
        'utf8'
      ),
      key,
      Buffer.from(signature, 'base64url')
    );
  } catch (_error) {
    return false;
  }
}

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
  if (
    !presentation.passportExpiresAt ||
    new Date(presentation.passportExpiresAt) <= now
  ) {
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
    return { valid: false, reason: 'Company passport signature is invalid' };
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

  const commitments = new Map(
    presentation.commitments.map(({ name, commitment }) => [name, commitment])
  );
  const disclosedNames = new Set();
  for (const claim of presentation.disclosedClaims || []) {
    if (
      !claim ||
      !CLAIM_NAMES.includes(claim.name) ||
      disclosedNames.has(claim.name) ||
      typeof claim.salt !== 'string' ||
      !commitments.has(claim.name)
    ) {
      return { valid: false, reason: 'Disclosed claim is invalid' };
    }
    disclosedNames.add(claim.name);
    if (commitmentFor(claim.salt, claim.name, claim.value) !== commitments.get(claim.name)) {
      return { valid: false, reason: `Claim "${claim.name}" does not match its commitment` };
    }
  }
  if (disclosedNames.size === 0) {
    return { valid: false, reason: 'Presentation contains no disclosed claims' };
  }
  return { valid: true, reason: '' };
}

function isCandidateOwner(offer, user) {
  return (
    user.emailVerified &&
    offer.candidateId &&
    offer.candidateId.equals(user._id)
  );
}

async function listCandidatePassports(user) {
  if (!user.emailVerified) return [];
  const offers = await Offer.find({
    source: 'issued',
    candidateId: user._id,
  })
    .select('+passport')
    .sort({ issueDate: -1 });
  const result = [];
  for (const offer of offers) {
    if (!offer.companyId) continue;
    let passport = offer.passport;
    if (!passport) {
      const company = await Company.findById(offer.companyId);
      if (!company) continue;
      passport = await buildAndStorePassport(offer, company);
    }
    const presentations = await PassportPresentation.find({
      offerId: offer.offerId,
      candidateId: user._id,
    })
      .select('presentationId disclosedClaimNames expiresAt revokedAt')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    result.push({
      offerId: offer.offerId,
      companyName: offer.companyName,
      jobRole: offer.jobRole,
      expiresAt: passport.expiresAt,
      claims: passport.claims,
      presentations,
    });
  }
  return result;
}

async function createCandidatePresentation(user, offerId, claimNames) {
  const offer = await Offer.findOne({ offerId, source: 'issued' }).select('+passport');
  if (!offer) throw new AppError('Offer passport not found', 404);
  if (!isCandidateOwner(offer, user)) {
    throw new AppError('You can only share your own offer passport', 403);
  }
  if (!offer.companyId) throw new AppError('Company signing key is unavailable', 409);

  const company = await Company.findById(offer.companyId);
  if (!company) throw new AppError('Company not found', 404);
  let passport = offer.passport;
  if (!passport) passport = await buildAndStorePassport(offer, company);
  const keyPair = await ensureCompanyKeyPair(company._id);
  const presentationId = crypto.randomBytes(16).toString('hex');
  const presentation = createSignedPresentation({
    passport,
    claimNames,
    presentationId,
    privateKey: keyPair.privateKey,
  });
  const record = await PassportPresentation.create({
    presentationId,
    offerId: offer.offerId,
    candidateId: user._id,
    companyId: company._id,
    disclosedClaimNames: presentation.disclosedClaims.map(({ name }) => name),
    expiresAt: presentation.expiresAt,
    payload: presentation,
  });
  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'PASSPORT_PRESENTATION_CREATED',
    entityType: 'OfferPassportPresentation',
    entityId: presentationId,
    companyId: company._id,
    metadata: { offerId: offer.offerId, disclosedClaims: record.disclosedClaimNames },
  });
  return presentation;
}

async function revokeCandidatePresentation(user, presentationId) {
  const record = await PassportPresentation.findOne({ presentationId });
  if (!record) throw new AppError('Passport presentation not found', 404);
  const offer = await Offer.findOne({ offerId: record.offerId });
  if (!offer || !isCandidateOwner(offer, user)) {
    throw new AppError('You can only revoke your own passport presentation', 403);
  }
  if (record.revokedAt) return record;
  record.revokedAt = new Date();
  await record.save();
  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'PASSPORT_PRESENTATION_REVOKED',
    entityType: 'OfferPassportPresentation',
    entityId: presentationId,
    companyId: record.companyId,
    metadata: { offerId: record.offerId },
  });
  return record;
}

async function getPublicPresentation(presentationId) {
  const record = await PassportPresentation.findOne({ presentationId }).select('+payload');
  if (!record) return { active: false, reason: 'Presentation not found' };
  if (record.revokedAt) return { active: false, reason: 'Presentation revoked' };
  if (record.expiresAt <= new Date()) return { active: false, reason: 'Presentation expired' };
  if (new Date(record.payload.passportExpiresAt) <= new Date()) {
    return { active: false, reason: 'Offer passport expired' };
  }
  return { active: true, presentation: record.payload };
}

function canonicalizePresentation(value) {
  if (Array.isArray(value)) return value.map(canonicalizePresentation);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalizePresentation(value[key])])
    );
  }
  return value;
}

async function recordVerificationAttempt(
  presentationId,
  submittedPresentation,
  valid,
  reason
) {
  const record = await PassportPresentation.findOne({ presentationId }).select('+payload');
  const proofMatchesStored = Boolean(
    record &&
      submittedPresentation &&
      JSON.stringify(canonicalizePresentation(submittedPresentation)) ===
        JSON.stringify(canonicalizePresentation(record.payload))
  );
  const expired = record ? record.expiresAt <= new Date() : false;
  const revoked = Boolean(record?.revokedAt);
  const active = Boolean(record && proofMatchesStored && !expired && !revoked);
  const inactiveReason = !record
    ? 'Presentation not found'
    : revoked
      ? 'Presentation revoked'
      : expired
        ? 'Presentation expired'
        : !proofMatchesStored
          ? 'Submitted presentation does not match the stored proof'
          : '';
  await appendAuditLog({
    actorRole: 'public_verifier',
    action: 'PASSPORT_VERIFICATION_ATTEMPT',
    entityType: 'OfferPassportPresentation',
    entityId: String(presentationId).slice(0, 120),
    companyId: record?.companyId || null,
    metadata: {
      clientReportedValid: Boolean(valid),
      reason: String(reason || '').slice(0, 200),
      active,
      proofMatchesStored,
    },
  });
  return { active, reason: inactiveReason };
}

module.exports = {
  CLAIM_NAMES,
  FIELD_NAMES,
  THRESHOLDS,
  commitmentFor,
  signaturePayload,
  createSignedPassport,
  createSignedPresentation,
  verifyPresentationProof,
  ensureCompanyKeyPair,
  buildAndStorePassport,
  listCandidatePassports,
  createCandidatePresentation,
  revokeCandidatePresentation,
  getPublicPresentation,
  recordVerificationAttempt,
};
