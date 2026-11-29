const { Appeal } = require('../../models/Appeal');
const { BlacklistEntry } = require('../../models/BlacklistEntry');
const { createNotification } = require('../notification.service');
const { appendAuditLog } = require('../audit.service');
const { generateCode, buildEvidenceMeta } = require('./helpers');
const { revokeBlacklistEntry } = require('./blacklist');
const AppError = require('../../utils/AppError');

/**
 * Submits an appeal against a blacklist entry or flagged identifier.
 *
 * @param {Object} user - Authenticated appellant user.
 * @param {Object} payload - Appeal submission payload.
 * @param {Express.Multer.File} [file] - Optional supporting evidence file.
 * @returns {Promise<Object>} Created appeal JSON.
 */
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

/**
 * Lists appeals submitted by the authenticated user.
 *
 * @param {Object} user - Authenticated user.
 * @returns {Promise<Array<Object>>} User's appeals.
 */
async function listMyAppeals(user) {
  const list = await Appeal.find({ appellantId: user._id }).sort({ createdAt: -1 });
  return list.map((a) => a.toJSON());
}

/**
 * Lists appeals for platform admin review, filtered optionally by status.
 *
 * @param {string} [status='all'] - Status filter.
 * @returns {Promise<Array<Object>>} Populated appeals list.
 */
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

/**
 * Records a platform admin decision on an appeal and revokes any linked active
 * blacklist entry when approved.
 *
 * @param {Object} adminUser - Platform admin user.
 * @param {string} appealId - Appeal ObjectId.
 * @param {{ status: 'approved'|'rejected', decisionReason: string }} input - Decision payload.
 * @returns {Promise<Object>} Updated appeal JSON.
 * @throws {AppError} 404 if not found or 400 if already decided.
 */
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

module.exports = {
  submitAppeal,
  listMyAppeals,
  listAppealsAdmin,
  decideAppeal,
};
