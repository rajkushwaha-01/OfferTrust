const asyncHandler = require('../utils/asyncHandler');
const governanceService = require('../services/governance.service');

const submitFraudReport = asyncHandler(async (req, res) => {
  const report = await governanceService.submitFraudReport(
    req.user,
    req.body,
    req.file
  );
  res.status(201).json({
    success: true,
    message: `Fraud report ${report.reportCode} submitted`,
    data: { report },
  });
});

const getMyFraudReports = asyncHandler(async (req, res) => {
  const reports = await governanceService.listMyFraudReports(req.user);
  res.status(200).json({ success: true, data: { reports } });
});

const getAdminFraudReports = asyncHandler(async (req, res) => {
  const reports = await governanceService.listFraudReportsAdmin(
    req.query.status || 'all'
  );
  res.status(200).json({ success: true, data: { reports } });
});

const decideFraudReport = asyncHandler(async (req, res) => {
  const report = await governanceService.decideFraudReport(
    req.user,
    req.params.reportId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `Fraud report marked ${report.status}`,
    data: { report },
  });
});

const downloadReportEvidence = asyncHandler(async (req, res) => {
  const file = await governanceService.getAuthorizedEvidenceFile(
    'report',
    req.params.reportId,
    req.user
  );
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(file.originalName || 'evidence')}"`
  );
  res.sendFile(file.filePath);
});

const getBlacklist = asyncHandler(async (req, res) => {
  const entries = await governanceService.listBlacklistEntries(
    req.query.status || 'all'
  );
  res.status(200).json({ success: true, data: { entries } });
});

const addBlacklist = asyncHandler(async (req, res) => {
  const entry = await governanceService.addBlacklistEntry(req.user, req.body);
  res.status(201).json({
    success: true,
    message: `Entity blacklisted (${entry.entryCode})`,
    data: { entry },
  });
});

const revokeBlacklist = asyncHandler(async (req, res) => {
  const entry = await governanceService.revokeBlacklistEntry(
    req.user,
    req.params.entryId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: 'Blacklist entry revoked',
    data: { entry },
  });
});

const submitAppeal = asyncHandler(async (req, res) => {
  const appeal = await governanceService.submitAppeal(
    req.user,
    req.body,
    req.file
  );
  res.status(201).json({
    success: true,
    message: `Appeal ${appeal.appealCode} submitted`,
    data: { appeal },
  });
});

const getMyAppeals = asyncHandler(async (req, res) => {
  const appeals = await governanceService.listMyAppeals(req.user);
  res.status(200).json({ success: true, data: { appeals } });
});

const getAdminAppeals = asyncHandler(async (req, res) => {
  const appeals = await governanceService.listAppealsAdmin(
    req.query.status || 'all'
  );
  res.status(200).json({ success: true, data: { appeals } });
});

const decideAppeal = asyncHandler(async (req, res) => {
  const appeal = await governanceService.decideAppeal(
    req.user,
    req.params.appealId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `Appeal ${appeal.status}`,
    data: { appeal },
  });
});

const downloadAppealEvidence = asyncHandler(async (req, res) => {
  const file = await governanceService.getAuthorizedEvidenceFile(
    'appeal',
    req.params.appealId,
    req.user
  );
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(file.originalName || 'evidence')}"`
  );
  res.sendFile(file.filePath);
});

module.exports = {
  submitFraudReport,
  getMyFraudReports,
  getAdminFraudReports,
  decideFraudReport,
  downloadReportEvidence,
  getBlacklist,
  addBlacklist,
  revokeBlacklist,
  submitAppeal,
  getMyAppeals,
  getAdminAppeals,
  decideAppeal,
  downloadAppealEvidence,
};
