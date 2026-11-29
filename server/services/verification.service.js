const crypto = require('crypto');
const { Offer } = require('../models/Offer');
const { Company } = require('../models/Company');
const { VerificationReport } = require('../models/VerificationReport');
const { sha256File } = require('./hash.service');
const { extractOfferFromDocument } = require('./gemini.service');
const { detectOfferDuplicates } = require('./duplicate.service');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const {
  extractDomainFromEmail,
  isFreeEmailDomain,
  isEmailMatchingDomain,
} = require('../utils/domainValidator');
const AppError = require('../utils/AppError');

function generateUploadRecordId() {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `OT-UP-${year}-${hex}`;
}

function parseOptionalDate(val) {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function computeRiskLevel(score) {
  if (score >= 65) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
}

function evaluateFraudSignals({
  extracted,
  exactHashOffer,
  claimedOfficialOffer,
  matchedCompany,
  claimedOfferId,
  fileHash = '',
}) {
  const signals = [];
  let score = 20; // Neutral baseline for unverified third-party upload
  const claimedCompanyName = (claimedOfficialOffer?.companyName || '').toLowerCase();
  const extractedCompanyName = (extracted.companyName || '').toLowerCase();
  const claimedOfferMatches =
    Boolean(claimedOfferId) &&
    Boolean(claimedOfficialOffer) &&
    claimedOfficialOffer.offerId === claimedOfferId &&
    (!claimedCompanyName ||
      !extractedCompanyName ||
      claimedCompanyName.includes(extractedCompanyName) ||
      extractedCompanyName.includes(claimedCompanyName));

  // 1. Exact SHA-256 hash match with an officially issued Offer
  if (exactHashOffer) {
    score -= 20;
    signals.push({
      code: 'HASH_MATCH',
      label: 'Document Hash Match',
      severity: 'pass',
      points: -20,
      detail: `Exact SHA-256 match with official OfferTrust record ${exactHashOffer.offerId} (${exactHashOffer.companyName}).`,
    });
  } else if (
    claimedOfficialOffer &&
    claimedOfficialOffer.document?.sha256Hash &&
    fileHash &&
    claimedOfficialOffer.document.sha256Hash !== fileHash
  ) {
    score += 40;
    signals.push({
      code: 'HASH_MISMATCH',
      label: 'Document Hash Tampering',
      severity: 'critical',
      points: 40,
      detail: `File SHA-256 does not match official registered hash for Offer ${claimedOfficialOffer.offerId}. Document may be altered or counterfeit.`,
    });
  } else {
    signals.push({
      code: 'HASH_NO_MATCH',
      label: 'Document Hash Match',
      severity: 'warning',
      points: 0,
      detail: 'File SHA-256 does not match an OfferTrust-generated PDF (normal for external/non-OfferTrust PDFs).',
    });
  }

  // 2. Payment / deposit demand check
  if (extracted.paymentOrDepositDemands) {
    score += 45;
    signals.push({
      code: 'PAYMENT_DEMAND',
      label: 'Payment or Deposit Demand',
      severity: 'critical',
      points: 45,
      detail:
        extracted.paymentDemandDetails ||
        'Document requests registration, security, training, or processing fees.',
    });
  } else {
    signals.push({
      code: 'NO_PAYMENT_DEMAND',
      label: 'Payment or Deposit Demand',
      severity: 'pass',
      points: 0,
      detail: 'No fee, deposit, or payment request detected in document.',
    });
  }

  // 3. HR Email Domain check
  const hrEmail = (extracted.hrEmail || '').trim().toLowerCase();
  const hrDomain = extractDomainFromEmail(hrEmail);
  if (!hrEmail) {
    score += 10;
    signals.push({
      code: 'MISSING_HR_EMAIL',
      label: 'HR Contact Email',
      severity: 'warning',
      points: 10,
      detail: 'No HR or recruiter email address was identified in the letter.',
    });
  } else if (isFreeEmailDomain(hrDomain)) {
    score += 25;
    signals.push({
      code: 'FREE_HR_DOMAIN',
      label: 'HR Email Domain',
      severity: 'critical',
      points: 25,
      detail: `HR contact uses a free consumer email domain (@${hrDomain}) instead of a corporate domain.`,
    });
  } else {
    signals.push({
      code: 'CORPORATE_HR_DOMAIN',
      label: 'HR Email Domain',
      severity: 'pass',
      points: 0,
      detail: `HR contact uses corporate domain @${hrDomain}.`,
    });
  }

  // 4. Company verification & blacklist check
  if (matchedCompany) {
    if (matchedCompany.isBlacklisted) {
      score += 45;
      signals.push({
        code: 'COMPANY_BLACKLISTED',
        label: 'Company Trust Status',
        severity: 'critical',
        points: 45,
        detail: `${matchedCompany.name} is currently blacklisted on OfferTrust.`,
      });
    } else if (matchedCompany.verificationStatus === 'verified') {
      const domainAligned = hrEmail
        ? isEmailMatchingDomain(hrEmail, matchedCompany.officialDomain)
        : false;
      if (domainAligned) {
        score -= 10;
        signals.push({
          code: 'COMPANY_VERIFIED_DOMAIN',
          label: 'Company Domain Alignment',
          severity: 'pass',
          points: -10,
          detail: `Verified company ${matchedCompany.name} (${matchedCompany.officialDomain}) aligns with HR email domain.`,
        });
      } else if (hrEmail) {
        score += 15;
        signals.push({
          code: 'COMPANY_DOMAIN_MISMATCH',
          label: 'Company Domain Alignment',
          severity: 'warning',
          points: 15,
          detail: `HR email (${hrEmail}) does not match verified company domain (${matchedCompany.officialDomain}).`,
        });
      }
    }
  }

  // 5. Offer ID cross-check
  if (claimedOfferId) {
    if (claimedOfficialOffer) {
      if (!claimedOfferMatches) {
        score += 30;
        signals.push({
          code: 'OFFER_ID_MISMATCH',
          label: 'Offer ID Registry Check',
          severity: 'critical',
          points: 30,
          detail: `Offer ID ${claimedOfferId} belongs to a different company (${claimedOfficialOffer.companyName}) in the official registry.`,
        });
      } else {
        signals.push({
          code: 'OFFER_ID_FOUND',
          label: 'Offer ID Registry Check',
          severity: 'pass',
          points: 0,
          detail: `Offer ID ${claimedOfferId} matches official record for ${claimedOfficialOffer.companyName}.`,
        });
      }
    } else if (/^OT-\d{4}-/i.test(claimedOfferId)) {
      score += 25;
      signals.push({
        code: 'OFFER_ID_NOT_FOUND',
        label: 'Offer ID Registry Check',
        severity: 'critical',
        points: 25,
        detail: `Document references OfferTrust ID ${claimedOfferId}, which does not exist in the official registry.`,
      });
    }
  }

  // 6. Salary calculation consistency
  const { ctc, fixedSalary, variableSalary } = extracted;
  if (
    ctc !== null &&
    fixedSalary !== null &&
    variableSalary !== null &&
    ctc > 0
  ) {
    const sum = fixedSalary + variableSalary;
    const diffRatio = Math.abs(sum - ctc) / ctc;
    if (diffRatio > 0.02) {
      score += 20;
      signals.push({
        code: 'SALARY_MATH_MISMATCH',
        label: 'Compensation Math Check',
        severity: 'warning',
        points: 20,
        detail: `Fixed (${fixedSalary.toLocaleString()}) + Variable (${variableSalary.toLocaleString()}) = ${sum.toLocaleString()}, which does not match stated CTC (${ctc.toLocaleString()}).`,
      });
    } else {
      signals.push({
        code: 'SALARY_MATH_PASS',
        label: 'Compensation Math Check',
        severity: 'pass',
        points: 0,
        detail: 'Fixed + Variable compensation matches stated CTC.',
      });
    }
  }

  // 7. Signatory check
  if (!extracted.signatory) {
    score += 10;
    signals.push({
      code: 'MISSING_SIGNATORY',
      label: 'Authorized Signatory',
      severity: 'warning',
      points: 10,
      detail: 'No authorized signatory name or title detected.',
    });
  } else {
    signals.push({
      code: 'SIGNATORY_PRESENT',
      label: 'Authorized Signatory',
      severity: 'pass',
      points: 0,
      detail: `Signatory identified: ${extracted.signatory}.`,
    });
  }

  // 8. Missing company info / urgency / formatting / prompt injection
  if (!extracted.companyName || extracted.missingCompanyInfo) {
    score += 15;
    signals.push({
      code: 'MISSING_COMPANY_INFO',
      label: 'Company Identity Details',
      severity: 'warning',
      points: 15,
      detail: 'Company identity, domain, or official letterhead details appear incomplete.',
    });
  }

  if (extracted.urgencyLanguageDetected) {
    score += 15;
    signals.push({
      code: 'URGENCY_LANGUAGE',
      label: 'Pressure / Urgency Language',
      severity: 'warning',
      points: 15,
      detail: 'Document contains urgency or high-pressure acceptance/payment language.',
    });
  }

  if (extracted.formattingAnomaliesDetected) {
    score += 10;
    signals.push({
      code: 'FORMATTING_ANOMALIES',
      label: 'Formatting Consistency',
      severity: 'warning',
      points: 10,
      detail: 'Document layout or typography shows potential tampering anomalies.',
    });
  }

  if (extracted.promptInjectionDetected) {
    score += 25;
    signals.push({
      code: 'PROMPT_INJECTION_ATTEMPT',
      label: 'Embedded Instruction Anomaly',
      severity: 'critical',
      points: 25,
      detail: 'Document contains embedded instructions attempting to manipulate automated verification.',
    });
  }

  const parsedJoining = parseOptionalDate(extracted.joiningDate);
  if (extracted.joiningDate && !parsedJoining) {
    score += 10;
    signals.push({
      code: 'DATE_INCONSISTENT',
      label: 'Date Consistency',
      severity: 'warning',
      points: 10,
      detail: `Joining date ("${extracted.joiningDate}") could not be parsed cleanly.`,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = computeRiskLevel(clampedScore);
  const trustedOfferRecordMatch = Boolean(exactHashOffer) || claimedOfferMatches;

  let verificationStatus = 'Pending Verification';
  let recommendedAction =
    'Confirm authenticity directly with the employer via an official corporate domain or Offer ID.';

  // If a claimed official offer exists, but the document's SHA-256 hash does NOT match the official document hash,
  // the document has been modified/tampered or is a counterfeit: MUST NOT be Verified.
  const officialHashMismatch =
    Boolean(claimedOfficialOffer) &&
    Boolean(claimedOfficialOffer.document?.sha256Hash) &&
    claimedOfficialOffer.document.sha256Hash !== fileHash;

  if (trustedOfferRecordMatch && clampedScore < 30 && !officialHashMismatch) {
    verificationStatus = 'Verified';
    recommendedAction = exactHashOffer
      ? 'Cryptographic SHA-256 hash matches an official OfferTrust-issued offer. Keep monitoring offer status.'
      : 'The submitted Offer ID and company match an official issuer record. Keep monitoring offer status.';
  } else if (clampedScore >= 65) {
    verificationStatus = 'Suspicious';
    recommendedAction =
      'Do NOT pay any deposit or share sensitive financial documents. Report this offer for Platform Admin investigation.';
  } else if (clampedScore < 30) {
    verificationStatus = 'Pending Verification';
    recommendedAction =
      'AI signals alone cannot verify authenticity. No exact document hash or matching issuer Offer ID was found; confirm the offer directly with company HR.';
  } else {
    verificationStatus = 'Pending Verification';
    recommendedAction =
      'Moderate anomalies detected. Request official verification or verify directly with the company HR department.';
  }

  return {
    fraudScore: clampedScore,
    riskLevel,
    verificationStatus,
    signals,
    recommendedAction,
  };
}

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

  // Fallback path if Gemini failed or API key is unconfigured
  if (!geminiResult.ok || !geminiResult.data) {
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
      expiryDate: exactHashOffer?.expiryDate || new Date(Date.now() + 30 * 86400000),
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

  const extracted = geminiResult.data;
  const claimedOfferId = manualOfferId || (extracted.offerId || '').trim();

  const claimedOfficialOffer = claimedOfferId
    ? await Offer.findOne({ offerId: claimedOfferId, source: 'issued' }).lean()
    : null;

  const hrDomain = extractDomainFromEmail(extracted.hrEmail);
  let matchedCompany = null;
  if (hrDomain && !isFreeEmailDomain(hrDomain)) {
    matchedCompany = await Company.findOne({ officialDomain: hrDomain }).lean();
  }
  if (!matchedCompany && extracted.companyName) {
    const escaped = extracted.companyName
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escaped) {
      matchedCompany = await Company.findOne({
        name: new RegExp(`^${escaped}$`, 'i'),
      }).lean();
    }
  }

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

  // Escalate fraud score if a critical cross-user reused Offer ID or duplicate hash collision occurred
  const criticalCollision = duplicates.find(
    (d) => d.severity === 'critical' && (d.matchType === 'reused_offer_id' || d.matchType === 'exact_hash')
  );
  if (criticalCollision) {
    evaluation.fraudScore = Math.min(100, evaluation.fraudScore + 25);
    evaluation.riskLevel = computeRiskLevel(evaluation.fraudScore);
    if (evaluation.fraudScore >= 65) {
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

  const offer = await Offer.create({
    offerId: uploadRecordId,
    source: 'uploaded',
    companyId: matchedCompany?._id || exactHashOffer?.companyId || null,
    companyName:
      extracted.companyName || exactHashOffer?.companyName || 'Unspecified Company',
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
    expiryDate: new Date(Date.now() + 30 * 86400000),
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

async function listCandidateOffers(user) {
  const ownerFilter = { candidateId: user._id };
  if (!user.emailVerified) ownerFilter.source = 'uploaded';
  const offers = await Offer.find(ownerFilter)
    .sort({ createdAt: -1 })
    .lean();

  const offerIds = offers.map((o) => o.offerId);
  const reports = await VerificationReport.find({ offerId: { $in: offerIds } })
    .sort({ createdAt: -1 })
    .lean();

  const reportByOfferId = new Map();
  for (const r of reports) {
    if (!reportByOfferId.has(r.offerId)) {
      reportByOfferId.set(r.offerId, r);
    }
  }

  return offers.map((o) => {
    const clean = { ...o };
    if (clean.document) delete clean.document.storedName;
    delete clean.__v;
    return {
      ...clean,
      report: reportByOfferId.get(o.offerId) || null,
    };
  });
}

async function getOfferAndReport(offerId, user) {
  let hrCompanyTrusted = false;
  if (user.role === 'hr') {
    if (!user.companyId || user.hrApprovalStatus !== 'approved') {
      throw new AppError('Approved HR company membership is required', 403);
    }
    const company = await Company.findById(user.companyId)
      .select('verificationStatus isBlacklisted')
      .lean();
    if (
      !company ||
      company.verificationStatus !== 'verified' ||
      company.isBlacklisted
    ) {
      throw new AppError(
        'HR report and duplicate access requires a verified, non-blacklisted company',
        403
      );
    }
    hrCompanyTrusted = true;
  }

  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer) {
    throw new AppError('Offer not found', 404);
  }

  const isCandidateOwner =
    user.role === 'candidate' &&
    offer.candidateId &&
    offer.candidateId.equals(user._id) &&
    (offer.source !== 'issued' || user.emailVerified);
  const isCompanyOwner =
    (user.role === 'hr' || user.role === 'company_admin') &&
    offer.companyId &&
    user.companyId &&
    offer.companyId.equals(user.companyId) &&
    (user.role !== 'hr' || user.hrApprovalStatus === 'approved');
  const isPlatformAdmin = user.role === 'platform_admin';

  const report = await VerificationReport.findOne({ offerId: offer.offerId }).sort({
    createdAt: -1,
  });

  const isUploader =
    report &&
    report.uploadedBy.equals(user._id) &&
    (user.role !== 'hr' ||
      (hrCompanyTrusted &&
        offer.companyId &&
        offer.companyId.equals(user.companyId)));

  if (!isCandidateOwner && !isCompanyOwner && !isPlatformAdmin && !isUploader) {
    throw new AppError('You are not authorized to view this verification report', 403);
  }

  const liveDuplicates = await detectOfferDuplicates({
    excludeOfferId: offer.offerId,
    fileHash: offer.document?.sha256Hash || '',
    claimedOfferId: report?.extracted?.offerId || offer.offerId,
    candidateEmail: offer.candidateEmail,
    candidateName: offer.candidateName,
    companyName: offer.companyName,
    jobRole: offer.jobRole,
    ctc: offer.ctc,
    viewerUser: user,
  });

  const reportJson = report ? report.toJSON() : null;
  if (reportJson) {
    reportJson.duplicates = liveDuplicates;
  }

  return {
    offer: offer.toJSON(),
    report: reportJson,
    duplicates: liveDuplicates,
  };
}

module.exports = {
  uploadAndVerifyOffer,
  listCandidateOffers,
  getOfferAndReport,
  evaluateFraudSignals,
};
