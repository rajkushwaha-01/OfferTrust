const crypto = require('crypto');
const { Offer } = require('../models/Offer');
const { Company } = require('../models/Company');

function resolveEffectiveStatus(offer, company) {
  if (company?.isBlacklisted) return 'Company Blacklisted';
  if (offer.status === 'Withdrawn') return 'Withdrawn';
  if (company && company.verificationStatus !== 'verified') return 'Company Unverified';
  return offer.verificationStatus || 'Verified';
}

/**
 * Verifies an official Offer ID for public lookup without exposing PII or salary.
 *
 * @param {string} offerId - Public Offer ID.
 * @returns {Promise<{ found: boolean, payload: import('../types/jsdoc').PublicVerifyResult | { result: string, offerId: string } }>}
 */
async function verifyPublicOfferById(offerId) {
  const cleanId = String(offerId || '').trim();
  if (!cleanId) {
    return { found: false, payload: { result: 'Not Found', offerId: cleanId } };
  }

  const offer = await Offer.findOne({ offerId: cleanId, source: 'issued' })
    .select('offerId companyId companyName verificationStatus status issueDate')
    .lean();

  if (!offer) {
    return { found: false, payload: { result: 'Not Found', offerId: cleanId } };
  }

  const company = offer.companyId
    ? await Company.findById(offer.companyId)
        .select('name verificationStatus isBlacklisted')
        .lean()
    : null;

  const effectiveStatus = resolveEffectiveStatus(offer, company);
  const isGenuine = effectiveStatus === 'Verified';

  return {
    found: true,
    payload: {
      result: isGenuine ? 'Genuine' : 'Not Found',
      offerId: offer.offerId,
      issuingCompany: company?.name || offer.companyName,
      verificationStatus: effectiveStatus,
      issueDate: offer.issueDate,
    },
  };
}

async function verifyOfferDocumentHash(offerId, clientHash) {
  const cleanId = String(offerId || '').trim();
  const normalizedHash = String(clientHash || '').trim().toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(normalizedHash)) {
    return { found: false, hashMatch: false };
  }

  const offer = await Offer.findOne({
    offerId: cleanId,
    source: 'issued',
  })
    .select('document.sha256Hash')
    .lean();

  if (!offer || !offer.document?.sha256Hash) {
    return { found: false, hashMatch: false };
  }

  const stored = Buffer.from(offer.document.sha256Hash.toLowerCase(), 'utf8');
  const provided = Buffer.from(normalizedHash, 'utf8');
  const hashMatch =
    stored.length === provided.length && crypto.timingSafeEqual(stored, provided);

  return { found: true, hashMatch };
}

module.exports = {
  verifyPublicOfferById,
  verifyOfferDocumentHash,
};
