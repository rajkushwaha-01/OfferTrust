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

async function handleFallbackUpload({
  user,
  file,
  fileHash,
  exactHashOffer,
  geminiResult,
  uploadRecordId,
  manualOfferId,
  options,
}) {
  const fallbackStatus = exactHashOffer ? 'Verified' : 'Pending Verification';
  const fallbackScore = exactHashOffer ? 0 : 50;
  const fallbackRisk = exactHashOffer ? 'Low' : 'Medium';

  const signals = [
    exactHashOffer
      ? {
          code: 'HASH_MATCH',
          label: 'Document Hash Match',
          severity: 'pass',
          points: 0,
          detail: `Exact SHA-256 match with official OfferTrust offer ${exactHashOffer.offerId} (${exactHashOffer.companyName}).`,
        }
      : {
          code: 'AI_FALLBACK',
          label: 'AI Analysis Unavailable',
          severity: 'warning',
          points: 50,
          detail:
            geminiResult.error ||
            'Gemini extraction could not be completed; marked Pending Verification for manual review.',
        },
  ];

  const duplicates = await detectOfferDuplicates({
    excludeOfferId: uploadRecordId,
    fileHash,
    claimedOfferId: manualOfferId,
    candidateEmail: user.email,
    candidateName: user.name,
    companyName: exactHashOffer?.companyName || '',
    jobRole: exactHashOffer?.jobRole || '',
    ctc: exactHashOffer?.ctc || 0,
    viewerUser: user,
  });

  const offer = await Offer.create({
    offerId: uploadRecordId,
    source: 'uploaded',
    companyId: exactHashOffer?.companyId || null,
    companyName: exactHashOffer?.companyName || options.companyHint || 'Pending Extraction',
    officialDomain: exactHashOffer?.officialDomain || '',
    candidateId: user.role === 'candidate' ? user._id : null,
    candidateEmail: user.email.toLowerCase(),
    candidateName: user.role === 'candidate' ? user.name : '',
    jobRole: exactHashOffer?.jobRole || 'Pending Extraction',
    location: exactHashOffer?.location || 'Pending Extraction',
    ctc: exactHashOffer?.ctc || 0,
    fixedSalary: exactHashOffer?.fixedSalary || 0,
    variableSalary: exactHashOffer?.variableSalary || 0,
    joiningDate: exactHashOffer?.joiningDate || new Date(),
    expiryDate: exactHashOffer?.expiryDate || new Date(Date.now() + 30 * MS_PER_DAY),
    verificationStatus: fallbackStatus,
    document: {
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      sha256Hash: fileHash,
      generatedAt: new Date(),
    },
  });

  const report = await VerificationReport.create({
    offerId: offer.offerId,
    offerObjectId: offer._id,
    uploadedBy: user._id,
    fileHash,
    exactHashMatchOfferId: exactHashOffer?.offerId || '',
    geminiModel: geminiResult.model,
    geminiStatus: geminiResult.status,
    extracted: {
      companyName: exactHashOffer?.companyName || '',
      jobRole: exactHashOffer?.jobRole || '',
      offerId: manualOfferId || exactHashOffer?.offerId || '',
    },
    fraudScore: fallbackScore,
    riskLevel: fallbackRisk,
    verificationStatus: fallbackStatus,
    signals,
    duplicates,
    recommendedAction: exactHashOffer
      ? 'Exact cryptographic SHA-256 hash match confirmed.'
      : 'Automated extraction was unavailable. Pending manual review or official Offer ID check.',
    summary: exactHashOffer
      ? `Matched official offer ${exactHashOffer.offerId} via SHA-256 digest.`
      : 'Automated extraction skipped/failed; awaiting manual verification.',
  });

  await createNotification({
    recipientId: user._id,
    recipientEmail: user.email,
    type: 'verification_result',
    title: `Offer verification: ${fallbackStatus}`,
    message: `Your uploaded offer (${offer.offerId}) is marked ${fallbackStatus}.`,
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
      verificationStatus: fallbackStatus,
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

/**
 * Uploads an offer document, hashes it, extracts metadata via Gemini (with safe fallback),
 * evaluates deterministic fraud signals, runs privacy-safe duplicate checks, and records
 * audit & notification entries.
 *
 * @param {Object} user - Authenticated uploader (`candidate` or `hr`).
 * @param {Express.Multer.File} file - Uploaded PDF/PNG/JPG file descriptor.
 * @param {Object} [options] - Optional verification hints and test mocks.
 * @param {string} [options.claimedOfferId] - Optional manually entered Offer ID.
 * @param {string} [options.companyHint] - Optional company name hint for fallback path.
 * @param {Object} [options.geminiClient] - Optional mocked Gemini client for tests.
 * @returns {Promise<{ offer: Object, report: Object }>} Created offer and verification report.
 * @throws {AppError} 400 when no file is provided.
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
  const claimedOfferId = manualOfferId || (extracted.offerId || '').trim();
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

  const ctc = extracted.ctc ?? 0;
  const fixedSalary = extracted.fixedSalary ?? ctc;
  const variableSalary = extracted.variableSalary ?? 0;
  const joiningDate = parseOptionalDate(extracted.joiningDate) || new Date();

  const duplicates = await detectOfferDuplicates({
    excludeOfferId: uploadRecordId,
    fileHash,
    claimedOfferId,
    candidateEmail: user.email,
    candidateName: user.name,
    companyName: extracted.companyName || exactHashOffer?.companyName || '',
    jobRole: extracted.jobRole || exactHashOffer?.jobRole || '',
    ctc,
    viewerUser: user,
  });
  applyCriticalDuplicateEscalation(evaluation, duplicates);

  const offer = await Offer.create({
    offerId: uploadRecordId,
    source: 'uploaded',
    companyId: matchedCompany?._id || exactHashOffer?.companyId || null,
    companyName: extracted.companyName || exactHashOffer?.companyName || 'Unspecified Company',
    officialDomain: matchedCompany?.officialDomain || hrDomain || '',
    candidateId: user.role === 'candidate' ? user._id : null,
    candidateEmail: user.email.toLowerCase(),
    candidateName: user.role === 'candidate' ? user.name : '',
    jobRole: extracted.jobRole || exactHashOffer?.jobRole || 'Unspecified Role',
    location: extracted.location || exactHashOffer?.location || 'Unspecified',
    ctc,
    fixedSalary,
    variableSalary,
    joiningDate,
    expiryDate: new Date(Date.now() + 30 * MS_PER_DAY),
    verificationStatus: evaluation.verificationStatus,
    document: {
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      sha256Hash: fileHash,
      generatedAt: new Date(),
    },
  });

  const report = await VerificationReport.create({
    offerId: offer.offerId,
    offerObjectId: offer._id,
    uploadedBy: user._id,
    fileHash,
    exactHashMatchOfferId: exactHashOffer?.offerId || '',
    matchedOfficialOfferId: claimedOfficialOffer?.offerId || '',
    geminiModel: geminiResult.model,
    geminiStatus: geminiResult.status,
    extracted: {
      companyName: extracted.companyName,
      jobRole: extracted.jobRole,
      ctc: extracted.ctc,
      fixedSalary: extracted.fixedSalary,
      variableSalary: extracted.variableSalary,
      joiningDate: extracted.joiningDate,
      location: extracted.location,
      hrName: extracted.hrName,
      hrEmail: extracted.hrEmail,
      offerId: claimedOfferId,
      signatory: extracted.signatory,
      paymentOrDepositDemands: extracted.paymentOrDepositDemands,
      paymentDemandDetails: extracted.paymentDemandDetails,
      urgencyLanguageDetected: extracted.urgencyLanguageDetected,
      formattingAnomaliesDetected: extracted.formattingAnomaliesDetected,
      missingCompanyInfo: extracted.missingCompanyInfo,
      promptInjectionDetected: extracted.promptInjectionDetected,
      aiFraudIndicators: extracted.aiFraudIndicators,
    },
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

module.exports = {
  uploadAndVerifyOffer,
  listCandidateOffers,
  getOfferAndReport,
  evaluateFraudSignals,
};
