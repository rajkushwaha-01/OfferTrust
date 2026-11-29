const { Offer } = require('../models/Offer');
const { VerificationReport } = require('../models/VerificationReport');
const { Company } = require('../models/Company');
const {
  normalizeText,
  normalizeCompanyName,
  tokenSimilarity,
  ctcSimilarity,
  isViewerAuthorizedForOffer,
  formatDuplicateFinding,
} = require('./duplicate/matchers');

function checkExactHashMatch(other, { fileHash, seenKeys, viewerUser, verifiedHrCompany, findings }) {
  if (!fileHash || other.document?.sha256Hash !== fileHash) return;
  const key = `hash:${other.offerId}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key);

  const sameOwner = isViewerAuthorizedForOffer(other, viewerUser, verifiedHrCompany);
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

function checkReusedOfferIdMatch(other, { claimedOfferId, normEmail, seenKeys, viewerUser, verifiedHrCompany, findings }) {
  if (!claimedOfferId || other.offerId !== claimedOfferId) return;
  const key = `id:${other.offerId}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key);

  const sameCandidate = normEmail && other.candidateEmail?.toLowerCase() === normEmail;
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

function checkFuzzyMatch(other, ctx) {
  const { normCompany, normRole, companyName, jobRole, candidateName, normEmail, ctc, sameCandidate, seenKeys, viewerUser, verifiedHrCompany, findings } = ctx;
  if (!normCompany || !normRole) return;

  const compSim = tokenSimilarity(
    normalizeCompanyName(companyName) || companyName,
    normalizeCompanyName(other.companyName) || other.companyName
  );
  const roleSim = tokenSimilarity(jobRole, other.jobRole);
  const candSim = sameCandidate
    ? 1
    : Math.max(
        candidateName && other.candidateName ? tokenSimilarity(candidateName, other.candidateName) : 0,
        normEmail && other.candidateEmail === normEmail ? 1 : 0
      );
  const compCtcSim = ctc && other.ctc ? ctcSimilarity(ctc, other.ctc) : 0;
  const weightedScore = candSim * 0.35 + compSim * 0.3 + roleSim * 0.25 + compCtcSim * 0.1;

  if (compSim >= 0.6 && roleSim >= 0.5 && weightedScore >= 0.72) {
    const key = `fuzzy:${other.offerId}`;
    if (seenKeys.has(key)) return;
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

/**
 * Finds exact hash, reused Offer ID, exact (candidate, company, role),
 * and fuzzy (candidate, company, role, CTC) duplicates while redacting
 * confidential peer references when the viewer is unauthorized.
 *
 * @param {Object} params - Duplicate detection inputs.
 * @returns {Promise<Array<Object>>} Privacy-safe duplicate findings.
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

  const [candidateOffers, reportsWithSameClaimedId] = await Promise.all([
    Offer.find(excludeOfferId ? { offerId: { $ne: excludeOfferId } } : {})
      .select(
        'offerId source companyId companyName candidateId candidateEmail candidateName jobRole ctc verificationStatus document.sha256Hash'
      )
      .lean(),
    claimedOfferId
      ? VerificationReport.find({
          'extracted.offerId': claimedOfferId,
          offerId: { $ne: excludeOfferId },
        })
          .select('offerId uploadedBy extracted.companyName extracted.jobRole')
          .lean()
      : Promise.resolve([]),
  ]);

  const normEmail = String(candidateEmail || '').toLowerCase().trim();
  const normCompany = normalizeText(companyName);
  const normRole = normalizeText(jobRole);

  for (const other of candidateOffers) {
    checkExactHashMatch(other, { fileHash, seenKeys, viewerUser, verifiedHrCompany, findings });
    checkReusedOfferIdMatch(other, {
      claimedOfferId,
      normEmail,
      seenKeys,
      viewerUser,
      verifiedHrCompany,
      findings,
    });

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
            message: 'Duplicate candidate + company + job role record detected in OfferTrust.',
            matchedOffer: other,
            viewerUser,
            verifiedHrCompany,
          })
        );
      }
      continue;
    }

    checkFuzzyMatch(other, {
      normCompany,
      normRole,
      companyName,
      jobRole,
      candidateName,
      normEmail,
      ctc,
      sameCandidate,
      seenKeys,
      viewerUser,
      verifiedHrCompany,
      findings,
    });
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
