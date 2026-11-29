const { Offer } = require('../models/Offer');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { ConsentRequest } = require('../models/ConsentRequest');
const { MS_PER_DAY } = require('../constants');
const { isCandidateOfferOwner, isSameObjectId } = require('../utils/ownership');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const queries = require('./consent/queries');
const AppError = require('../utils/AppError');

const SHAREABLE_OFFER_FIELDS = [
  'companyName',
  'jobRole',
  'location',
  'currency',
  'ctc',
  'fixedSalary',
  'variableSalary',
  'joiningDate',
  'expiryDate',
  'status',
  'verificationStatus',
];

function isCandidateOwnerOfConsent(consent, user) {
  return Boolean(user.emailVerified && isSameObjectId(consent.candidateId, user._id));
}

/**
 * Updates visibility and hidden fields policy on a candidate's offer.
 *
 * @param {Object} candidateUser - Authenticated candidate user.
 * @param {string} offerId - Offer ID.
 * @param {{ visibility: string, hiddenFields?: Array<string> }} policy - Privacy settings.
 * @returns {Promise<Object>} Updated Offer JSON.
 */
async function updateOfferPrivacy(candidateUser, offerId, { visibility, hiddenFields }) {
  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer) {
    throw new AppError('Offer not found', 404);
  }
  if (!isCandidateOfferOwner(offer, candidateUser)) {
    throw new AppError('You can only update privacy settings on your own offers', 403);
  }

  const sanitizedHidden = (hiddenFields || []).filter((f) =>
    SHAREABLE_OFFER_FIELDS.includes(f)
  );

  offer.privacy = { visibility, hiddenFields: sanitizedHidden };
  await offer.save();

  await appendAuditLog({
    actorId: candidateUser._id,
    actorRole: candidateUser.role,
    action: 'PRIVACY_UPDATED',
    entityType: 'Offer',
    entityId: offer.offerId,
    metadata: { visibility, hiddenFieldCount: sanitizedHidden.length },
  });

  return offer.toJSON();
}

function assertApprovedHrForConsent(hrUser) {
  if (hrUser.role !== 'hr' || hrUser.hrApprovalStatus !== 'approved' || !hrUser.companyId) {
    throw new AppError('Approved HR membership is required to request consent', 403);
  }
}

/**
 * Creates a field-level consent access request from an approved HR user to a candidate.
 *
 * @param {Object} hrUser - Authenticated approved HR user.
 * @param {Object} input - Request details (candidateEmail, offerId, purpose, requestedFields, expiresInDays).
 * @returns {Promise<Object>} Created ConsentRequest JSON.
 */
async function createConsentRequest(
  hrUser,
  { candidateEmail, offerId, purpose, requestedFields, expiresInDays = 14 }
) {
  assertApprovedHrForConsent(hrUser);

  const company = await Company.findById(hrUser.companyId);
  if (!company) {
    throw new AppError('HR company record not found', 404);
  }

  const cleanEmail = candidateEmail.toLowerCase().trim();
  const offer = await Offer.findOne({
    offerId: offerId.trim(),
    candidateEmail: cleanEmail,
  });

  if (!offer || offer.privacy?.visibility === 'private') {
    throw new AppError('Offer is unavailable or marked private by the candidate', 404);
  }

  const validFields = (requestedFields || []).filter((f) =>
    SHAREABLE_OFFER_FIELDS.includes(f)
  );
  if (validFields.length === 0) {
    throw new AppError('Select at least one valid offer field to request', 400);
  }

  const days = Math.min(90, Math.max(1, Number(expiresInDays) || 14));
  const expiresAt = new Date(Date.now() + days * MS_PER_DAY);

  const candidateUser = await User.findOne({
    email: cleanEmail,
    role: 'candidate',
    emailVerified: true,
  }).select('_id email');

  const reqDoc = await ConsentRequest.create({
    offerId: offer.offerId,
    offerObjectId: offer._id,
    candidateId: offer.candidateId || candidateUser?._id || null,
    candidateEmail: cleanEmail,
    requesterHrId: hrUser._id,
    requesterHrName: hrUser.name,
    requesterHrEmail: hrUser.email,
    requesterCompanyId: company._id,
    requesterCompanyName: company.name,
    purpose: purpose.trim(),
    requestedFields: validFields,
    approvedFields: [],
    status: 'pending',
    expiresAt,
  });

  await createNotification({
    recipientId: reqDoc.candidateId,
    recipientEmail: cleanEmail,
    type: 'access_request',
    title: `Access request from ${company.name}`,
    message: `${hrUser.name} (${company.name}) requested access to ${validFields.length} field(s) on offer ${offer.offerId}.`,
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
  });

  await appendAuditLog({
    actorId: hrUser._id,
    actorRole: hrUser.role,
    action: 'CONSENT_REQUESTED',
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
    companyId: company._id,
    metadata: { offerId: offer.offerId, requestedFields: validFields },
  });

  return reqDoc.toJSON();
}

/**
 * Approves (with selective field list) or denies a pending consent request as the owning candidate.
 *
 * @param {Object} candidateUser - Authenticated candidate user.
 * @param {string} requestId - ConsentRequest ObjectId.
 * @param {Object} input - Decision payload (`approve`/`deny`, `approvedFields`, `expiresInDays`, `decisionNote`).
 * @returns {Promise<Object>} Updated ConsentRequest JSON.
 */
async function decideConsentRequest(
  candidateUser,
  requestId,
  { decision, approvedFields = [], expiresInDays, decisionNote = '' }
) {
  const reqDoc = await ConsentRequest.findById(requestId);
  if (!reqDoc) {
    throw new AppError('Consent request not found', 404);
  }
  if (!isCandidateOwnerOfConsent(reqDoc, candidateUser)) {
    throw new AppError('You can only respond to your own consent requests', 403);
  }
  if (reqDoc.status !== 'pending') {
    throw new AppError(`Cannot modify a request that is already ${reqDoc.status}`, 400);
  }

  reqDoc.decidedAt = new Date();
  reqDoc.decisionNote = decisionNote.trim();

  if (decision === 'approve') {
    const allowed = approvedFields.filter(
      (f) => SHAREABLE_OFFER_FIELDS.includes(f) && reqDoc.requestedFields.includes(f)
    );
    if (allowed.length === 0) {
      throw new AppError('Select at least one requested field to approve', 400);
    }
    reqDoc.status = 'approved';
    reqDoc.approvedFields = allowed;
    if (expiresInDays) {
      const days = Math.min(90, Math.max(1, Number(expiresInDays)));
      reqDoc.expiresAt = new Date(Date.now() + days * MS_PER_DAY);
    }
  } else {
    reqDoc.status = 'denied';
    reqDoc.approvedFields = [];
  }

  await reqDoc.save();

  await createNotification({
    recipientId: reqDoc.requesterHrId,
    recipientEmail: reqDoc.requesterHrEmail,
    type: 'consent_decision',
    title: `Consent request ${reqDoc.status}`,
    message: `Candidate ${reqDoc.status} your access request for offer ${reqDoc.offerId}.`,
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
  });

  await appendAuditLog({
    actorId: candidateUser._id,
    actorRole: candidateUser.role,
    action: reqDoc.status === 'approved' ? 'CONSENT_GRANTED' : 'CONSENT_DENIED',
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
    companyId: reqDoc.requesterCompanyId,
    metadata: { offerId: reqDoc.offerId, approvedFields: reqDoc.approvedFields },
  });

  return reqDoc.toJSON();
}

/**
 * Immediately revokes an active approved consent grant.
 *
 * @param {Object} candidateUser - Authenticated candidate user.
 * @param {string} requestId - ConsentRequest ObjectId.
 * @returns {Promise<Object>} Revoked ConsentRequest JSON.
 */
async function revokeConsentRequest(candidateUser, requestId) {
  const reqDoc = await ConsentRequest.findById(requestId);
  if (!reqDoc) {
    throw new AppError('Consent request not found', 404);
  }
  if (!isCandidateOwnerOfConsent(reqDoc, candidateUser)) {
    throw new AppError('You can only revoke your own consent grants', 403);
  }
  if (reqDoc.status !== 'approved') {
    throw new AppError('Only active approved grants can be revoked', 400);
  }

  reqDoc.status = 'revoked';
  reqDoc.revokedAt = new Date();
  reqDoc.approvedFields = [];
  await reqDoc.save();

  await createNotification({
    recipientId: reqDoc.requesterHrId,
    recipientEmail: reqDoc.requesterHrEmail,
    type: 'consent_decision',
    title: 'Consent access revoked',
    message: `Candidate revoked access to offer ${reqDoc.offerId}.`,
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
  });

  await appendAuditLog({
    actorId: candidateUser._id,
    actorRole: candidateUser.role,
    action: 'CONSENT_REVOKED',
    entityType: 'ConsentRequest',
    entityId: reqDoc._id.toString(),
    companyId: reqDoc.requesterCompanyId,
    metadata: { offerId: reqDoc.offerId },
  });

  return reqDoc.toJSON();
}

async function assertGrantActiveForHr(reqDoc, hrUser) {
  if (!reqDoc) {
    throw new AppError('Consent request not found', 404);
  }
  if (!isSameObjectId(reqDoc.requesterHrId, hrUser._id)) {
    throw new AppError('You do not own this consent request', 403);
  }
  if (reqDoc.status === 'revoked') {
    throw new AppError('Access was revoked by the candidate', 403);
  }
  if (reqDoc.status === 'denied') {
    throw new AppError('Access request was denied by the candidate', 403);
  }
  if (reqDoc.status === 'pending') {
    throw new AppError('Consent request is still pending candidate approval', 403);
  }
  if (reqDoc.status === 'expired' || reqDoc.expiresAt <= new Date()) {
    if (reqDoc.status !== 'expired') {
      reqDoc.status = 'expired';
      await reqDoc.save();
    }
    throw new AppError('Consent grant has expired', 403);
  }
}

/**
 * Returns consented, field-masked offer data to the requesting HR user.
 *
 * @param {Object} hrUser - Authenticated HR user.
 * @param {string} requestId - ConsentRequest ObjectId.
 * @returns {Promise<{ consent: Object, offerData: Object, maskedFields: Array<string> }>}
 */
async function getConsentedOfferDataForHr(hrUser, requestId) {
  const reqDoc = await ConsentRequest.findById(requestId);
  await assertGrantActiveForHr(reqDoc, hrUser);

  const offer = await Offer.findById(reqDoc.offerObjectId).lean();
  if (!offer) {
    throw new AppError('Associated offer not found', 404);
  }
  if (offer.privacy?.visibility === 'private') {
    throw new AppError('Candidate set this offer to private', 403);
  }

  const hiddenByPolicy = new Set(offer.privacy?.hiddenFields || []);
  const disclosedData = {
    offerId: offer.offerId,
    candidateEmail: reqDoc.candidateEmail,
  };
  const maskedFields = [];

  for (const field of SHAREABLE_OFFER_FIELDS) {
    const isApproved = reqDoc.approvedFields.includes(field);
    const isHidden = hiddenByPolicy.has(field);
    if (isApproved && !isHidden) {
      disclosedData[field] = offer[field];
    } else {
      maskedFields.push(field);
    }
  }

  await appendAuditLog({
    actorId: hrUser._id,
    actorRole: hrUser.role,
    action: 'HR_DATA_ACCESSED',
    entityType: 'Offer',
    entityId: offer.offerId,
    companyId: reqDoc.requesterCompanyId,
    metadata: {
      consentRequestId: reqDoc._id.toString(),
      disclosedFields: Object.keys(disclosedData).filter(
        (k) => k !== 'offerId' && k !== 'candidateEmail'
      ),
    },
  });

  return {
    consent: reqDoc.toJSON(),
    offerData: disclosedData,
    maskedFields,
  };
}

module.exports = {
  SHAREABLE_OFFER_FIELDS,
  updateOfferPrivacy,
  createConsentRequest,
  decideConsentRequest,
  revokeConsentRequest,
  getConsentedOfferDataForHr,
  ...queries,
};
