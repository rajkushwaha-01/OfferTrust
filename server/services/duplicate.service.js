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

  const sameCandidate = Boolean(normEmail && other.candidateEmail?.toLowerCase() === normEmail);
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

function computeCandidateSimilarity(other, candidateName, normEmail, sameCandidate) {
  if (sameCandidate) return 1;
  const nameSim =
    candidateName && other.candidateName ? tokenSimilarity(candidateName, other.candidateName) : 0;
  const emailSim = normEmail && other.candidateEmail === normEmail ? 1 : 0;
  return Math.max(nameSim, emailSim);
}

function buildFuzzyCandidateScore({ other, companyName, jobRole, candidateName, normEmail, ctc, sameCandidate }) {
  const compSim = tokenSimilarity(
    normalizeCompanyName(companyName) || companyName,
    normalizeCompanyName(other.companyName) || other.companyName
  );
  const roleSim = tokenSimilarity(jobRole, other.jobRole);
  const candSim = computeCandidateSimilarity(other, candidateName, normEmail, sameCandidate);
  const compCtcSim = ctc && other.ctc ? ctcSimilarity(ctc, other.ctc) : 0;
  const weightedScore = candSim * 0.35 + compSim * 0.3 + roleSim * 0.25 + compCtcSim * 0.1;
  return { compSim, roleSim, candSim, weightedScore };
}

function checkFuzzyMatch(other, ctx) {
  const { normCompany, normRole, seenKeys, viewerUser, verifiedHrCompany, findings } = ctx;
  if (!normCompany || !normRole) return;

  const { compSim, roleSim, candSim, weightedScore } = buildFuzzyCandidateScore({ ...ctx, other });
  if (compSim < 0.6 || roleSim < 0.5 || weightedScore < 0.72) return;

  const key = `fuzzy:${other.offerId}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key);

  const isNearDup = candSim >= 0.5;
  findings.push(
    formatDuplicateFinding({
      matchType: 'fuzzy_match',
      severity: isNearDup ? 'warning' : 'info',
      similarityScore: weightedScore * 100,
      message: isNearDup
        ? 'Near-duplicate offer detected with similar candidate, company, role, and compensation.'
        : 'Similar company, role, and compensation pattern detected across records (peer details protected).',
      matchedOffer: other,
      viewerUser,
      verifiedHrCompany,
    })
  );
}

function isSameCandidateRecord(other, normEmail, candidateName) {
  if (normEmail && other.candidateEmail?.toLowerCase() === normEmail) return true;
  if (!candidateName || !other.candidateName) return false;
  return normalizeText(candidateName) === normalizeText(other.candidateName);
}

function evaluateOfferAgainstCandidate(other, ctx) {
  const { fileHash, claimedOfferId, normEmail, candidateName, normCompany, normRole, seenKeys, viewerUser, verifiedHrCompany, findings } = ctx;
  checkExactHashMatch(other, { fileHash, seenKeys, viewerUser, verifiedHrCompany, findings });
  checkReusedOfferIdMatch(other, { claimedOfferId, normEmail, seenKeys, viewerUser, verifiedHrCompany, findings });

  const sameCandidate = isSameCandidateRecord(other, normEmail, candidateName);
  const exactCompany = Boolean(normCompany && normalizeText(other.companyName) === normCompany);
  const exactRole = Boolean(normRole && normalizeText(other.jobRole) === normRole);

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
    return;
  }

  checkFuzzyMatch(other, { ...ctx, sameCandidate });
}

function buildClaimedReportReference(rep, showRef) {
  if (!showRef) return null;
  const extracted = rep.extracted || {};
  return {
    offerId: rep.offerId,
    companyName: extracted.companyName || 'Uploaded Document',
    jobRole: extracted.jobRole || '—',
    source: 'uploaded',
    verificationStatus: 'Pending Verification',
  };
}

function buildClaimedReportFinding(rep, viewerUser, verifiedHrCompany) {
  const isViewer = Boolean(viewerUser);
  const isHr = isViewer && viewerUser.role === 'hr';
  const sameUploader =
    isViewer && String(rep.uploadedBy) === String(viewerUser._id) && (!isHr || verifiedHrCompany);
  const showRef = sameUploader || (isViewer && viewerUser.role === 'platform_admin');

  return {
    matchType: 'reused_offer_id',
    severity: sameUploader ? 'warning' : 'critical',
    similarityScore: 100,
    message: sameUploader
      ? 'You already uploaded another document referencing this same Offer ID.'
      : 'Another user previously uploaded a document claiming this same Offer ID.',
    redacted: !showRef,
    reference: buildClaimedReportReference(rep, showRef),
  };
}

function appendClaimedReportMatches(reports, { seenKeys, viewerUser, verifiedHrCompany, findings }) {
  for (const rep of reports) {
    const key = `rep_id:${rep.offerId}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    findings.push(buildClaimedReportFinding(rep, viewerUser, verifiedHrCompany));
  }
}

async function checkIsVerifiedHrCompany(viewerUser) {
  if (viewerUser?.role !== 'hr' || viewerUser.hrApprovalStatus !== 'approved' || !viewerUser.companyId) {
    return false;
  }
  return Boolean(
    await Company.exists({
      _id: viewerUser.companyId,
      verificationStatus: 'verified',
      isBlacklisted: false,
    })
  );
}

function buildDuplicateContext(params, verifiedHrCompany, findings) {
  return {
    fileHash: params.fileHash,
    claimedOfferId: params.claimedOfferId,
    normEmail: String(params.candidateEmail || '').toLowerCase().trim(),
    candidateName: params.candidateName,
    companyName: params.companyName,
    jobRole: params.jobRole,
    ctc: params.ctc,
    normCompany: normalizeText(params.companyName),
    normRole: normalizeText(params.jobRole),
    seenKeys: new Set(),
    viewerUser: params.viewerUser,
    verifiedHrCompany,
    findings,
  };
}

/**
 * Finds exact hash, reused Offer ID, exact (candidate, company, role),
 * and fuzzy (candidate, company, role, CTC) duplicates while redacting
 * confidential peer references when the viewer is unauthorized.
 */
async function detectOfferDuplicates(params = {}) {
  const { excludeOfferId = '', claimedOfferId = '', viewerUser = null } = params;
  const findings = [];
  const verifiedHrCompany = await checkIsVerifiedHrCompany(viewerUser);

  const [candidateOffers, reportsWithSameClaimedId] = await Promise.all([
    Offer.find(excludeOfferId ? { offerId: { $ne: excludeOfferId } } : {})
      .select('offerId source companyId companyName candidateId candidateEmail candidateName jobRole ctc verificationStatus document.sha256Hash')
      .lean(),
    claimedOfferId
      ? VerificationReport.find({ 'extracted.offerId': claimedOfferId, offerId: { $ne: excludeOfferId } })
          .select('offerId uploadedBy extracted.companyName extracted.jobRole')
          .lean()
      : Promise.resolve([]),
  ]);

  const ctx = buildDuplicateContext(params, verifiedHrCompany, findings);
  for (const other of candidateOffers) {
    evaluateOfferAgainstCandidate(other, ctx);
  }
  appendClaimedReportMatches(reportsWithSameClaimedId, ctx);
  return findings;
}

module.exports = {
  detectOfferDuplicates,
  isViewerAuthorizedForOffer,
  tokenSimilarity,
};
