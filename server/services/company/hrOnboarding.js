const crypto = require('crypto');
const { Company } = require('../../models/Company');
const { HrInvite } = require('../../models/HrInvite');
const { User } = require('../../models/User');
const { MS_PER_DAY } = require('../../constants');
const {
  isEmailMatchingDomain,
  isFreeEmailDomain,
  extractDomainFromEmail,
} = require('../../utils/domainValidator');
const AppError = require('../../utils/AppError');

function generateInviteCode() {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `OT-INV-${part1}-${part2}`;
}

/**
 * Creates a domain-matched HR invitation code for a verified company admin.
 *
 * @param {Object} companyAdminUser - Authenticated company_admin user.
 * @param {{ email: string, designation?: string }} payload - Invite parameters.
 * @returns {Promise<Object>} Created or existing pending HrInvite document.
 * @throws {AppError} 400/403 on missing company, ownership mismatch, or domain mismatch.
 */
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

  return HrInvite.create({
    companyId: company._id,
    email: normalizedEmail,
    designation: (designation || 'HR Recruiter').trim(),
    inviteCode: generateInviteCode(),
    invitedBy: companyAdminUser._id,
    status: 'pending',
    expiresAt: new Date(Date.now() + 7 * MS_PER_DAY),
  });
}

/**
 * Requests HR affiliation with a registered company after verifying corporate email domain match.
 *
 * @param {Object} hrUser - Authenticated HR user.
 * @param {{ companyId: string, designation?: string }} payload - Link request payload.
 * @returns {Promise<{ user: Object, company: Object }>} Updated HR user and target company.
 * @throws {AppError} 400/403/404/409 on domain, role, blacklist, or existing affiliation conflicts.
 */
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
  if (
    hrUser.companyId &&
    !hrUser.companyId.equals(company._id) &&
    hrUser.hrApprovalStatus === 'approved'
  ) {
    throw new AppError('You are already approved under another company', 409);
  }

  hrUser.companyId = company._id;
  hrUser.hrApprovalStatus = 'pending';
  if (designation) {
    hrUser.profile.designation = designation.trim();
  }
  await hrUser.save();

  return { user: hrUser.toJSON(), company: company.toJSON() };
}

/**
 * Redeems an HR invite code (`OT-INV-...`) and approves the HR user under that company.
 *
 * @param {Object} hrUser - Authenticated HR user.
 * @param {{ inviteCode: string }} payload - Invite code payload.
 * @returns {Promise<{ user: Object, company: Object }>} Approved HR user and company.
 * @throws {AppError} 400/403/404 when invite is invalid, expired, or email-mismatched.
 */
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

  return { user: hrUser.toJSON(), company: company.toJSON() };
}

/**
 * Approves or rejects an HR user belonging to the company admin's company.
 *
 * @param {Object} companyAdminUser - Authenticated company_admin user.
 * @param {string} targetUserId - HR user ObjectId.
 * @param {{ status: 'approved'|'rejected' }} input - Approval decision.
 * @returns {Promise<Object>} Updated HR user JSON.
 * @throws {AppError} 400/403/404 on missing company, missing HR, or cross-company attempt.
 */
async function reviewHrMember(companyAdminUser, targetUserId, { status }) {
  if (!companyAdminUser.companyId) {
    throw new AppError('Company profile is not configured', 400);
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser || targetUser.role !== 'hr') {
    throw new AppError('HR user not found', 404);
  }
  if (!targetUser.companyId || !targetUser.companyId.equals(companyAdminUser.companyId)) {
    throw new AppError('You can only manage HR users belonging to your own company', 403);
  }

  targetUser.hrApprovalStatus = status;
  await targetUser.save();

  return targetUser.toJSON();
}

module.exports = {
  inviteHr,
  requestHrCompanyLink,
  redeemHrInvite,
  reviewHrMember,
};
