const crypto = require('crypto');
const { Offer } = require('../models/Offer');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { PassportPresentation } = require('../models/PassportPresentation');
const { env } = require('../config/env');
const { generateOfficialOfferPdf } = require('./pdf.service');
const { detectOfferDuplicates } = require('./duplicate.service');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const { buildAndStorePassport } = require('./passport.service');
const { isCandidateOfferOwner, isCompanyOfferStaff } = require('../utils/ownership');
const offerQueries = require('./offer/queries');
const AppError = require('../utils/AppError');

const CANDIDATE_TRANSITIONS = {
  Offered: ['Accepted', 'Declined'],
  Accepted: ['Declined'],
};

const COMPANY_TRANSITIONS = {
  Offered: ['Withdrawn'],
  Accepted: ['Withdrawn', 'Joined'],
};

async function generateUniqueOfferId() {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i += 1) {
    const code = crypto.randomInt(100000, 999999);
    const candidateId = `OT-${year}-${code}`;
    const exists = await Offer.exists({ offerId: candidateId });
    if (!exists) return candidateId;
  }
  return `OT-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function validateAndParseOfferPayload(payload) {
  const ctc = Number(payload.ctc);
  const fixedSalary = Number(payload.fixedSalary);
  const variableSalary = Number(payload.variableSalary);

  if (Math.abs(fixedSalary + variableSalary - ctc) > 0.01) {
    throw new AppError(
      'Compensation validation failed: Fixed Salary + Variable Salary must equal CTC',
      400
    );
  }

  const joiningDate = new Date(payload.joiningDate);
  const expiryDate = new Date(payload.expiryDate);
  if (Number.isNaN(joiningDate.getTime()) || Number.isNaN(expiryDate.getTime())) {
    throw new AppError('Invalid joining or expiry date', 400);
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (expiryDate < startOfToday) {
    throw new AppError('Offer expiry date cannot be in the past', 400);
  }

  return { ctc, fixedSalary, variableSalary, joiningDate, expiryDate };
}

async function recordOfferIssuanceEffects({ offer, company, hrUser, candidateUser, candidateEmail, docMeta, ctc }) {
  await buildAndStorePassport(offer, company);
  await createNotification({
    recipientId: candidateUser ? candidateUser._id : null,
    recipientEmail: candidateEmail,
    type: 'offer_issued',
    title: `New official offer from ${company.name}`,
    message: `You have received an official offer (${offer.offerId}) for ${offer.jobRole} at ${company.name}.`,
    entityType: 'Offer',
    entityId: offer.offerId,
  });
  await appendAuditLog({
    actorId: hrUser._id,
    actorRole: hrUser.role,
    action: 'OFFER_ISSUED',
    entityType: 'Offer',
    entityId: offer.offerId,
    companyId: company._id,
    metadata: {
      companyName: company.name,
      jobRole: offer.jobRole,
      sha256Hash: docMeta.sha256Hash,
    },
  });
  return detectOfferDuplicates({
    excludeOfferId: offer.offerId,
    fileHash: docMeta.sha256Hash,
    claimedOfferId: offer.offerId,
    candidateEmail,
    candidateName: offer.candidateName,
    companyName: company.name,
    jobRole: offer.jobRole,
    ctc,
    viewerUser: hrUser,
  });
}

/**
 * Issues an official QR-enabled PDF offer with SHA-256 digest, Offer Passport,
 * candidate notification, and audit log entry.
 *
 * @param {import('../types/jsdoc').User} hrUser
 * @param {import('../types/jsdoc').Company} company
 * @param {import('../types/jsdoc').IssueOfferInput} payload
 * @returns {Promise<{ offer: import('../types/jsdoc').Offer, duplicateWarnings: Array<import('../types/jsdoc').DuplicateReference> }>}
 */
async function issueOfficialOffer(hrUser, company, payload) {
  const { ctc, fixedSalary, variableSalary, joiningDate, expiryDate } =
    validateAndParseOfferPayload(payload);

  const candidateEmail = payload.candidateEmail.toLowerCase().trim();
  const candidateUser = await User.findOne({
    email: candidateEmail,
    role: 'candidate',
    emailVerified: true,
  });

  const offerId = await generateUniqueOfferId();
  const issueDate = new Date();
  const qrPayloadUrl = `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/verify/${offerId}`;
  const candidateName = payload.candidateName?.trim() || candidateUser?.name || '';

  const docMeta = await generateOfficialOfferPdf({
    offerId,
    companyName: company.name,
    officialDomain: company.officialDomain,
    candidateName,
    candidateEmail,
    jobRole: payload.jobRole.trim(),
    location: payload.location.trim(),
    currency: payload.currency || 'INR',
    ctc,
    fixedSalary,
    variableSalary,
    joiningDate,
    expiryDate,
    issueDate,
    issuerName: hrUser.name,
    issuerEmail: hrUser.email,
    qrPayloadUrl,
  });

  const offer = await Offer.create({
    offerId,
    source: 'issued',
    companyId: company._id,
    companyName: company.name,
    officialDomain: company.officialDomain,
    issuedBy: hrUser._id,
    issuerName: hrUser.name,
    issuerEmail: hrUser.email,
    candidateId: candidateUser ? candidateUser._id : null,
    candidateEmail,
    candidateName,
    jobRole: payload.jobRole.trim(),
    location: payload.location.trim(),
    currency: payload.currency || 'INR',
    ctc,
    fixedSalary,
    variableSalary,
    joiningDate,
    expiryDate,
    issueDate,
    status: 'Offered',
    statusHistory: [
      {
        status: 'Offered',
        changedBy: hrUser._id,
        changedByRole: hrUser.role,
        reason: 'Official offer issued by HR',
        changedAt: issueDate,
      },
    ],
    verificationStatus: 'Verified',
    document: docMeta,
    qrPayloadUrl,
  });

  const duplicateWarnings = await recordOfferIssuanceEffects({
    offer,
    company,
    hrUser,
    candidateUser,
    candidateEmail,
    docMeta,
    ctc,
  });
  return { offer: offer.toJSON(), duplicateWarnings };
}

function validateCompanyTransition(offer, actorUser, prevStatus, nextStatus) {
  if (actorUser.role === 'hr' && actorUser.hrApprovalStatus !== 'approved') {
    throw new AppError('HR approval is required to manage offer statuses', 403);
  }
  if (!isCompanyOfferStaff(offer, actorUser)) {
    throw new AppError('You can only update offers belonging to your company', 403);
  }
  if (offer.source !== 'issued') {
    throw new AppError('Company teams can only manage officially issued offers', 403);
  }
  const allowed = COMPANY_TRANSITIONS[prevStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      `Company teams cannot transition an offer from ${prevStatus} to ${nextStatus}`,
      400
    );
  }
  return prevStatus;
}

function validateStatusTransition(offer, actorUser, nextStatus) {
  const prevStatus = offer.status;
  if (prevStatus === nextStatus) {
    throw new AppError(`Offer is already marked as ${nextStatus}`, 400);
  }

  if (actorUser.role === 'candidate') {
    if (!isCandidateOfferOwner(offer, actorUser)) {
      throw new AppError('You can only update status on your own offers', 403);
    }
    const allowed = CANDIDATE_TRANSITIONS[prevStatus] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Candidates cannot transition an offer from ${prevStatus} to ${nextStatus}`,
        400
      );
    }
    return prevStatus;
  }

  if (actorUser.role === 'hr' || actorUser.role === 'company_admin') {
    return validateCompanyTransition(offer, actorUser, prevStatus, nextStatus);
  }

  throw new AppError('Unauthorized role for offer status update', 403);
}

/**
 * Transitions an offer's status, refreshes any signed Offer Passport,
 * notifies the counterparty, and records an audit log entry.
 *
/**
 * Updates an offer's lifecycle status with role-specific transition validation.
 *
 * @param {string} offerId - Offer ID.
 * @param {import('../types/jsdoc').User} actorUser - Authenticated candidate, HR, or company_admin.
 * @param {{ status: string, reason?: string }} input - Transition payload.
 * @returns {Promise<import('../types/jsdoc').Offer>} Updated Offer JSON.
 */
async function updateOfferStatus(offerId, actorUser, { status, reason = '' }) {
  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer) {
    throw new AppError('Offer not found', 404);
  }

  const prevStatus = validateStatusTransition(offer, actorUser, status);

  offer.status = status;
  offer.statusHistory.push({
    status,
    changedBy: actorUser._id,
    changedByRole: actorUser.role,
    reason: reason.trim(),
    changedAt: new Date(),
  });

  if (offer.source === 'issued' && offer.companyId) {
    const company = await Company.findById(offer.companyId);
    if (!company) {
      throw new AppError('Company signing key is unavailable for passport update', 409);
    }
    await buildAndStorePassport(offer, company);
    await PassportPresentation.updateMany(
      { offerId: offer.offerId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  } else {
    await offer.save();
  }

  if (actorUser.role === 'candidate' && offer.issuedBy) {
    await createNotification({
      recipientId: offer.issuedBy,
      recipientEmail: offer.issuerEmail,
      type: 'status_change',
      title: `Offer ${offer.offerId} marked ${status}`,
      message: `${actorUser.name} (${offer.candidateEmail}) changed offer ${offer.offerId} (${offer.jobRole}) from ${prevStatus} to ${status}.`,
      entityType: 'Offer',
      entityId: offer.offerId,
    });
  } else if (actorUser.role !== 'candidate') {
    await createNotification({
      recipientId: offer.candidateId,
      recipientEmail: offer.candidateEmail,
      type: 'status_change',
      title: `Offer ${offer.offerId} updated to ${status}`,
      message: `${offer.companyName} updated offer ${offer.offerId} (${offer.jobRole}) status from ${prevStatus} to ${status}.`,
      entityType: 'Offer',
      entityId: offer.offerId,
    });
  }

  await appendAuditLog({
    actorId: actorUser._id,
    actorRole: actorUser.role,
    action: 'OFFER_STATUS_UPDATED',
    entityType: 'Offer',
    entityId: offer.offerId,
    companyId: offer.companyId,
    metadata: { fromStatus: prevStatus, toStatus: status, reason: reason.trim() },
  });

  return offer.toJSON();
}

module.exports = {
  issueOfficialOffer,
  updateOfferStatus,
  ...offerQueries,
};
