const crypto = require('crypto');
const { Offer } = require('../models/Offer');
const { Company } = require('../models/Company');
const { VerificationReport } = require('../models/VerificationReport');
const { MS_PER_DAY, FRAUD_THRESHOLDS } = require('../constants');
const { sha256File } = require('./hash.service');
const { extractOfferFromDocument } = require('./gemini.service');
const { detectOfferDuplicates } = require('./duplicate.service');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const { extractDomainFromEmail, isFreeEmailDomain } = require('../utils/domainValidator');
const {
  parseOptionalDate,
  computeRiskLevel,
  evaluateFraudSignals,
} = require('./verification/scoring');
const { listCandidateOffers, getOfferAndReport } = require('./verification/reportQueries');
const AppError = require('../utils/AppError');

function generateUploadRecordId() {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `OT-UP-${year}-${hex}`;
}

async function resolveMatchedCompany(extracted) {
  const hrDomain = extractDomainFromEmail(extracted.hrEmail);
  if (hrDomain && !isFreeEmailDomain(hrDomain)) {
    const byDomain = await Company.findOne({ officialDomain: hrDomain }).lean();
    if (byDomain) return { matchedCompany: byDomain, hrDomain };
  }
  if (extracted.companyName) {
    const escaped = extracted.companyName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escaped) {
      const byName = await Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') }).lean();
      return { matchedCompany: byName, hrDomain };
    }
  }
  return { matchedCompany: null, hrDomain };
}

function buildDocMeta(file, fileHash) {
  return {
    originalName: file.originalname,
    storedName: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    sha256Hash: fileHash,
    generatedAt: new Date(),
  };
}

function buildFallbackSignal(exactHashOffer, geminiResult) {
  if (exactHashOffer) {
    return {
      code: 'HASH_MATCH',
      label: 'Document Hash Match',
      severity: 'pass',
      points: 0,
      detail: `Exact SHA-256 match with official OfferTrust offer ${exactHashOffer.offerId} (${exactHashOffer.companyName}).`,
    };
  }
  return {
    code: 'AI_FALLBACK',
    label: 'AI Analysis Unavailable',
    severity: 'warning',
    points: 50,
    detail:
      geminiResult.error ||
      'Gemini extraction could not be completed; marked Pending Verification for manual review.',
  };
}

function buildFallbackOfferDefaults(exactHashOffer, options) {
  const base = exactHashOffer || {};
  return {
    companyId: base.companyId ?? null,
    companyName: pickField(base.companyName, options.companyHint, 'Pending Extraction'),
    officialDomain: base.officialDomain ?? '',
    jobRole: base.jobRole ?? 'Pending Extraction',
    location: base.location ?? 'Pending Extraction',
    ctc: base.ctc ?? 0,
    fixedSalary: base.fixedSalary ?? 0,
    variableSalary: base.variableSalary ?? 0,
    joiningDate: base.joiningDate ?? new Date(),
    expiryDate: base.expiryDate ?? new Date(Date.now() + 30 * MS_PER_DAY),
  };
}

function buildFallbackOfferFields({ user, file, fileHash, exactHashOffer, uploadRecordId, options }) {
  const isCandidate = user.role === 'candidate';
  return {
    offerId: uploadRecordId,
    source: 'uploaded',
    ...buildFallbackOfferDefaults(exactHashOffer, options),
    candidateId: isCandidate ? user._id : null,
    candidateEmail: user.email.toLowerCase(),
    candidateName: isCandidate ? user.name : '',
    verificationStatus: exactHashOffer ? 'Verified' : 'Pending Verification',
    document: buildDocMeta(file, fileHash),
  };
}

function buildFallbackReportFields({ offer, user, fileHash, exactHashOffer, geminiResult, manualOfferId, duplicates }) {
  const base = exactHashOffer || {};
  const fallbackStatus = offer.verificationStatus;
  return {
    offerId: offer.offerId,
    offerObjectId: offer._id,
    uploadedBy: user._id,
    fileHash,
    exactHashMatchOfferId: base.offerId || '',
    geminiModel: geminiResult.model,
    geminiStatus: geminiResult.status,
    extracted: {
      companyName: base.companyName || '',
      jobRole: base.jobRole || '',
      offerId: manualOfferId || base.offerId || '',
    },
    fraudScore: exactHashOffer ? 0 : 50,
    riskLevel: exactHashOffer ? 'Low' : 'Medium',
    verificationStatus: fallbackStatus,
    signals: [buildFallbackSignal(exactHashOffer, geminiResult)],
    duplicates,
    recommendedAction: exactHashOffer
      ? 'Exact cryptographic SHA-256 hash match confirmed.'
      : 'Automated extraction was unavailable. Pending manual review or official Offer ID check.',
    summary: exactHashOffer
      ? `Matched official offer ${base.offerId} via SHA-256 digest.`
      : 'Automated extraction skipped/failed; awaiting manual verification.',
  };
}

async function handleFallbackUpload(ctx) {
  const { user, fileHash, exactHashOffer, geminiResult, uploadRecordId, manualOfferId } = ctx;
  const base = exactHashOffer || {};
  const duplicates = await detectOfferDuplicates({
    excludeOfferId: uploadRecordId,
    fileHash,
    claimedOfferId: manualOfferId,
    candidateEmail: user.email,
    candidateName: user.name,
    companyName: base.companyName || '',
    jobRole: base.jobRole || '',
    ctc: base.ctc || 0,
    viewerUser: user,
  });

  const offer = await Offer.create(buildFallbackOfferFields(ctx));
  const report = await VerificationReport.create(
    buildFallbackReportFields({ ...ctx, offer, duplicates })
  );

  await createNotification({
    recipientId: user._id,
    recipientEmail: user.email,
    type: 'verification_result',
    title: `Offer verification: ${offer.verificationStatus}`,
    message: `Your uploaded offer (${offer.offerId}) is marked ${offer.verificationStatus}.`,
    entityType: 'Offer',
    entityId: offer.offerId,
  });

  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'OFFER_UPLOADED',
    entityType: 'Offer',
    entityId: offer.offerId,
    metadata: {
      sha256Hash: fileHash,
      verificationStatus: offer.verificationStatus,
      geminiStatus: geminiResult.status,
    },
  });

  return { offer: offer.toJSON(), report: report.toJSON() };
}

function applyCriticalDuplicateEscalation(evaluation, duplicates) {
  const criticalCollision = duplicates.find(
    (d) => d.severity === 'critical' && (d.matchType === 'reused_offer_id' || d.matchType === 'exact_hash')
  );
  if (!criticalCollision) return;

  evaluation.fraudScore = Math.min(FRAUD_THRESHOLDS.MAX_SCORE, evaluation.fraudScore + 25);
  evaluation.riskLevel = computeRiskLevel(evaluation.fraudScore);
  if (evaluation.fraudScore >= FRAUD_THRESHOLDS.HIGH_RISK_MIN) {
    evaluation.verificationStatus = 'Suspicious';
  }
  evaluation.signals.push({
    code: 'DUPLICATE_COLLISION',
    label: 'Duplicate / Reused Record Check',
    severity: 'critical',
    points: 25,
    detail: criticalCollision.message,
  });
}

function pickField(primary, secondary, fallback) {
  if (primary !== undefined && primary !== null && primary !== '') return primary;
  if (secondary !== undefined && secondary !== null && secondary !== '') return secondary;
  return fallback;
}

function buildExtractedOfferFields(ctx) {
  const { user, file, fileHash, extracted, exactHashOffer, matchedCompany, hrDomain, evaluation, uploadRecordId } = ctx;
  const base = exactHashOffer || {};
  const company = matchedCompany || {};
  const ctc = extracted.ctc ?? 0;
  const isCandidate = user.role === 'candidate';

  return {
    offerId: uploadRecordId,
    source: 'uploaded',
    companyId: pickField(company._id, base.companyId, null),
    companyName: pickField(extracted.companyName, base.companyName, 'Unspecified Company'),
    officialDomain: pickField(company.officialDomain, hrDomain, ''),
    candidateId: isCandidate ? user._id : null,
    candidateEmail: user.email.toLowerCase(),
    candidateName: isCandidate ? user.name : '',
    jobRole: pickField(extracted.jobRole, base.jobRole, 'Unspecified Role'),
    location: pickField(extracted.location, base.location, 'Unspecified'),
    ctc,
    fixedSalary: extracted.fixedSalary ?? ctc,
    variableSalary: extracted.variableSalary ?? 0,
    joiningDate: parseOptionalDate(extracted.joiningDate) || new Date(),
    expiryDate: new Date(Date.now() + 30 * MS_PER_DAY),
    verificationStatus: evaluation.verificationStatus,
    document: buildDocMeta(file, fileHash),
  };
}

async function persistExtractedOfferAndReport(ctx) {
  const { user, fileHash, extracted, exactHashOffer, claimedOfficialOffer, claimedOfferId, evaluation, duplicates, geminiResult } = ctx;
  const offer = await Offer.create(buildExtractedOfferFields(ctx));

  const report = await VerificationReport.create({
    offerId: offer.offerId,
    offerObjectId: offer._id,
    uploadedBy: user._id,
    fileHash,
    exactHashMatchOfferId: (exactHashOffer && exactHashOffer.offerId) || '',
    matchedOfficialOfferId: (claimedOfficialOffer && claimedOfficialOffer.offerId) || '',
    geminiModel: geminiResult.model,
    geminiStatus: geminiResult.status,
    extracted: { ...extracted, offerId: claimedOfferId },
    fraudScore: evaluation.fraudScore,
    riskLevel: evaluation.riskLevel,
    verificationStatus: evaluation.verificationStatus,
    signals: evaluation.signals,
    duplicates,
    recommendedAction: evaluation.recommendedAction,
    summary: extracted.summary,
  });

  await createNotification({
    recipientId: user._id,
    recipientEmail: user.email,
    type: 'verification_result',
    title: `Offer analysis complete: ${evaluation.verificationStatus}`,
    message: `${offer.companyName} (${offer.jobRole}) scored ${evaluation.fraudScore}/100 (${evaluation.riskLevel} Risk).`,
    entityType: 'Offer',
    entityId: offer.offerId,
  });

  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'OFFER_UPLOADED',
    entityType: 'Offer',
    entityId: offer.offerId,
    companyId: offer.companyId,
    metadata: {
      sha256Hash: fileHash,
      fraudScore: evaluation.fraudScore,
      riskLevel: evaluation.riskLevel,
      verificationStatus: evaluation.verificationStatus,
      geminiStatus: geminiResult.status,
    },
  });

  return { offer: offer.toJSON(), report: report.toJSON() };
}

/**
 * Uploads an offer document, hashes it, extracts metadata via Gemini (with safe fallback),
 * evaluates deterministic fraud signals, runs privacy-safe duplicate checks, and records
 * audit & notification entries.
 *
 * @param {import('../types/jsdoc').User} user
 * @param {Express.Multer.File} file
 * @param {{ claimedOfferId?: string, geminiClient?: Object }} [options]
 * @returns {Promise<{ offer: import('../types/jsdoc').Offer, report: import('../types/jsdoc').VerificationReport }>}
 */
async function uploadAndVerifyOffer(user, file, options = {}) {
  if (!file) {
    throw new AppError('Offer letter file (PDF, PNG, or JPG) is required', 400);
  }

  const fileHash = await sha256File(file.path);
  const exactHashOffer = await Offer.findOne({
    source: 'issued',
    'document.sha256Hash': fileHash,
  }).lean();

  const geminiResult = await extractOfferFromDocument(
    file.path,
    file.mimetype,
    options.geminiClient || null
  );

  const uploadRecordId = generateUploadRecordId();
  const manualOfferId = String(options.claimedOfferId || '').trim();

  if (!geminiResult.ok || !geminiResult.data) {
    return handleFallbackUpload({
      user,
      file,
      fileHash,
      exactHashOffer,
      geminiResult,
      uploadRecordId,
      manualOfferId,
      options,
    });
  }

  const extracted = geminiResult.data;
  const claimedOfferId = manualOfferId || String(extracted.offerId || '').trim();
  const claimedOfficialOffer = claimedOfferId
    ? await Offer.findOne({ offerId: claimedOfferId, source: 'issued' }).lean()
    : null;

  const { matchedCompany, hrDomain } = await resolveMatchedCompany(extracted);
  const evaluation = evaluateFraudSignals({
    extracted,
    exactHashOffer,
    claimedOfficialOffer,
    matchedCompany,
    claimedOfferId,
    fileHash,
  });

  const base = exactHashOffer || {};
  const duplicates = await detectOfferDuplicates({
    excludeOfferId: uploadRecordId,
    fileHash,
    claimedOfferId,
    candidateEmail: user.email,
    candidateName: user.name,
    companyName: pickField(extracted.companyName, base.companyName, ''),
    jobRole: pickField(extracted.jobRole, base.jobRole, ''),
    ctc: extracted.ctc ?? 0,
    viewerUser: user,
  });
  applyCriticalDuplicateEscalation(evaluation, duplicates);

  return persistExtractedOfferAndReport({
    user,
    file,
    fileHash,
    extracted,
    exactHashOffer,
    claimedOfficialOffer,
    claimedOfferId,
    matchedCompany,
    hrDomain,
    evaluation,
    duplicates,
    geminiResult,
    uploadRecordId,
  });
}

module.exports = {
  uploadAndVerifyOffer,
  listCandidateOffers,
  getOfferAndReport,
  evaluateFraudSignals,
};
