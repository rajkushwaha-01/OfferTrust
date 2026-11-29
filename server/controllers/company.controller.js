const asyncHandler = require('../utils/asyncHandler');
const companyService = require('../services/company.service');
const { ensureCompanyKeyPair } = require('../services/passport.service');

const registerOrUpdateCompany = asyncHandler(async (req, res) => {
  const company = await companyService.registerOrUpdateCompany(
    req.user,
    req.body,
    req.file
  );
  res.status(200).json({
    success: true,
    message: 'Company details saved and submitted for verification',
    data: { company },
  });
});

const getMyCompany = asyncHandler(async (req, res) => {
  const workspace = await companyService.getMyCompanyWorkspace(req.user);
  res.status(200).json({
    success: true,
    data: workspace,
  });
});

const getPublicKey = asyncHandler(async (req, res) => {
  const { company, publicKey } = await ensureCompanyKeyPair(req.params.companyId);
  res.status(200).json({
    success: true,
    data: {
      companyId: String(company._id),
      companyName: company.name,
      algorithm: 'Ed25519',
      publicKey,
    },
  });
});

const listCompaniesForHr = asyncHandler(async (req, res) => {
  const companies = await companyService.listRegisteredCompaniesForHr(
    req.query.search || ''
  );
  res.status(200).json({
    success: true,
    data: { companies },
  });
});

const listCompaniesAdmin = asyncHandler(async (req, res) => {
  const result = await companyService.listCompaniesForAdmin(
    req.query.status || 'all',
    req.query.search || ''
  );
  res.status(200).json({
    success: true,
    data: result,
  });
});

const reviewCompany = asyncHandler(async (req, res) => {
  const company = await companyService.reviewCompany(
    req.params.companyId,
    req.user,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `Company marked as ${company.verificationStatus}`,
    data: { company },
  });
});

const downloadCompanyDocument = asyncHandler(async (req, res) => {
  const doc = await companyService.getAuthorizedCompanyDocument(
    req.params.companyId,
    req.user
  );
  res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(doc.originalName || 'verification-doc')}"`
  );
  res.sendFile(doc.filePath);
});

const inviteHr = asyncHandler(async (req, res) => {
  const invite = await companyService.inviteHr(req.user, req.body);
  res.status(201).json({
    success: true,
    message: 'HR invitation generated',
    data: { invite },
  });
});

const requestCompanyLink = asyncHandler(async (req, res) => {
  const result = await companyService.requestHrCompanyLink(req.user, req.body);
  res.status(200).json({
    success: true,
    message: 'Affiliation request submitted for Company Admin approval',
    data: result,
  });
});

const redeemInvite = asyncHandler(async (req, res) => {
  const result = await companyService.redeemHrInvite(req.user, req.body);
  res.status(200).json({
    success: true,
    message: 'Invite redeemed and HR account linked',
    data: result,
  });
});

const reviewHrMember = asyncHandler(async (req, res) => {
  const hrUser = await companyService.reviewHrMember(
    req.user,
    req.params.userId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `HR member ${hrUser.hrApprovalStatus}`,
    data: { hrUser },
  });
});

module.exports = {
  registerOrUpdateCompany,
  getMyCompany,
  getPublicKey,
  listCompaniesForHr,
  listCompaniesAdmin,
  reviewCompany,
  downloadCompanyDocument,
  inviteHr,
  requestCompanyLink,
  redeemInvite,
  reviewHrMember,
};
