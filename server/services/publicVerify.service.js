const crypto = require('crypto');
const { Offer } = require('../models/Offer');
const { Company } = require('../models/Company');

async function verifyPublicOfferById(offerId) {
  const cleanId = String(offerId || '').trim();
  if (!cleanId) {
    return { found: false, payload: { result: 'Not Found', offerId: cleanId } };
  }

  const offer = await Offer.findOne({
    offerId: cleanId,
    source: 'issued',
  })
    .select('offerId companyId companyName verificationStatus status issueDate')
    .lean();

  if (!offer) {
    return {
      found: false,
      payload: {
        result: 'Not Found',
        offerId: cleanId,
      },
    };
  }

  let company = null;
  if (offer.companyId) {
    company = await Company.findById(offer.companyId)
      .select('name verificationStatus isBlacklisted')
      .lean();
  }

  let effectiveStatus = offer.verificationStatus || 'Verified';
  if (company?.isBlacklisted) {
    effectiveStatus = 'Company Blacklisted';
  } else if (offer.status === 'Withdrawn') {
    effectiveStatus = 'Withdrawn';
  } else if (company && company.verificationStatus !== 'verified') {
    effectiveStatus = 'Company Unverified';
  }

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
