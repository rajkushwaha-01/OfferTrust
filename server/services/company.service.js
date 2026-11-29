const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Company } = require('../models/Company');
const { HrInvite } = require('../models/HrInvite');
const { User } = require('../models/User');
const { COMPANY_DOCS_DIR } = require('../config/upload');
const { sha256File } = require('./hash.service');
const { ensureCompanyKeyPair } = require('./passport.service');
const hrOnboarding = require('./company/hrOnboarding');
const AppError = require('../utils/AppError');
const {
  normalizeDomain,
  isOfficialCorporateDomain,
  isEmailMatchingDomain,
} = require('../utils/domainValidator');

function generateEntityCode() {
  return `ENT-${crypto.randomInt(100000, 999999)}`;
}

async function buildDocMeta(file) {
  if (!file) return null;
  const sha256Hash = await sha256File(file.path);
  return {
    originalName: file.originalname,
    storedName: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    sha256Hash,
    uploadedAt: new Date(),
  };
}

function applyCompanyFields(company, payload, officialDomain, adminDomainAligned) {
  company.name = payload.name.trim();
  company.officialDomain = officialDomain;
  company.website = (payload.website || '').trim();
  company.industry = (payload.industry || '').trim();
  company.headquarters = (payload.headquarters || '').trim();
  company.registrationNumber = (payload.registrationNumber || '').trim();
  company.adminDomainAligned = adminDomainAligned;
}

async function updateExistingCompany(company, adminUser, payload, officialDomain, adminDomainAligned, docMeta) {
  if (!company.adminId.equals(adminUser._id)) {
    throw new AppError('You do not own this company record', 403);
  }

  const domainConflict = await Company.findOne({ officialDomain, _id: { $ne: company._id } });
  if (domainConflict) {
    throw new AppError('Another company is already registered with this official domain', 409);
  }

  const domainChanged = company.officialDomain !== officialDomain;
  applyCompanyFields(company, payload, officialDomain, adminDomainAligned);

  if (docMeta) {
    const oldName = company.verificationDocument?.storedName;
    if (oldName) {
      const oldPath = path.join(COMPANY_DOCS_DIR, oldName);
      if (fs.existsSync(oldPath)) fs.unlink(oldPath, () => {});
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
  return company;
}

/**
 * Registers a new company or updates an existing company owned by a company admin.
 *
 * @param {import('../types/jsdoc').User} adminUser - Authenticated `company_admin` user.
 * @param {Object} payload - Company registration fields.
 * @param {Express.Multer.File} [file] - Verification document upload.
 * @returns {Promise<import('../types/jsdoc').Company>} Registered/updated Company JSON.
 * @throws {AppError} 400/403/404/409 on validation, authorization, or domain conflicts.
 */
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
  const docMeta = await buildDocMeta(file);

  let company = null;
  if (adminUser.companyId) {
    const existing = await Company.findById(adminUser.companyId);
    if (!existing) throw new AppError('Linked company not found', 404);
    company = await updateExistingCompany(
      existing,
      adminUser,
      payload,
      officialDomain,
      adminDomainAligned,
      docMeta
    );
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

/**
 * Retrieves the company workspace, HR members, and recent invites for the user.
 *
 * @param {Object} user - Authenticated `company_admin` or `hr` user.
 * @returns {Promise<{ company: Object|null, hrMembers: Array, invites: Array }>}
 */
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
    [hrMembers, invites] = await Promise.all([
      User.find({ companyId: company._id, role: 'hr' })
        .select('name email hrApprovalStatus profile createdAt lastLoginAt')
        .sort({ createdAt: -1 }),
      HrInvite.find({ companyId: company._id }).sort({ createdAt: -1 }).limit(30),
    ]);
  }

  return { company: company.toJSON(), hrMembers, invites };
}

/**
 * Lists non-blacklisted registered companies searchable by HR users.
 *
 * @param {string} [search=''] - Optional search query.
 * @returns {Promise<Array<Object>>} Matching company summaries.
 */
async function listRegisteredCompaniesForHr(search = '') {
  const filter = { isBlacklisted: false };
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { officialDomain: regex }, { entityCode: regex }];
  }
  return Company.find(filter)
    .select('entityCode name officialDomain industry headquarters verificationStatus')
    .sort({ verificationStatus: -1, name: 1 })
    .limit(50);
}

/**
 * Lists all companies with status counts for platform admin review.
 *
 * @param {string} [status='all'] - Verification status filter.
 * @param {string} [search=''] - Optional search string.
 * @returns {Promise<{ companies: Array<Object>, counts: Object }>}
 */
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

/**
 * Reviews a company registration (verified/rejected) as platform admin.
 *
 * @param {string} companyId - Target Company ObjectId.
 * @param {Object} adminUser - Authenticated `platform_admin` user.
 * @param {{ status: 'verified'|'rejected', decisionReason: string }} input - Review decision.
 * @returns {Promise<Object>} Updated Company JSON.
 * @throws {AppError} 404 when company does not exist.
 */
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

function canViewCompanyDocument(user, companyId) {
  if (user.role === 'platform_admin') return true;
  if (!user.companyId || !user.companyId.equals(companyId)) return false;
  if (user.role === 'company_admin') return true;
  return user.role === 'hr' && user.hrApprovalStatus === 'approved';
}

/**
 * Authorizes and resolves the verification document file for a company.
 *
 * @param {string} companyId - Target Company ObjectId.
 * @param {Object} user - Authenticated user.
 * @returns {Promise<{ filePath: string, originalName: string, mimeType: string }>}
 * @throws {AppError} 403 if unauthorized or 404 if document missing.
 */
async function getAuthorizedCompanyDocument(companyId, user) {
  const company = await Company.findById(companyId);
  if (!company || !company.verificationDocument?.storedName) {
    throw new AppError('Verification document not found', 404);
  }

  if (!canViewCompanyDocument(user, company._id)) {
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

module.exports = {
  registerOrUpdateCompany,
  getMyCompanyWorkspace,
  listRegisteredCompaniesForHr,
  listCompaniesForAdmin,
  reviewCompany,
  getAuthorizedCompanyDocument,
  ...hrOnboarding,
};
