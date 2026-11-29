const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Offer } = require('../models/Offer');
const { User } = require('../models/User');
const { VerificationReport } = require('../models/VerificationReport');
const { GENERATED_PDFS_DIR, OFFER_DOCS_DIR } = require('../config/upload');
const { env } = require('../config/env');
const { generateOfficialOfferPdf } = require('./pdf.service');
const { detectOfferDuplicates } = require('./duplicate.service');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const AppError = require('../utils/AppError');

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

async function issueOfficialOffer(hrUser, company, payload) {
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

  const candidateEmail = payload.candidateEmail.toLowerCase().trim();
  const candidateUser = await User.findOne({
    email: candidateEmail,
    role: 'candidate',
  });

  const offerId = await generateUniqueOfferId();
  const issueDate = new Date();
  const baseUrl = env.PUBLIC_APP_URL.replace(/\/+$/, '');
  const qrPayloadUrl = `${baseUrl}/verify/${offerId}`;

  const docMeta = await generateOfficialOfferPdf({
    offerId,
    companyName: company.name,
    officialDomain: company.officialDomain,
    candidateName: payload.candidateName?.trim() || candidateUser?.name || '',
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
    candidateName: payload.candidateName?.trim() || candidateUser?.name || '',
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

  const duplicateWarnings = await detectOfferDuplicates({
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

  return { offer: offer.toJSON(), duplicateWarnings };
}

async function listCompanyOffers(user, { status = 'all', search = '' }) {
  if (!user.companyId) {
    return {
      offers: [],
      counts: { all: 0, Offered: 0, Accepted: 0, Declined: 0, Withdrawn: 0, Joined: 0 },
    };
  }

  if (user.role === 'hr' && user.hrApprovalStatus !== 'approved') {
    throw new AppError('Your HR account must be approved to view company offers', 403);
  }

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

  const [offers, statusGroups] = await Promise.all([
    Offer.find(queryFilter).sort({ createdAt: -1 }),
    Offer.aggregate([
      { $match: baseFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = {
    all: 0,
    Offered: 0,
    Accepted: 0,
    Declined: 0,
    Withdrawn: 0,
    Joined: 0,
  };

  for (const row of statusGroups) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
      counts.all += row.count;
    }
  }

  return {
    offers: offers.map((o) => o.toJSON()),
    counts,
  };
}

async function getAuthorizedOfferPdf(offerId, user) {
  const offer = await Offer.findOne({ offerId: offerId.trim() });
  if (!offer || !offer.document?.storedName) {
    throw new AppError('Offer document not found', 404);
  }

  const isPlatformAdmin = user.role === 'platform_admin';
  const isCandidateOwner =
    user.role === 'candidate' &&
    ((offer.candidateId && offer.candidateId.equals(user._id)) ||
      offer.candidateEmail === user.email.toLowerCase());
  const isCompanyAdminOwner =
    user.role === 'company_admin' &&
    offer.companyId &&
    user.companyId &&
    offer.companyId.equals(user.companyId);
  const isApprovedCompanyHr =
    user.role === 'hr' &&
    user.hrApprovalStatus === 'approved' &&
    offer.companyId &&
    user.companyId &&
    offer.companyId.equals(user.companyId);
  const isUploader = await VerificationReport.exists({
    offerId: offer.offerId,
    uploadedBy: user._id,
  });

  if (
    !isPlatformAdmin &&
    !isCandidateOwner &&
    !isCompanyAdminOwner &&
    !isApprovedCompanyHr &&
    !isUploader
  ) {
    throw new AppError('You are not authorized to download this offer document', 403);
  }

  const dir = offer.source === 'issued' ? GENERATED_PDFS_DIR : OFFER_DOCS_DIR;
  const filePath = path.join(dir, offer.document.storedName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Document file missing from storage', 404);
  }

  return {
    filePath,
    originalName: offer.document.originalName || `${offer.offerId}.pdf`,
    mimeType: offer.document.mimeType || 'application/pdf',
  };
}

module.exports = {
  issueOfficialOffer,
  listCompanyOffers,
  getAuthorizedOfferPdf,
};
