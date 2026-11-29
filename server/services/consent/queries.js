const { Offer } = require('../../models/Offer');
const { User } = require('../../models/User');
const { ConsentRequest } = require('../../models/ConsentRequest');
const AppError = require('../../utils/AppError');

/**
 * Synchronizes approved consent requests whose `expiresAt` has passed to `expired`.
 *
 * @param {Array<Object>} requests - Array of ConsentRequest documents.
 * @returns {Promise<Array<Object>>} The same array with updated statuses.
 */
async function syncExpiredGrants(requests) {
  const now = new Date();
  const expiredIds = [];
  for (const r of requests) {
    if (r.status === 'approved' && r.expiresAt && r.expiresAt <= now) {
      r.status = 'expired';
      expiredIds.push(r._id);
    }
  }
  if (expiredIds.length > 0) {
    await ConsentRequest.updateMany({ _id: { $in: expiredIds } }, { status: 'expired' });
  }
  return requests;
}

/**
 * Searches for a verified candidate's non-private offers by email for HR consent requests.
 * Never exposes company name, job role, or salary before consent is granted.
 *
 * @param {Object} hrUser - Authenticated approved HR user.
 * @param {string} emailQuery - Candidate email search query.
 * @returns {Promise<{ found: boolean, candidate: Object|null, offers: Array<Object> }>}
 */
async function searchCandidateForHr(hrUser, emailQuery) {
  if (hrUser.role !== 'hr' || hrUser.hrApprovalStatus !== 'approved' || !hrUser.companyId) {
    throw new AppError('Approved HR membership is required to search candidates', 403);
  }

  const email = String(emailQuery || '').toLowerCase().trim();
  if (!email) {
    throw new AppError('Candidate email is required', 400);
  }

  const candidate = await User.findOne({ email, role: 'candidate', emailVerified: true })
    .select('name email emailVerified')
    .lean();

  const offers = candidate
    ? await Offer.find({
        candidateId: candidate._id,
        'privacy.visibility': { $ne: 'private' },
      })
        .select('offerId verificationStatus source privacy.visibility')
        .sort({ createdAt: -1 })
        .lean()
    : [];

  if (!candidate && offers.length === 0) {
    return { found: false, candidate: null, offers: [] };
  }

  return {
    found: true,
    candidate: candidate ? { name: candidate.name, email: candidate.email } : { name: '', email },
    offers: offers.map((o) => ({
      offerId: o.offerId,
      verificationStatus: o.verificationStatus,
      source: o.source,
      visibility: o.privacy?.visibility || 'restricted',
    })),
  };
}

/**
 * Lists consent requests directed to the authenticated candidate.
 *
 * @param {Object} candidateUser - Authenticated candidate user.
 * @returns {Promise<Array<Object>>} Consent requests with expired grants synced.
 */
async function listCandidateConsentRequests(candidateUser) {
  if (!candidateUser.emailVerified) return [];
  const list = await ConsentRequest.find({ candidateId: candidateUser._id }).sort({
    createdAt: -1,
  });
  await syncExpiredGrants(list);
  return list.map((r) => r.toJSON());
}

/**
 * Lists consent requests initiated by the authenticated HR user.
 *
 * @param {Object} hrUser - Authenticated HR user.
 * @returns {Promise<Array<Object>>} Consent requests with expired grants synced.
 */
async function listHrConsentRequests(hrUser) {
  const list = await ConsentRequest.find({ requesterHrId: hrUser._id }).sort({
    createdAt: -1,
  });
  await syncExpiredGrants(list);
  return list.map((r) => r.toJSON());
}

module.exports = {
  syncExpiredGrants,
  searchCandidateForHr,
  listCandidateConsentRequests,
  listHrConsentRequests,
};
