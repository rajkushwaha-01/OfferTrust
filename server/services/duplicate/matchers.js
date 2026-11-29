const LEGAL_SUFFIXES = new Set([
  'pvt',
  'ltd',
  'private',
  'limited',
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'llc',
  'llp',
  'co',
]);

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCompanyName(str) {
  const tokens = normalizeText(str)
    .split(' ')
    .filter((t) => t && !LEGAL_SUFFIXES.has(t));
  return tokens.join(' ');
}

/**
 * Computes Dice token similarity between two strings (0-1).
 *
 * @param {string} a - First string.
 * @param {string} b - Second string.
 * @returns {number} Similarity score between 0 and 1.
 */
function tokenSimilarity(a, b) {
  const normA = normalizeText(a);
  const normB = normalizeText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const setA = new Set(normA.split(' '));
  const setB = new Set(normB.split(' '));
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const dice = (2 * intersection) / (setA.size + setB.size);
  if ((normA.includes(normB) || normB.includes(normA)) && Math.min(normA.length, normB.length) >= 4) {
    return Math.max(dice, 0.8);
  }
  return dice;
}

function ctcSimilarity(ctcA, ctcB) {
  const a = Number(ctcA);
  const b = Number(ctcB);
  if (!a || !b || a <= 0 || b <= 0) return 0;
  const diff = Math.abs(a - b);
  const maxVal = Math.max(a, b);
  if (diff / maxVal <= 0.01) return 1;
  if (diff / maxVal <= 0.1) return 0.85;
  if (diff / maxVal <= 0.2) return 0.6;
  return 0;
}

/**
 * Determines whether a viewer is authorized to inspect unredacted duplicate reference details.
 *
 * @param {Object} targetOffer - Matched offer document.
 * @param {Object|null} viewerUser - Requesting user.
 * @param {boolean} [verifiedHrCompany=false] - Whether HR belongs to a verified non-blacklisted company.
 * @returns {boolean} True when viewer may see offer reference details.
 */
function isStaffAuthorizedForOffer(targetOffer, viewerUser, verifiedHrCompany) {
  const isHr = viewerUser.role === 'hr';
  if (isHr && (viewerUser.hrApprovalStatus !== 'approved' || !verifiedHrCompany)) {
    return false;
  }
  return Boolean(
    targetOffer.companyId &&
      viewerUser.companyId &&
      String(targetOffer.companyId) === String(viewerUser.companyId)
  );
}

function isViewerAuthorizedForOffer(targetOffer, viewerUser, verifiedHrCompany = false) {
  if (!viewerUser || !targetOffer) return false;
  if (viewerUser.role === 'platform_admin') return true;
  if (viewerUser.role === 'candidate') {
    const sameCandidate = String(targetOffer.candidateId || '') === String(viewerUser._id || '');
    return sameCandidate && (targetOffer.source !== 'issued' || Boolean(viewerUser.emailVerified));
  }
  if (viewerUser.role === 'hr' || viewerUser.role === 'company_admin') {
    return isStaffAuthorizedForOffer(targetOffer, viewerUser, verifiedHrCompany);
  }
  return false;
}

function formatDuplicateFinding({
  matchType,
  severity,
  similarityScore,
  message,
  matchedOffer,
  viewerUser,
  verifiedHrCompany,
}) {
  const authorized = isViewerAuthorizedForOffer(matchedOffer, viewerUser, verifiedHrCompany);
  return {
    matchType,
    severity,
    similarityScore: Math.round(similarityScore),
    message,
    redacted: !authorized,
    reference: authorized
      ? {
          offerId: matchedOffer.offerId,
          companyName: matchedOffer.companyName,
          jobRole: matchedOffer.jobRole,
          source: matchedOffer.source,
          verificationStatus: matchedOffer.verificationStatus,
        }
      : null,
  };
}

module.exports = {
  normalizeText,
  normalizeCompanyName,
  tokenSimilarity,
  ctcSimilarity,
  isViewerAuthorizedForOffer,
  formatDuplicateFinding,
};
