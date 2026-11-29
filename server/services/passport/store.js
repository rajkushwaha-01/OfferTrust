const crypto = require('crypto');
const { Company } = require('../../models/Company');
const { Offer } = require('../../models/Offer');
const { PassportPresentation } = require('../../models/PassportPresentation');
const { appendAuditLog } = require('../audit.service');
const { isSameObjectId } = require('../../utils/ownership');
const AppError = require('../../utils/AppError');
const {
  base64Url,
  encryptPrivateKey,
  decryptPrivateKey,
  createSignedPassport,
  createSignedPresentation,
} = require('./crypto');

/**
 * Ensures a company has an Ed25519 passport signing keypair, generating one atomically if absent.
 *
 * @param {string} companyId - Target Company ObjectId.
 * @returns {Promise<{ company: Object, publicKey: string, privateKey: string }>}
 */
async function ensureCompanyKeyPair(companyId) {
  let company = await Company.findById(companyId).select('+passportPrivateKeyEncrypted');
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

/**
 * Builds, signs, and persists an Offer Passport on the given Offer document.
 *
 * @param {import('../../types/jsdoc').Offer} offer - Offer Mongoose document.
 * @param {import('../../types/jsdoc').Company} company - Issuing Company document.
 * @returns {Promise<Object>} Signed passport payload.
 */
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

function isCandidatePassportOwner(offer, user) {
  return Boolean(user.emailVerified && isSameObjectId(offer.candidateId, user._id));
}

/**
 * Lists all official Offer Passports and recent presentations for an authenticated candidate.
 *
 * @param {Object} user - Authenticated candidate user.
 * @returns {Promise<Array<Object>>} Passports with claim values/salts and presentation summaries.
 */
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

/**
 * Creates and persists a signed selective-disclosure presentation for a candidate's offer.
 *
 * @param {Object} user - Authenticated candidate user.
 * @param {string} offerId - Offer ID.
 * @param {Array<string>} claimNames - Selected claim names to disclose.
 * @returns {Promise<Object>} Signed presentation payload.
 */
async function createCandidatePresentation(user, offerId, claimNames) {
  const offer = await Offer.findOne({ offerId, source: 'issued' }).select('+passport');
  if (!offer) throw new AppError('Offer passport not found', 404);
  if (!isCandidatePassportOwner(offer, user)) {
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

/**
 * Revokes an existing candidate passport presentation immediately.
 *
 * @param {Object} user - Authenticated candidate user.
 * @param {string} presentationId - Presentation identifier.
 * @returns {Promise<Object>} Updated PassportPresentation document.
 */
async function revokeCandidatePresentation(user, presentationId) {
  const record = await PassportPresentation.findOne({ presentationId });
  if (!record) throw new AppError('Passport presentation not found', 404);
  const offer = await Offer.findOne({ offerId: record.offerId });
  if (!offer || !isCandidatePassportOwner(offer, user)) {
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

/**
 * Fetches an active, non-expired, non-revoked presentation for public verification.
 *
 * @param {string} presentationId - Presentation identifier.
 * @returns {Promise<{ active: boolean, presentation?: Object, reason?: string }>}
 */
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

function evaluateStoredProofStatus(record, submittedPresentation) {
  if (!record) return { active: false, proofMatchesStored: false, reason: 'Presentation not found' };
  if (record.revokedAt) {
    return { active: false, proofMatchesStored: false, reason: 'Presentation revoked' };
  }
  if (record.expiresAt <= new Date()) {
    return { active: false, proofMatchesStored: false, reason: 'Presentation expired' };
  }
  const proofMatchesStored = Boolean(
    submittedPresentation &&
      JSON.stringify(canonicalizePresentation(submittedPresentation)) ===
        JSON.stringify(canonicalizePresentation(record.payload))
  );
  if (!proofMatchesStored) {
    return {
      active: false,
      proofMatchesStored: false,
      reason: 'Submitted presentation does not match the stored proof',
    };
  }
  return { active: true, proofMatchesStored: true, reason: '' };
}

/**
 * Records a public verification attempt in the audit trail and checks proof status.
 */
async function recordVerificationAttempt(presentationId, submittedPresentation, valid, reason) {
  const record = await PassportPresentation.findOne({ presentationId }).select('+payload');
  const { active, proofMatchesStored, reason: inactiveReason } = evaluateStoredProofStatus(
    record,
    submittedPresentation
  );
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
  ensureCompanyKeyPair,
  buildAndStorePassport,
  listCandidatePassports,
  createCandidatePresentation,
  revokeCandidatePresentation,
  getPublicPresentation,
  recordVerificationAttempt,
};
