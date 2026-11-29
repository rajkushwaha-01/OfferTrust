const { Offer } = require('../models/Offer');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { ConsentRequest } = require('../models/ConsentRequest');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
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

function isCandidateOwnerOfOffer(offer, user) {
  return (
    offer.candidateId &&
    offer.candidateId.equals(user._id) &&
    (offer.source !== 'issued' || user.emailVerified)
  );
}

function isCandidateOwnerOfConsent(consent, user) {
  return (
    user.emailVerified &&
    consent.candidateId &&
    consent.candidateId.equals(user._id)
  );
}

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
    await ConsentRequest.updateMany(
      { _id: { $in: expiredIds } },
      { status: 'expired' }
    );
  }
  return requests;
}

async function updateOfferPrivacy(candidateUser, offerId, { visibility, hiddenFields }) {
  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer) {
    throw new AppError('Offer not found', 404);
  }
  if (!isCandidateOwnerOfOffer(offer, candidateUser)) {
    throw new AppError('You can only update privacy settings on your own offers', 403);
  }

  const sanitizedHidden = (hiddenFields || []).filter((f) =>
    SHAREABLE_OFFER_FIELDS.includes(f)
  );

  offer.privacy = {
    visibility,
    hiddenFields: sanitizedHidden,
  };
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
    return {
      found: false,
      candidate: null,
      offers: [],
    };
  }

  // Only expose Offer ID and verification status — never company, role, or salary
  return {
    found: true,
    candidate: candidate
      ? { name: candidate.name, email: candidate.email }
      : { name: '', email },
    offers: offers.map((o) => ({
      offerId: o.offerId,
      verificationStatus: o.verificationStatus,
      source: o.source,
      visibility: o.privacy?.visibility || 'restricted',
    })),
  };
}

async function createConsentRequest(
  hrUser,
  { candidateEmail, offerId, purpose, requestedFields, expiresInDays = 14 }
) {
  if (hrUser.role !== 'hr' || hrUser.hrApprovalStatus !== 'approved' || !hrUser.companyId) {
    throw new AppError('Approved HR membership is required to request consent', 403);
  }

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
  const expiresAt = new Date(Date.now() + days * 86400000);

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

async function listCandidateConsentRequests(candidateUser) {
  if (!candidateUser.emailVerified) return [];
  const list = await ConsentRequest.find({ candidateId: candidateUser._id }).sort({
    createdAt: -1,
  });

  await syncExpiredGrants(list);
  return list.map((r) => r.toJSON());
}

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
      reqDoc.expiresAt = new Date(Date.now() + days * 86400000);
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
    metadata: {
      offerId: reqDoc.offerId,
      approvedFields: reqDoc.approvedFields,
    },
  });

  return reqDoc.toJSON();
}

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

async function listHrConsentRequests(hrUser) {
  const list = await ConsentRequest.find({ requesterHrId: hrUser._id }).sort({
    createdAt: -1,
  });
  await syncExpiredGrants(list);
  return list.map((r) => r.toJSON());
}

async function getConsentedOfferDataForHr(hrUser, requestId) {
  const reqDoc = await ConsentRequest.findById(requestId);
  if (!reqDoc) {
    throw new AppError('Consent request not found', 404);
  }
  if (!reqDoc.requesterHrId.equals(hrUser._id)) {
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
  searchCandidateForHr,
  createConsentRequest,
  listCandidateConsentRequests,
  decideConsentRequest,
  revokeConsentRequest,
  listHrConsentRequests,
  getConsentedOfferDataForHr,
};
