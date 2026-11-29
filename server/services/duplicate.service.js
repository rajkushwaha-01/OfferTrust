const { Offer } = require('../models/Offer');
const { VerificationReport } = require('../models/VerificationReport');
const { Company } = require('../models/Company');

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

function isViewerAuthorizedForOffer(
  targetOffer,
  viewerUser,
  verifiedHrCompany = false
) {
  if (!viewerUser || !targetOffer) return false;
  if (viewerUser.role === 'platform_admin') return true;

  if (viewerUser.role === 'candidate') {
    const sameOwner =
      targetOffer.candidateId &&
      viewerUser._id &&
      String(targetOffer.candidateId) === String(viewerUser._id) &&
      (targetOffer.source !== 'issued' || viewerUser.emailVerified);
    return Boolean(sameOwner);
  }

  if (viewerUser.role === 'hr' || viewerUser.role === 'company_admin') {
    return Boolean(
      (viewerUser.role !== 'hr' ||
        (viewerUser.hrApprovalStatus === 'approved' && verifiedHrCompany)) &&
      targetOffer.companyId &&
        viewerUser.companyId &&
        String(targetOffer.companyId) === String(viewerUser.companyId)
    );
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
  const authorized = isViewerAuthorizedForOffer(
    matchedOffer,
    viewerUser,
    verifiedHrCompany
  );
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

/**
 * Finds exact hash, reused Offer ID, exact (candidate, company, role),
 * and fuzzy (candidate, company, role, CTC) duplicates while redacting
 * confidential peer references when the viewer is unauthorized.
 */
async function detectOfferDuplicates({
  excludeOfferId = '',
  fileHash = '',
  claimedOfferId = '',
  candidateEmail = '',
  candidateName = '',
  companyName = '',
  jobRole = '',
  ctc = 0,
  viewerUser = null,
}) {
  const findings = [];
  const seenKeys = new Set();
  const verifiedHrCompany = Boolean(
    viewerUser?.role === 'hr' &&
      viewerUser.hrApprovalStatus === 'approved' &&
      viewerUser.companyId &&
      (await Company.exists({
        _id: viewerUser.companyId,
        verificationStatus: 'verified',
        isBlacklisted: false,
      }))
  );

  const candidateOffers = await Offer.find(
    excludeOfferId ? { offerId: { $ne: excludeOfferId } } : {}
  )
    .select(
      'offerId source companyId companyName candidateId candidateEmail candidateName jobRole ctc verificationStatus document.sha256Hash'
    )
    .lean();

  const normEmail = String(candidateEmail || '').toLowerCase().trim();
  const normCompany = normalizeText(companyName);
  const normRole = normalizeText(jobRole);

  // Also fetch uploaded VerificationReports that claimed the same Offer ID
  let reportsWithSameClaimedId = [];
  if (claimedOfferId) {
    reportsWithSameClaimedId = await VerificationReport.find({
      'extracted.offerId': claimedOfferId,
      offerId: { $ne: excludeOfferId },
    })
      .select('offerId uploadedBy extracted.companyName extracted.jobRole')
      .lean();
  }

  for (const other of candidateOffers) {
    // 1. Exact SHA-256 document hash match
    if (fileHash && other.document?.sha256Hash === fileHash) {
      const key = `hash:${other.offerId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const sameOwner = isViewerAuthorizedForOffer(
          other,
          viewerUser,
          verifiedHrCompany
        );
        findings.push(
          formatDuplicateFinding({
            matchType: 'exact_hash',
            severity: other.source === 'issued' ? 'info' : sameOwner ? 'warning' : 'critical',
            similarityScore: 100,
            message:
              other.source === 'issued'
                ? 'Exact SHA-256 match with an officially issued OfferTrust document.'
                : sameOwner
                ? 'You previously uploaded an identical copy of this document.'
                : 'Identical document hash was already submitted by another user.',
            matchedOffer: other,
            viewerUser,
            verifiedHrCompany,
          })
        );
      }
    }

    // 2. Reused Offer ID check
    if (claimedOfferId && other.offerId === claimedOfferId) {
      const key = `id:${other.offerId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const sameCandidate =
          normEmail && other.candidateEmail?.toLowerCase() === normEmail;
        findings.push(
          formatDuplicateFinding({
            matchType: 'reused_offer_id',
            severity: sameCandidate ? 'info' : 'critical',
            similarityScore: 100,
            message: sameCandidate
              ? 'Offer ID matches an existing record associated with your email.'
              : 'Reused Offer ID collision: this Offer ID is already bound to another candidate record.',
            matchedOffer: other,
            viewerUser,
            verifiedHrCompany,
          })
        );
      }
    }

    // 3. Same candidate + company + role exact match
    const sameCandidate =
      (normEmail && other.candidateEmail?.toLowerCase() === normEmail) ||
      (candidateName &&
        other.candidateName &&
        normalizeText(candidateName) === normalizeText(other.candidateName));
    const exactCompany = normCompany && normalizeText(other.companyName) === normCompany;
    const exactRole = normRole && normalizeText(other.jobRole) === normRole;

    if (sameCandidate && exactCompany && exactRole) {
      const key = `exact_ccr:${other.offerId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        findings.push(
          formatDuplicateFinding({
            matchType: 'same_candidate_company_role',
            severity: 'warning',
            similarityScore: 100,
            message:
              'Duplicate candidate + company + job role record detected in OfferTrust.',
            matchedOffer: other,
            viewerUser,
            verifiedHrCompany,
          })
        );
      }
      continue;
    }

    // 4. Fuzzy match across candidate, company, role, and CTC
    if (normCompany && normRole) {
      const compSim = tokenSimilarity(
        normalizeCompanyName(companyName) || companyName,
        normalizeCompanyName(other.companyName) || other.companyName
      );
      const roleSim = tokenSimilarity(jobRole, other.jobRole);
      const candSim = sameCandidate
        ? 1
        : Math.max(
            candidateName && other.candidateName
              ? tokenSimilarity(candidateName, other.candidateName)
              : 0,
            normEmail && other.candidateEmail === normEmail ? 1 : 0
          );
      const compCtcSim = ctc && other.ctc ? ctcSimilarity(ctc, other.ctc) : 0;

      const weightedScore =
        candSim * 0.35 + compSim * 0.3 + roleSim * 0.25 + compCtcSim * 0.1;

      if (compSim >= 0.6 && roleSim >= 0.5 && weightedScore >= 0.72) {
        const key = `fuzzy:${other.offerId}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          findings.push(
            formatDuplicateFinding({
              matchType: 'fuzzy_match',
              severity: candSim < 0.5 ? 'info' : 'warning',
              similarityScore: weightedScore * 100,
              message:
                candSim >= 0.5
                  ? 'Near-duplicate offer detected with similar candidate, company, role, and compensation.'
                  : 'Similar company, role, and compensation pattern detected across records (peer details protected).',
              matchedOffer: other,
              viewerUser,
              verifiedHrCompany,
            })
          );
        }
      }
    }
  }

  for (const rep of reportsWithSameClaimedId) {
    const key = `rep_id:${rep.offerId}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const sameUploader =
      viewerUser &&
      String(rep.uploadedBy) === String(viewerUser._id) &&
      (viewerUser.role !== 'hr' || verifiedHrCompany);
    findings.push({
      matchType: 'reused_offer_id',
      severity: sameUploader ? 'warning' : 'critical',
      similarityScore: 100,
      message: sameUploader
        ? 'You already uploaded another document referencing this same Offer ID.'
        : 'Another user previously uploaded a document claiming this same Offer ID.',
      redacted: !sameUploader && viewerUser?.role !== 'platform_admin',
      reference:
        sameUploader || viewerUser?.role === 'platform_admin'
          ? {
              offerId: rep.offerId,
              companyName: rep.extracted?.companyName || 'Uploaded Document',
              jobRole: rep.extracted?.jobRole || '—',
              source: 'uploaded',
              verificationStatus: 'Pending Verification',
            }
          : null,
    });
  }

  return findings;
}

module.exports = {
  detectOfferDuplicates,
  isViewerAuthorizedForOffer,
  tokenSimilarity,
};
