const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Company } = require('../models/Company');
const { HrInvite } = require('../models/HrInvite');
const { User } = require('../models/User');
const { COMPANY_DOCS_DIR } = require('../config/upload');
const { sha256File } = require('./hash.service');
const { ensureCompanyKeyPair } = require('./passport.service');
const AppError = require('../utils/AppError');
const {
  normalizeDomain,
  isOfficialCorporateDomain,
  isEmailMatchingDomain,
  isFreeEmailDomain,
  extractDomainFromEmail,
} = require('../utils/domainValidator');

function generateEntityCode() {
  return `ENT-${crypto.randomInt(100000, 999999)}`;
}

function generateInviteCode() {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `OT-INV-${part1}-${part2}`;
}

async function registerOrUpdateCompany(adminUser, payload, file) {
  if (adminUser.role !== 'company_admin') {
    throw new AppError('Only Company Admins can register or manage a company', 403);
  }

  const officialDomain = normalizeDomain(payload.officialDomain);
  if (!isOfficialCorporateDomain(officialDomain)) {
    throw new AppError(
      'Please enter a valid official corporate domain (free email domains like gmail.com or outlook.com are not permitted)',
      400
    );
  }

  const adminDomainAligned = isEmailMatchingDomain(adminUser.email, officialDomain);

  let docMeta = null;
  if (file) {
    const fileHash = await sha256File(file.path);
    docMeta = {
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      sha256Hash: fileHash,
      uploadedAt: new Date(),
    };
  }

  let company = null;
  if (adminUser.companyId) {
    company = await Company.findById(adminUser.companyId);
    if (!company) {
      throw new AppError('Linked company not found', 404);
    }
    if (!company.adminId.equals(adminUser._id)) {
      throw new AppError('You do not own this company record', 403);
    }

    const domainConflict = await Company.findOne({
      officialDomain,
      _id: { $ne: company._id },
    });
    if (domainConflict) {
      throw new AppError('Another company is already registered with this official domain', 409);
    }

    const domainChanged = company.officialDomain !== officialDomain;

    company.name = payload.name.trim();
    company.officialDomain = officialDomain;
    company.website = (payload.website || '').trim();
    company.industry = (payload.industry || '').trim();
    company.headquarters = (payload.headquarters || '').trim();
    company.registrationNumber = (payload.registrationNumber || '').trim();
    company.adminDomainAligned = adminDomainAligned;

    if (docMeta) {
      if (company.verificationDocument?.storedName) {
        const oldPath = path.join(COMPANY_DOCS_DIR, company.verificationDocument.storedName);
        if (fs.existsSync(oldPath)) {
          fs.unlink(oldPath, () => {});
        }
      }
      company.verificationDocument = docMeta;
    }

    if (domainChanged || docMeta || company.verificationStatus === 'rejected') {
      company.verificationStatus = 'pending';
      company.decisionReason = '';
      company.reviewedBy = null;
      company.reviewedAt = null;
    }

    await company.save();
  } else {
    if (!docMeta) {
      throw new AppError('Company verification document (PDF or image) is required', 400);
    }

    const existingDomain = await Company.findOne({ officialDomain });
    if (existingDomain) {
      throw new AppError('A company with this official domain is already registered', 409);
    }

    company = await Company.create({
      entityCode: generateEntityCode(),
      name: payload.name.trim(),
      officialDomain,
      website: (payload.website || '').trim(),
      industry: (payload.industry || '').trim(),
      headquarters: (payload.headquarters || '').trim(),
      registrationNumber: (payload.registrationNumber || '').trim(),
      adminId: adminUser._id,
      adminDomainAligned,
      verificationDocument: docMeta,
      verificationStatus: 'pending',
    });

    adminUser.companyId = company._id;
    await adminUser.save();
  }

  const { company: keyedCompany } = await ensureCompanyKeyPair(company._id);
  return keyedCompany.toJSON();
}

async function getMyCompanyWorkspace(user) {
  if (!user.companyId) {
    return { company: null, hrMembers: [], invites: [] };
  }

  const company = await Company.findById(user.companyId).populate('adminId', 'name email');
  if (!company) {
    return { company: null, hrMembers: [], invites: [] };
  }

  let hrMembers = [];
  let invites = [];

  if (user.role === 'company_admin') {
    hrMembers = await User.find({
      companyId: company._id,
      role: 'hr',
    })
      .select('name email hrApprovalStatus profile createdAt lastLoginAt')
      .sort({ createdAt: -1 });

    invites = await HrInvite.find({ companyId: company._id })
      .sort({ createdAt: -1 })
      .limit(30);
  }

  return {
    company: company.toJSON(),
    hrMembers,
    invites,
  };
}

async function listRegisteredCompaniesForHr(search = '') {
  const filter = { isBlacklisted: false };
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { officialDomain: regex }, { entityCode: regex }];
  }
  const companies = await Company.find(filter)
    .select('entityCode name officialDomain industry headquarters verificationStatus')
    .sort({ verificationStatus: -1, name: 1 })
    .limit(50);

  return companies;
}

async function listCompaniesForAdmin(status = 'all', search = '') {
  const filter = {};
  if (['pending', 'verified', 'rejected'].includes(status)) {
    filter.verificationStatus = status;
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { name: regex },
      { officialDomain: regex },
      { entityCode: regex },
      { registrationNumber: regex },
    ];
  }

  const [companies, pendingCount, verifiedCount, rejectedCount] = await Promise.all([
    Company.find(filter)
      .populate('adminId', 'name email')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 }),
    Company.countDocuments({ verificationStatus: 'pending' }),
    Company.countDocuments({ verificationStatus: 'verified' }),
    Company.countDocuments({ verificationStatus: 'rejected' }),
  ]);

  return {
    companies: companies.map((c) => c.toJSON()),
    counts: {
      pending: pendingCount,
      verified: verifiedCount,
      rejected: rejectedCount,
      all: pendingCount + verifiedCount + rejectedCount,
    },
  };
}

async function reviewCompany(companyId, adminUser, { status, decisionReason }) {
  const company = await Company.findById(companyId);
  if (!company) {
    throw new AppError('Company not found', 404);
  }

  company.verificationStatus = status;
  company.decisionReason = decisionReason.trim();
  company.reviewedBy = adminUser._id;
  company.reviewedAt = new Date();
  await company.save();

  return company.toJSON();
}

async function getAuthorizedCompanyDocument(companyId, user) {
  const company = await Company.findById(companyId);
  if (!company || !company.verificationDocument?.storedName) {
    throw new AppError('Verification document not found', 404);
  }

  const isPlatformAdmin = user.role === 'platform_admin';
  const isOwnCompanyAdmin =
    user.role === 'company_admin' &&
    user.companyId &&
    user.companyId.equals(company._id);
  const isApprovedCompanyHr =
    user.role === 'hr' &&
    user.hrApprovalStatus === 'approved' &&
    user.companyId &&
    user.companyId.equals(company._id);

  if (!isPlatformAdmin && !isOwnCompanyAdmin && !isApprovedCompanyHr) {
    throw new AppError('You are not authorized to access this company document', 403);
  }

  const filePath = path.join(COMPANY_DOCS_DIR, company.verificationDocument.storedName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Document file is missing from storage', 404);
  }

  return {
    filePath,
    originalName: company.verificationDocument.originalName,
    mimeType: company.verificationDocument.mimeType,
  };
}

async function inviteHr(companyAdminUser, { email, designation }) {
  if (!companyAdminUser.companyId) {
    throw new AppError('Register your company before inviting HR recruiters', 400);
  }

  const company = await Company.findById(companyAdminUser.companyId);
  if (!company || !company.adminId.equals(companyAdminUser._id)) {
    throw new AppError('Company ownership could not be verified', 403);
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (!isEmailMatchingDomain(normalizedEmail, company.officialDomain)) {
    throw new AppError(
      `HR email must belong to your official domain (${company.officialDomain})`,
      400
    );
  }

  const existingPending = await HrInvite.findOne({
    companyId: company._id,
    email: normalizedEmail,
    status: 'pending',
  });
  if (existingPending) {
    return existingPending;
  }

  const invite = await HrInvite.create({
    companyId: company._id,
    email: normalizedEmail,
    designation: (designation || 'HR Recruiter').trim(),
    inviteCode: generateInviteCode(),
    invitedBy: companyAdminUser._id,
    status: 'pending',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return invite;
}

async function requestHrCompanyLink(hrUser, { companyId, designation }) {
  if (hrUser.role !== 'hr') {
    throw new AppError('Only HR accounts can request company affiliation', 403);
  }

  const hrEmailDomain = extractDomainFromEmail(hrUser.email);
  if (isFreeEmailDomain(hrEmailDomain)) {
    throw new AppError(
      'HR accounts using free personal email providers cannot link to corporate entities. Please register with an official company email.',
      400
    );
  }

  const company = await Company.findById(companyId);
  if (!company) {
    throw new AppError('Target company not found', 404);
  }

  if (company.isBlacklisted) {
    throw new AppError('Cannot link to a blacklisted company', 403);
  }

  if (!isEmailMatchingDomain(hrUser.email, company.officialDomain)) {
    throw new AppError(
      `Your email domain (@${hrEmailDomain}) does not match ${company.name}'s official domain (${company.officialDomain}). Use an invite code or official email.`,
      400
    );
  }

  if (hrUser.companyId && !hrUser.companyId.equals(company._id) && hrUser.hrApprovalStatus === 'approved') {
    throw new AppError('You are already approved under another company', 409);
  }

  hrUser.companyId = company._id;
  hrUser.hrApprovalStatus = 'pending';
  if (designation) {
    hrUser.profile.designation = designation.trim();
  }
  await hrUser.save();

  return {
    user: hrUser.toJSON(),
    company: company.toJSON(),
  };
}

async function redeemHrInvite(hrUser, { inviteCode }) {
  if (hrUser.role !== 'hr') {
    throw new AppError('Only HR accounts can redeem HR invite codes', 403);
  }

  const invite = await HrInvite.findOne({
    inviteCode: inviteCode.trim().toUpperCase(),
  });
  if (!invite) {
    throw new AppError('Invalid HR invite code', 404);
  }

  if (invite.status !== 'pending') {
    throw new AppError(`This invite has already been ${invite.status}`, 400);
  }

  if (invite.expiresAt < new Date()) {
    invite.status = 'expired';
    await invite.save();
    throw new AppError('This invite code has expired', 400);
  }

  if (invite.email !== hrUser.email.toLowerCase()) {
    throw new AppError('This invite was issued for a different email address', 403);
  }

  const company = await Company.findById(invite.companyId);
  if (!company || company.isBlacklisted) {
    throw new AppError('Target company is unavailable', 400);
  }

  hrUser.companyId = company._id;
  hrUser.hrApprovalStatus = 'approved';
  if (invite.designation) {
    hrUser.profile.designation = invite.designation;
  }
  await hrUser.save();

  invite.status = 'accepted';
  await invite.save();

  return {
    user: hrUser.toJSON(),
    company: company.toJSON(),
  };
}

async function reviewHrMember(companyAdminUser, targetUserId, { status }) {
  if (!companyAdminUser.companyId) {
    throw new AppError('Company profile is not configured', 400);
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser || targetUser.role !== 'hr') {
    throw new AppError('HR user not found', 404);
  }

  // Strict company isolation check
  if (!targetUser.companyId || !targetUser.companyId.equals(companyAdminUser.companyId)) {
    throw new AppError('You can only manage HR users belonging to your own company', 403);
  }

  targetUser.hrApprovalStatus = status;
  await targetUser.save();

  return targetUser.toJSON();
}

module.exports = {
  registerOrUpdateCompany,
  getMyCompanyWorkspace,
  listRegisteredCompaniesForHr,
  listCompaniesForAdmin,
  reviewCompany,
  getAuthorizedCompanyDocument,
  inviteHr,
  requestHrCompanyLink,
  redeemHrInvite,
  reviewHrMember,
};
