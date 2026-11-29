const fs = require('fs');
const path = require('path');
const { Offer } = require('../../models/Offer');
const { VerificationReport } = require('../../models/VerificationReport');
const { GENERATED_PDFS_DIR, OFFER_DOCS_DIR } = require('../../config/upload');
const {
  isCandidateOfferOwner,
  isCompanyOfferStaff,
} = require('../../utils/ownership');
const { parsePagination } = require('../../utils/pagination');
const AppError = require('../../utils/AppError');

/**
 * Lists officially issued offers for the authenticated HR or Company Admin's company.
 *
 * @param {Object} user - Authenticated `hr` or `company_admin` user.
 * @param {Object} [filters] - Optional status, search, page, and limit filters.
 * @returns {Promise<{ offers: Array<Object>, counts: Object, total?: number, page?: number, limit?: number }>}
 * @throws {AppError} 403 if HR account is not approved.
 */
async function listCompanyOffers(user, { status = 'all', search = '', page = 1, limit = 50 } = {}) {
  if (!user.companyId) {
    return {
      offers: [],
      counts: { all: 0, Offered: 0, Accepted: 0, Declined: 0, Withdrawn: 0, Joined: 0 },
    };
  }

  if (user.role === 'hr' && user.hrApprovalStatus !== 'approved') {
    throw new AppError('Your HR account must be approved to view company offers', 403);
  }

  const { page: safePage, limit: safeLimit, skip } = parsePagination({ page, limit }, { limit: 50 });
  const baseFilter = { companyId: user.companyId, source: 'issued' };
  const queryFilter = { ...baseFilter };

  if (status && status !== 'all') {
    queryFilter.status = status;
  }

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    queryFilter.$or = [
      { offerId: regex },
      { candidateEmail: regex },
      { candidateName: regex },
      { jobRole: regex },
      { location: regex },
    ];
  }

  const [offers, statusGroups, total] = await Promise.all([
    Offer.find(queryFilter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
    Offer.aggregate([
      { $match: baseFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Offer.countDocuments(queryFilter),
  ]);

  const counts = { all: 0, Offered: 0, Accepted: 0, Declined: 0, Withdrawn: 0, Joined: 0 };
  for (const row of statusGroups) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
      counts.all += row.count;
    }
  }

  return {
    offers: offers.map((o) => o.toJSON()),
    counts,
    total,
    page: safePage,
    limit: safeLimit,
  };
}

/**
 * Resolves the stored PDF path for an offer after verifying strict ownership/role access.
 *
 * @param {string} offerId - Target Offer ID.
 * @param {Object} user - Authenticated requesting user.
 * @returns {Promise<{ filePath: string, originalName: string, mimeType: string }>}
 * @throws {AppError} 403 when unauthorized or 404 when offer/file is missing.
 */
async function getAuthorizedOfferPdf(offerId, user) {
  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer || !offer.document?.storedName) {
    throw new AppError('Offer document not found', 404);
  }

  const isPlatformAdmin = user.role === 'platform_admin';
  const isCandidateOwner = user.role === 'candidate' && isCandidateOfferOwner(offer, user);
  const isCompanyStaff =
    (user.role === 'company_admin' || user.role === 'hr') && isCompanyOfferStaff(offer, user);
  const isUploader = await VerificationReport.exists({
    offerId: offer.offerId,
    uploadedBy: user._id,
  });

  if (!isPlatformAdmin && !isCandidateOwner && !isCompanyStaff && !isUploader) {
    throw new AppError('You are not authorized to access this offer PDF', 403);
  }

  const dir = offer.source === 'issued' ? GENERATED_PDFS_DIR : OFFER_DOCS_DIR;
  const filePath = path.join(dir, offer.document.storedName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Offer PDF file is missing from storage', 404);
  }

  return {
    filePath,
    originalName: offer.document.originalName || `${offer.offerId}.pdf`,
    mimeType: offer.document.mimeType || 'application/pdf',
  };
}

module.exports = {
  listCompanyOffers,
  getAuthorizedOfferPdf,
};
