/**
 * Shared ownership and authorization predicate helpers.
 */

/**
 * Safely compares two MongoDB ObjectIds or string IDs.
 *
 * @param {import('mongoose').Types.ObjectId|string|null|undefined} idA
 * @param {import('mongoose').Types.ObjectId|string|null|undefined} idB
 * @returns {boolean} True when both IDs are truthy and equal as strings.
 */
function isSameObjectId(idA, idB) {
  if (!idA || !idB) return false;
  if (typeof idA.equals === 'function') {
    return idA.equals(idB);
  }
  return String(idA) === String(idB);
}

/**
 * Checks whether a candidate user owns an offer and is permitted to access
 * official issued offers (requires verified email for issued offers).
 *
 * @param {Object} offer - Offer document or lean object.
 * @param {Object} user - Authenticated user document.
 * @returns {boolean} True if candidate owns and may access the offer.
 */
function isCandidateOfferOwner(offer, user) {
  if (!offer || !user) return false;
  return (
    isSameObjectId(offer.candidateId, user._id) &&
    (offer.source !== 'issued' || Boolean(user.emailVerified))
  );
}

/**
 * Checks whether an HR or Company Admin user belongs to the offer's company.
 *
 * @param {Object} offer - Offer document or lean object.
 * @param {Object} user - Authenticated user document.
 * @returns {boolean} True if user is approved HR or company_admin of the company.
 */
function isCompanyOfferStaff(offer, user) {
  if (!offer || !user || !user.companyId || !offer.companyId) return false;
  if (!isSameObjectId(offer.companyId, user.companyId)) return false;
  if (user.role === 'company_admin') return true;
  if (user.role === 'hr') return user.hrApprovalStatus === 'approved';
  return false;
}

module.exports = {
  isSameObjectId,
  isCandidateOfferOwner,
  isCompanyOfferStaff,
};
