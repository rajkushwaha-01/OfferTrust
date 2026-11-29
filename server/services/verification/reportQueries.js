const { Offer } = require('../../models/Offer');
const { Company } = require('../../models/Company');
const { VerificationReport } = require('../../models/VerificationReport');
const { detectOfferDuplicates } = require('../duplicate.service');
const {
  isSameObjectId,
  isCandidateOfferOwner,
  isCompanyOfferStaff,
} = require('../../utils/ownership');
const AppError = require('../../utils/AppError');

/**
 * Lists offers belonging to an authenticated candidate along with each offer's
 * latest verification report. Unverified email accounts only see self-uploaded offers.
 *
 * @param {Object} user - Authenticated candidate user.
 * @returns {Promise<Array<Object>>} Sanitized offer list with attached reports.
 */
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

async function assertTrustedHrIfNeeded(user) {
  if (user.role !== 'hr') return false;
  if (!user.companyId || user.hrApprovalStatus !== 'approved') {
    throw new AppError('Approved HR company membership is required', 403);
  }
  const company = await Company.findById(user.companyId)
    .select('verificationStatus isBlacklisted')
    .lean();
  if (!company || company.verificationStatus !== 'verified' || company.isBlacklisted) {
    throw new AppError(
      'HR report and duplicate access requires a verified, non-blacklisted company',
      403
    );
  }
  return true;
}

function isAuthorizedReportViewer({ offer, report, user, hrCompanyTrusted }) {
  if (user.role === 'platform_admin') return true;
  if (user.role === 'candidate') return isCandidateOfferOwner(offer, user);
  if ((user.role === 'hr' || user.role === 'company_admin') && isCompanyOfferStaff(offer, user)) {
    return true;
  }
  if (!report || !isSameObjectId(report.uploadedBy, user._id)) return false;
  return user.role !== 'hr' || (hrCompanyTrusted && isSameObjectId(offer.companyId, user.companyId));
}

/**
 * Retrieves an offer, its latest verification report, and live duplicate findings
 * after verifying strict role and ownership authorization.
 *
 * @param {string} offerId - Offer identifier (`OT-...` or `OT-UP-...`).
 * @param {Object} user - Authenticated user requesting access.
 * @returns {Promise<{ offer: Object, report: Object|null, duplicates: Array<Object> }>}
 * @throws {AppError} 403 when unauthorized or 404 when offer does not exist.
 */
async function getOfferAndReport(offerId, user) {
  const hrCompanyTrusted = await assertTrustedHrIfNeeded(user);

  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer) {
    throw new AppError('Offer not found', 404);
  }

  const report = await VerificationReport.findOne({ offerId: offer.offerId }).sort({
    createdAt: -1,
  });

  if (!isAuthorizedReportViewer({ offer, report, user, hrCompanyTrusted })) {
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
  listCandidateOffers,
  getOfferAndReport,
};
