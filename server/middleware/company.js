const { Company } = require('../models/Company');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Ensures the authenticated HR user belongs to an approved HR seat
 * inside a verified, non-blacklisted company.
 */
const requireVerifiedHrCompany = asyncHandler(async (req, _res, next) => {
  if (!req.user || req.user.role !== 'hr') {
    throw new AppError('HR role is required for this action', 403);
  }

  if (!req.user.companyId) {
    throw new AppError('You must be linked to a company before performing this action', 403);
  }

  if (req.user.hrApprovalStatus !== 'approved') {
    throw new AppError(
      'Your HR account is pending Company Admin approval and cannot perform this action yet',
      403
    );
  }

  const company = await Company.findById(req.user.companyId);
  if (!company) {
    throw new AppError('Associated company record was not found', 404);
  }

  if (company.isBlacklisted) {
    throw new AppError('Your company is currently blacklisted and cannot issue offers', 403);
  }

  if (company.verificationStatus !== 'verified') {
    throw new AppError(
      'Only platform-verified companies can issue official offers',
      403
    );
  }

  req.company = company;
  next();
});

module.exports = { requireVerifiedHrCompany };
