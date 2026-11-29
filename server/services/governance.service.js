const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');
const { Appeal } = require('../models/Appeal');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { EVIDENCE_DOCS_DIR } = require('../config/upload');
const { sha256File } = require('./hash.service');
const { createNotification } = require('./notification.service');
const { appendAuditLog } = require('./audit.service');
const AppError = require('../utils/AppError');

function generateCode(prefix) {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${crypto.randomInt(100000, 999999)}`;
}

async function buildEvidenceMeta(file) {
  if (!file) return undefined;
  const sha256Hash = await sha256File(file.path);
  return {
    originalName: file.originalname,
    storedName: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    sha256Hash,
  };
}

async function resolveCompanyFromTarget(targetType, targetIdentifier) {
  const clean = String(targetIdentifier || '').trim();
  if (!clean) return null;

  if (targetType === 'offer') {
    const offer = await Offer.findOne({ offerId: clean }).select('companyId').lean();
    if (offer?.companyId) return offer.companyId;
  }
  if (targetType === 'domain') {
    const comp = await Company.findOne({ officialDomain: clean.toLowerCase() })
      .select('_id')
      .lean();
    if (comp) return comp._id;
  }
  if (targetType === 'company') {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const comp = await Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') })
      .select('_id')
      .lean();
    if (comp) return comp._id;
  }
  return null;
}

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

async function listMyFraudReports(user) {
  const list = await FraudReport.find({ reporterId: user._id }).sort({
    createdAt: -1,
  });
  return list.map((r) => r.toJSON());
}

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

async function addBlacklistEntry(
  adminUser,
  { entityType, entityValue, reason, sourceReportId = null }
) {
  const cleanVal = entityValue.toLowerCase().trim();
  const existingActive = await BlacklistEntry.findOne({
    entityType,
    entityValue: cleanVal,
    status: 'active',
  });
  if (existingActive) {
    return existingActive.toJSON();
  }

  let company = null;
  if (entityType === 'domain') {
    company = await Company.findOne({ officialDomain: cleanVal });
  } else if (entityType === 'company') {
    const escaped = cleanVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    company = await Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') });
  }

  const entry = await BlacklistEntry.create({
    entryCode: `BL-${crypto.randomInt(100000, 999999)}`,
    entityType,
    entityValue: cleanVal,
    companyId: company?._id || null,
    reason: reason.trim(),
    status: 'active',
    createdBy: adminUser._id,
    sourceReportId,
  });

  if (company) {
    company.isBlacklisted = true;
    company.blacklistReason = reason.trim();
    await company.save();

    await createNotification({
      recipientId: company.adminId,
      type: 'fraud_decision',
      title: `Company blacklisted: ${company.name}`,
      message: `${company.name} was added to the OfferTrust blacklist (${entry.entryCode}). Reason: ${reason.trim()}`,
      entityType: 'BlacklistEntry',
      entityId: entry.entryCode,
    });
  }

  await appendAuditLog({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'BLACKLIST_UPDATED',
    entityType: 'BlacklistEntry',
    entityId: entry.entryCode,
    companyId: company?._id || null,
    metadata: {
      operation: 'added',
      entityType,
      entityValue: cleanVal,
      reason: reason.trim(),
    },
  });

  return entry.toJSON();
}

async function revokeBlacklistEntry(adminUser, entryId, { revokedReason }) {
  const entry = await BlacklistEntry.findById(entryId);
  if (!entry) {
    throw new AppError('Blacklist entry not found', 404);
  }
  if (entry.status === 'revoked') {
    throw new AppError('Blacklist entry is already revoked', 400);
  }

  entry.status = 'revoked';
  entry.revokedBy = adminUser._id;
  entry.revokedReason = revokedReason.trim();
  entry.revokedAt = new Date();
  await entry.save();

  if (entry.companyId) {
    const otherActive = await BlacklistEntry.exists({
      companyId: entry.companyId,
      status: 'active',
    });
    if (!otherActive) {
      const company = await Company.findByIdAndUpdate(
        entry.companyId,
        { isBlacklisted: false, blacklistReason: '' },
        { new: true }
      );
      if (company) {
        await createNotification({
          recipientId: company.adminId,
          type: 'fraud_decision',
          title: `Blacklist revoked: ${company.name}`,
          message: `Blacklist entry ${entry.entryCode} was revoked. Reason: ${revokedReason.trim()}`,
          entityType: 'BlacklistEntry',
          entityId: entry.entryCode,
        });
      }
    }
  }

  await appendAuditLog({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'BLACKLIST_UPDATED',
    entityType: 'BlacklistEntry',
    entityId: entry.entryCode,
    companyId: entry.companyId || null,
    metadata: {
      operation: 'revoked',
      revokedReason: revokedReason.trim(),
    },
  });

  return entry.toJSON();
}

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
    const mapType = {
      offer: 'offer_id',
      company: 'company',
      domain: 'domain',
      recruiter: 'email',
    };
    const bl = await addBlacklistEntry(adminUser, {
      entityType: mapType[report.targetType] || 'company',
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

async function listBlacklistEntries(status = 'all') {
  const filter = {};
  if (['active', 'revoked'].includes(status)) {
    filter.status = status;
  }
  const list = await BlacklistEntry.find(filter)
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 });
  return list.map((b) => b.toJSON());
}

async function submitAppeal(user, payload, file) {
  const evidence = await buildEvidenceMeta(file);
  const cleanTarget = payload.targetIdentifier.trim();

  let blacklistEntry = null;
  if (payload.blacklistEntryId) {
    blacklistEntry = await BlacklistEntry.findById(payload.blacklistEntryId);
  }
  if (!blacklistEntry && cleanTarget) {
    blacklistEntry = await BlacklistEntry.findOne({
      $or: [
        { entryCode: cleanTarget.toUpperCase() },
        { entityValue: cleanTarget.toLowerCase(), status: 'active' },
      ],
    });
  }

  const appeal = await Appeal.create({
    appealCode: generateCode('AP'),
    appellantId: user._id,
    appellantRole: user.role,
    appellantEmail: user.email.toLowerCase(),
    blacklistEntryId: blacklistEntry?._id || null,
    targetIdentifier: cleanTarget,
    reason: payload.reason.trim(),
    ...(evidence ? { evidence } : {}),
  });

  await appendAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'APPEAL_SUBMITTED',
    entityType: 'Appeal',
    entityId: appeal.appealCode,
    metadata: { targetIdentifier: cleanTarget },
  });

  return appeal.toJSON();
}

async function listMyAppeals(user) {
  const list = await Appeal.find({ appellantId: user._id }).sort({
    createdAt: -1,
  });
  return list.map((a) => a.toJSON());
}

async function listAppealsAdmin(status = 'all') {
  const filter = {};
  if (['pending', 'approved', 'rejected'].includes(status)) {
    filter.status = status;
  }
  const list = await Appeal.find(filter)
    .populate('appellantId', 'name email role')
    .populate('blacklistEntryId', 'entryCode entityType entityValue status')
    .sort({ createdAt: -1 });
  return list.map((a) => a.toJSON());
}

async function decideAppeal(adminUser, appealId, { status, decisionReason }) {
  const appeal = await Appeal.findById(appealId);
  if (!appeal) {
    throw new AppError('Appeal not found', 404);
  }
  if (appeal.status !== 'pending') {
    throw new AppError(`Appeal has already been ${appeal.status}`, 400);
  }

  appeal.status = status;
  appeal.decisionReason = decisionReason.trim();
  appeal.reviewedBy = adminUser._id;
  appeal.reviewedAt = new Date();
  await appeal.save();

  if (status === 'approved' && appeal.blacklistEntryId) {
    const entry = await BlacklistEntry.findById(appeal.blacklistEntryId);
    if (entry && entry.status === 'active') {
      await revokeBlacklistEntry(adminUser, entry._id, {
        revokedReason: `Appeal ${appeal.appealCode} approved: ${decisionReason.trim()}`,
      });
    }
  }

  await createNotification({
    recipientId: appeal.appellantId,
    recipientEmail: appeal.appellantEmail,
    type: 'fraud_decision',
    title: `Appeal ${appeal.appealCode}: ${status}`,
    message: `Your appeal for ${appeal.targetIdentifier} was ${status}. Reason: ${decisionReason.trim()}`,
    entityType: 'Appeal',
    entityId: appeal.appealCode,
  });

  await appendAuditLog({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'APPEAL_DECIDED',
    entityType: 'Appeal',
    entityId: appeal.appealCode,
    metadata: { status, decisionReason: decisionReason.trim() },
  });

  return appeal.toJSON();
}

async function getAuthorizedEvidenceFile(kind, id, user) {
  const Model = kind === 'appeal' ? Appeal : FraudReport;
  const doc = await Model.findById(id);
  if (!doc || !doc.evidence?.storedName) {
    throw new AppError('Evidence file not found', 404);
  }

  const ownerField = kind === 'appeal' ? doc.appellantId : doc.reporterId;
  const isOwner = ownerField && ownerField.equals(user._id);
  const isAdmin = user.role === 'platform_admin';

  if (!isOwner && !isAdmin) {
    throw new AppError('Not authorized to access this evidence file', 403);
  }

  const filePath = path.join(EVIDENCE_DOCS_DIR, doc.evidence.storedName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Evidence file missing from storage', 404);
  }

  return {
    filePath,
    originalName: doc.evidence.originalName,
    mimeType: doc.evidence.mimeType,
  };
}

module.exports = {
  submitFraudReport,
  listMyFraudReports,
  listFraudReportsAdmin,
  decideFraudReport,
  addBlacklistEntry,
  revokeBlacklistEntry,
  listBlacklistEntries,
  submitAppeal,
  listMyAppeals,
  listAppealsAdmin,
  decideAppeal,
  getAuthorizedEvidenceFile,
};
