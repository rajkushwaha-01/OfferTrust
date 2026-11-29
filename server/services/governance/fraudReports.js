const { FraudReport } = require('../../models/FraudReport');
const { createNotification } = require('../notification.service');
const { appendAuditLog } = require('../audit.service');
const { generateCode, buildEvidenceMeta, resolveCompanyFromTarget } = require('./helpers');
const { addBlacklistEntry } = require('./blacklist');
const AppError = require('../../utils/AppError');

const TARGET_TO_BLACKLIST_TYPE = {
  offer: 'offer_id',
  company: 'company',
  domain: 'domain',
  recruiter: 'email',
};

/**
 * Submits a new fraud report with optional uploaded evidence.
 *
 * @param {Object} user - Authenticated reporting user.
 * @param {Object} payload - Fraud report fields.
 * @param {Express.Multer.File} [file] - Optional evidence attachment.
 * @returns {Promise<Object>} Created fraud report JSON.
 */
async function submitFraudReport(user, payload, file) {
  const evidence = await buildEvidenceMeta(file);
  const targetCompanyId = await resolveCompanyFromTarget(
    payload.targetType,
    payload.targetIdentifier
  );

  const report = await FraudReport.create({
    reportCode: generateCode('FR'),
    reporterId: user._id,
    reporterRole: user.role,
    reporterEmail: user.email.toLowerCase(),
    targetType: payload.targetType,
    targetIdentifier: payload.targetIdentifier.trim(),
    targetCompanyId,
    category: payload.category,
    description: payload.description.trim(),
    ...(evidence ? { evidence } : {}),
  });

  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'FRAUD_REPORT_SUBMITTED',
    entityType: 'FraudReport',
    entityId: report.reportCode,
    companyId: targetCompanyId,
    metadata: {
      targetType: report.targetType,
      category: report.category,
    },
  });

  return report.toJSON();
}

/**
 * Lists fraud reports submitted by the authenticated user.
 *
 * @param {Object} user - Authenticated user.
 * @returns {Promise<Array<Object>>} User's submitted fraud reports.
 */
async function listMyFraudReports(user) {
  const list = await FraudReport.find({ reporterId: user._id }).sort({ createdAt: -1 });
  return list.map((r) => r.toJSON());
}

/**
 * Lists all fraud reports for platform admin review, filtered optionally by status.
 *
 * @param {string} [status='all'] - Status filter.
 * @returns {Promise<Array<Object>>} Fraud reports populated with reporter info.
 */
async function listFraudReportsAdmin(status = 'all') {
  const filter = {};
  if (['pending', 'investigating', 'confirmed_fraud', 'dismissed'].includes(status)) {
    filter.status = status;
  }
  const list = await FraudReport.find(filter)
    .populate('reporterId', 'name email role')
    .sort({ createdAt: -1 });
  return list.map((r) => r.toJSON());
}

/**
 * Records a platform admin decision on a fraud report and optionally blacklists the target.
 *
 * @param {Object} adminUser - Platform admin user.
 * @param {string} reportId - FraudReport ObjectId.
 * @param {Object} decision - Decision payload.
 * @returns {Promise<Object>} Updated fraud report JSON.
 * @throws {AppError} 404 if report does not exist.
 */
async function decideFraudReport(
  adminUser,
  reportId,
  { status, decisionReason, blacklistTarget = false }
) {
  const report = await FraudReport.findById(reportId);
  if (!report) {
    throw new AppError('Fraud report not found', 404);
  }

  report.status = status;
  report.decisionReason = decisionReason.trim();
  report.reviewedBy = adminUser._id;
  report.reviewedAt = new Date();

  if (status === 'confirmed_fraud' && blacklistTarget) {
    const bl = await addBlacklistEntry(adminUser, {
      entityType: TARGET_TO_BLACKLIST_TYPE[report.targetType] || 'company',
      entityValue: report.targetIdentifier,
      reason: decisionReason,
      sourceReportId: report._id,
    });
    report.blacklistEntryId = bl._id;
  }

  await report.save();

  await createNotification({
    recipientId: report.reporterId,
    recipientEmail: report.reporterEmail,
    type: 'fraud_decision',
    title: `Fraud report ${report.reportCode}: ${status.replace('_', ' ')}`,
    message: `Decision recorded: ${decisionReason.trim()}`,
    entityType: 'FraudReport',
    entityId: report.reportCode,
  });

  await appendAuditLog({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'FRAUD_REPORT_DECIDED',
    entityType: 'FraudReport',
    entityId: report.reportCode,
    companyId: report.targetCompanyId,
    metadata: {
      status,
      decisionReason: decisionReason.trim(),
      blacklistTarget: Boolean(blacklistTarget && status === 'confirmed_fraud'),
    },
  });

  return report.toJSON();
}

module.exports = {
  submitFraudReport,
  listMyFraudReports,
  listFraudReportsAdmin,
  decideFraudReport,
};
