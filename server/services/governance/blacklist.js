const crypto = require('crypto');
const { BlacklistEntry } = require('../../models/BlacklistEntry');
const { Company } = require('../../models/Company');
const { createNotification } = require('../notification.service');
const { appendAuditLog } = require('../audit.service');
const AppError = require('../../utils/AppError');

async function findCompanyForBlacklist(entityType, cleanVal) {
  if (entityType === 'domain') {
    return Company.findOne({ officialDomain: cleanVal });
  }
  if (entityType === 'company') {
    const escaped = cleanVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') });
  }
  return null;
}

/**
 * Adds an entity (domain, company, email, or offer ID) to the active blacklist
 * and syncs any matched Company record.
 *
 * @param {Object} adminUser - Platform admin performing the action.
 * @param {Object} input - Blacklist entry fields.
 * @returns {Promise<Object>} Created or existing active blacklist entry.
 */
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

  const company = await findCompanyForBlacklist(entityType, cleanVal);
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

/**
 * Revokes an active blacklist entry and unblacklists the linked company if no
 * other active blacklist entries remain.
 *
 * @param {Object} adminUser - Platform admin revoking the entry.
 * @param {string} entryId - BlacklistEntry ObjectId.
 * @param {{ revokedReason: string }} input - Revocation reason payload.
 * @returns {Promise<Object>} Updated blacklist entry.
 * @throws {AppError} 404 if not found or 400 if already revoked.
 */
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

/**
 * Lists blacklist entries filtered optionally by status (`active` or `revoked`).
 *
 * @param {string} [status='all'] - Status filter.
 * @returns {Promise<Array<Object>>} Blacklist entries.
 */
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

module.exports = {
  addBlacklistEntry,
  revokeBlacklistEntry,
  listBlacklistEntries,
};
