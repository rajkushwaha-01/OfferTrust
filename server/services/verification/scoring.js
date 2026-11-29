const { FRAUD_THRESHOLDS } = require('../../constants');
const {
  extractDomainFromEmail,
  isFreeEmailDomain,
  isEmailMatchingDomain,
} = require('../../utils/domainValidator');

/**
 * Parses an optional date string safely.
 *
 * @param {string|Date|null|undefined} val - Raw date input.
 * @returns {Date|null} Parsed Date instance or null if invalid/empty.
 */
function parseOptionalDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Computes categorical risk level from a 0-100 fraud score.
 *
 * @param {number} score - Clamped fraud score (0-100).
 * @returns {'High'|'Medium'|'Low'} Risk level classification.
 */
function computeRiskLevel(score) {
  if (score >= FRAUD_THRESHOLDS.HIGH_RISK_MIN) return 'High';
  if (score >= FRAUD_THRESHOLDS.MEDIUM_RISK_MIN) return 'Medium';
  return 'Low';
}

function checkClaimedOfferMatches(claimedOfferId, claimedOfficialOffer, extractedCompany) {
  if (!claimedOfferId || !claimedOfficialOffer) return false;
  if (claimedOfficialOffer.offerId !== claimedOfferId) return false;
  const claimedName = (claimedOfficialOffer.companyName || '').toLowerCase();
  const extractedName = (extractedCompany || '').toLowerCase();
  return (
    !claimedName ||
    !extractedName ||
    claimedName.includes(extractedName) ||
    extractedName.includes(claimedName)
  );
}

function evaluateHashSignal(exactHashOffer, claimedOfficialOffer, fileHash) {
  if (exactHashOffer) {
    return {
      delta: -20,
      signal: {
        code: 'HASH_MATCH',
        label: 'Document Hash Match',
        severity: 'pass',
        points: -20,
        detail: `Exact SHA-256 match with official OfferTrust record ${exactHashOffer.offerId} (${exactHashOffer.companyName}).`,
      },
    };
  }
  const isTampered =
    Boolean(claimedOfficialOffer?.document?.sha256Hash) &&
    Boolean(fileHash) &&
    claimedOfficialOffer.document.sha256Hash !== fileHash;
  if (isTampered) {
    return {
      delta: 40,
      signal: {
        code: 'HASH_MISMATCH',
        label: 'Document Hash Tampering',
        severity: 'critical',
        points: 40,
        detail: `File SHA-256 does not match official registered hash for Offer ${claimedOfficialOffer.offerId}. Document may be altered or counterfeit.`,
      },
    };
  }
  return {
    delta: 0,
    signal: {
      code: 'HASH_NO_MATCH',
      label: 'Document Hash Match',
      severity: 'warning',
      points: 0,
      detail: 'File SHA-256 does not match an OfferTrust-generated PDF (normal for external/non-OfferTrust PDFs).',
    },
  };
}

function evaluatePaymentSignal(extracted) {
  if (extracted.paymentOrDepositDemands) {
    return {
      delta: 45,
      signal: {
        code: 'PAYMENT_DEMAND',
        label: 'Payment or Deposit Demand',
        severity: 'critical',
        points: 45,
        detail:
          extracted.paymentDemandDetails ||
          'Document requests registration, security, training, or processing fees.',
      },
    };
  }
  return {
    delta: 0,
    signal: {
      code: 'NO_PAYMENT_DEMAND',
      label: 'Payment or Deposit Demand',
      severity: 'pass',
      points: 0,
      detail: 'No fee, deposit, or payment request detected in document.',
    },
  };
}

function evaluateHrDomainSignal(hrEmail) {
  const hrDomain = extractDomainFromEmail(hrEmail);
  if (!hrEmail) {
    return {
      delta: 10,
      signal: {
        code: 'MISSING_HR_EMAIL',
        label: 'HR Contact Email',
        severity: 'warning',
        points: 10,
        detail: 'No HR or recruiter email address was identified in the letter.',
      },
    };
  }
  if (isFreeEmailDomain(hrDomain)) {
    return {
      delta: 25,
      signal: {
        code: 'FREE_HR_DOMAIN',
        label: 'HR Email Domain',
        severity: 'critical',
        points: 25,
        detail: `HR contact uses a free consumer email domain (@${hrDomain}) instead of a corporate domain.`,
      },
    };
  }
  return {
    delta: 0,
    signal: {
      code: 'CORPORATE_HR_DOMAIN',
      label: 'HR Email Domain',
      severity: 'pass',
      points: 0,
      detail: `HR contact uses corporate domain @${hrDomain}.`,
    },
  };
}

function evaluateCompanySignal(matchedCompany, hrEmail) {
  if (!matchedCompany) return null;
  if (matchedCompany.isBlacklisted) {
    return {
      delta: 45,
      signal: {
        code: 'COMPANY_BLACKLISTED',
        label: 'Company Trust Status',
        severity: 'critical',
        points: 45,
        detail: `${matchedCompany.name} is currently blacklisted on OfferTrust.`,
      },
    };
  }
  if (matchedCompany.verificationStatus !== 'verified') return null;

  const domainAligned = hrEmail
    ? isEmailMatchingDomain(hrEmail, matchedCompany.officialDomain)
    : false;

  if (domainAligned) {
    return {
      delta: -10,
      signal: {
        code: 'COMPANY_VERIFIED_DOMAIN',
        label: 'Company Domain Alignment',
        severity: 'pass',
        points: -10,
        detail: `Verified company ${matchedCompany.name} (${matchedCompany.officialDomain}) aligns with HR email domain.`,
      },
    };
  }
  if (hrEmail) {
    return {
      delta: 15,
      signal: {
        code: 'COMPANY_DOMAIN_MISMATCH',
        label: 'Company Domain Alignment',
        severity: 'warning',
        points: 15,
        detail: `HR email (${hrEmail}) does not match verified company domain (${matchedCompany.officialDomain}).`,
      },
    };
  }
  return null;
}

function evaluateOfferIdSignal(claimedOfferId, claimedOfficialOffer, claimedOfferMatches) {
  if (!claimedOfferId) return null;
  if (claimedOfficialOffer) {
    if (!claimedOfferMatches) {
      return {
        delta: 30,
        signal: {
          code: 'OFFER_ID_MISMATCH',
          label: 'Offer ID Registry Check',
          severity: 'critical',
          points: 30,
          detail: `Offer ID ${claimedOfferId} belongs to a different company (${claimedOfficialOffer.companyName}) in the official registry.`,
        },
      };
    }
    return {
      delta: 0,
      signal: {
        code: 'OFFER_ID_FOUND',
        label: 'Offer ID Registry Check',
        severity: 'pass',
        points: 0,
        detail: `Offer ID ${claimedOfferId} matches official record for ${claimedOfficialOffer.companyName}.`,
      },
    };
  }
  if (/^OT-\d{4}-/i.test(claimedOfferId)) {
    return {
      delta: 25,
      signal: {
        code: 'OFFER_ID_NOT_FOUND',
        label: 'Offer ID Registry Check',
        severity: 'critical',
        points: 25,
        detail: `Document references OfferTrust ID ${claimedOfferId}, which does not exist in the official registry.`,
      },
    };
  }
  return null;
}

function evaluateSalaryAndSignatorySignals(extracted) {
  const results = [];
  const { ctc, fixedSalary, variableSalary, signatory } = extracted;
  if (ctc !== null && fixedSalary !== null && variableSalary !== null && ctc > 0) {
    const sum = fixedSalary + variableSalary;
    const diffRatio = Math.abs(sum - ctc) / ctc;
    if (diffRatio > FRAUD_THRESHOLDS.SALARY_MISMATCH_TOLERANCE) {
      results.push({
        delta: 20,
        signal: {
          code: 'SALARY_MATH_MISMATCH',
          label: 'Compensation Math Check',
          severity: 'warning',
          points: 20,
          detail: `Fixed (${fixedSalary.toLocaleString()}) + Variable (${variableSalary.toLocaleString()}) = ${sum.toLocaleString()}, which does not match stated CTC (${ctc.toLocaleString()}).`,
        },
      });
    } else {
      results.push({
        delta: 0,
        signal: {
          code: 'SALARY_MATH_PASS',
          label: 'Compensation Math Check',
          severity: 'pass',
          points: 0,
          detail: 'Fixed + Variable compensation matches stated CTC.',
        },
      });
    }
  }
  if (!signatory) {
    results.push({
      delta: 10,
      signal: {
        code: 'MISSING_SIGNATORY',
        label: 'Authorized Signatory',
        severity: 'warning',
        points: 10,
        detail: 'No authorized signatory name or title detected.',
      },
    });
  } else {
    results.push({
      delta: 0,
      signal: {
        code: 'SIGNATORY_PRESENT',
        label: 'Authorized Signatory',
        severity: 'pass',
        points: 0,
        detail: `Signatory identified: ${signatory}.`,
      },
    });
  }
  return results;
}

function evaluateDocumentContentAnomalies(extracted) {
  const results = [];
  if (!extracted.companyName || extracted.missingCompanyInfo) {
    results.push({
      delta: 15,
      signal: {
        code: 'MISSING_COMPANY_INFO',
        label: 'Company Identity Details',
        severity: 'warning',
        points: 15,
        detail: 'Company identity, domain, or official letterhead details appear incomplete.',
      },
    });
  }
  if (extracted.urgencyLanguageDetected) {
    results.push({
      delta: 15,
      signal: {
        code: 'URGENCY_LANGUAGE',
        label: 'Pressure / Urgency Language',
        severity: 'warning',
        points: 15,
        detail: 'Document contains urgency or high-pressure acceptance/payment language.',
      },
    });
  }
  if (extracted.formattingAnomaliesDetected) {
    results.push({
      delta: 10,
      signal: {
        code: 'FORMATTING_ANOMALIES',
        label: 'Formatting Consistency',
        severity: 'warning',
        points: 10,
        detail: 'Document layout or typography shows potential tampering anomalies.',
      },
    });
  }
  if (extracted.promptInjectionDetected) {
    results.push({
      delta: 25,
      signal: {
        code: 'PROMPT_INJECTION_ATTEMPT',
        label: 'Embedded Instruction Anomaly',
        severity: 'critical',
        points: 25,
        detail: 'Document contains embedded instructions attempting to manipulate automated verification.',
      },
    });
  }
  if (extracted.joiningDate && !parseOptionalDate(extracted.joiningDate)) {
    results.push({
      delta: 10,
      signal: {
        code: 'DATE_INCONSISTENT',
        label: 'Date Consistency',
        severity: 'warning',
        points: 10,
        detail: `Joining date ("${extracted.joiningDate}") could not be parsed cleanly.`,
      },
    });
  }
  return results;
}

function resolveStatusAndAction({
  clampedScore,
  exactHashOffer,
  claimedOfferMatches,
  claimedOfficialOffer,
  fileHash,
}) {
  const trustedOfferRecordMatch = Boolean(exactHashOffer) || claimedOfferMatches;
  const officialHashMismatch =
    Boolean(claimedOfficialOffer?.document?.sha256Hash) &&
    claimedOfficialOffer.document.sha256Hash !== fileHash;

  if (trustedOfferRecordMatch && clampedScore < FRAUD_THRESHOLDS.MEDIUM_RISK_MIN && !officialHashMismatch) {
    return {
      verificationStatus: 'Verified',
      recommendedAction: exactHashOffer
        ? 'Cryptographic SHA-256 hash matches an official OfferTrust-issued offer. Keep monitoring offer status.'
        : 'The submitted Offer ID and company match an official issuer record. Keep monitoring offer status.',
    };
  }
  if (clampedScore >= FRAUD_THRESHOLDS.HIGH_RISK_MIN) {
    return {
      verificationStatus: 'Suspicious',
      recommendedAction:
        'Do NOT pay any deposit or share sensitive financial documents. Report this offer for Platform Admin investigation.',
    };
  }
  if (clampedScore < FRAUD_THRESHOLDS.MEDIUM_RISK_MIN) {
    return {
      verificationStatus: 'Pending Verification',
      recommendedAction:
        'AI signals alone cannot verify authenticity. No exact document hash or matching issuer Offer ID was found; confirm the offer directly with company HR.',
    };
  }
  return {
    verificationStatus: 'Pending Verification',
    recommendedAction:
      'Moderate anomalies detected. Request official verification or verify directly with the company HR department.',
  };
}

/**
 * Evaluates extracted offer metadata and cryptographic/registry matches to
 * produce a deterministic fraud score, risk level, status, and explainable signals.
 *
 * @param {Object} input - Verification inputs.
 * @param {Object} input.extracted - Normalized Gemini extraction payload.
 * @param {Object|null} input.exactHashOffer - Official offer matching exact SHA-256 hash.
 * @param {Object|null} input.claimedOfficialOffer - Official offer matching claimed Offer ID.
 * @param {Object|null} input.matchedCompany - Registered company record matching domain/name.
 * @param {string} input.claimedOfferId - Claimed Offer ID string.
 * @param {string} [input.fileHash=''] - SHA-256 hash of uploaded document.
 * @returns {{ fraudScore: number, riskLevel: string, verificationStatus: string, signals: Array<Object>, recommendedAction: string }}
 */
function evaluateFraudSignals({
  extracted,
  exactHashOffer,
  claimedOfficialOffer,
  matchedCompany,
  claimedOfferId,
  fileHash = '',
}) {
  const hrEmail = (extracted.hrEmail || '').trim().toLowerCase();
  const claimedOfferMatches = checkClaimedOfferMatches(
    claimedOfferId,
    claimedOfficialOffer,
    extracted.companyName
  );

  const collected = [
    evaluateHashSignal(exactHashOffer, claimedOfficialOffer, fileHash),
    evaluatePaymentSignal(extracted),
    evaluateHrDomainSignal(hrEmail),
    evaluateCompanySignal(matchedCompany, hrEmail),
    evaluateOfferIdSignal(claimedOfferId, claimedOfficialOffer, claimedOfferMatches),
    ...evaluateSalaryAndSignatorySignals(extracted),
    ...evaluateDocumentContentAnomalies(extracted),
  ].filter(Boolean);

  let score = FRAUD_THRESHOLDS.BASELINE_SCORE;
  const signals = [];
  for (const item of collected) {
    score += item.delta;
    signals.push(item.signal);
  }

  const clampedScore = Math.max(
    FRAUD_THRESHOLDS.MIN_SCORE,
    Math.min(FRAUD_THRESHOLDS.MAX_SCORE, Math.round(score))
  );
  const riskLevel = computeRiskLevel(clampedScore);
  const { verificationStatus, recommendedAction } = resolveStatusAndAction({
    clampedScore,
    exactHashOffer,
    claimedOfferMatches,
    claimedOfficialOffer,
    fileHash,
  });

  return {
    fraudScore: clampedScore,
    riskLevel,
    verificationStatus,
    signals,
    recommendedAction,
  };
}

module.exports = {
  parseOptionalDate,
  computeRiskLevel,
  evaluateFraudSignals,
};
