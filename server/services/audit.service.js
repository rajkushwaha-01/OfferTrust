const { AuditLog } = require('../models/AuditLog');
const { sha256Text } = require('./hash.service');

const GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

function computeAuditHash({
  sequence,
  actorId,
  actorRole,
  action,
  entityType,
  entityId,
  companyId,
  metadata,
  timestamp,
  previousHash,
}) {
  const canonical = JSON.stringify({
    sequence,
    actorId: actorId ? actorId.toString() : null,
    actorRole,
    action,
    entityType,
    entityId: String(entityId),
    companyId: companyId ? companyId.toString() : null,
    metadata: metadata || {},
    timestamp: new Date(timestamp).toISOString(),
    previousHash,
  });
  return sha256Text(canonical);
}

function isSequenceCollision(error) {
  return (
    error?.code === 11000 &&
    (error.keyPattern?.sequence === 1 ||
      Object.prototype.hasOwnProperty.call(error.keyValue || {}, 'sequence'))
  );
}

/**
 * Appends a hash-chained audit entry using optimistic sequence allocation.
 */
async function appendAuditLog({
  actorId = null,
  actorRole = 'system',
  action,
  entityType,
  entityId,
  companyId = null,
  metadata = {},
}) {
  await AuditLog.init();
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const latest = await AuditLog.findOne().sort({ sequence: -1 }).lean();
    const sequence = latest ? latest.sequence + 1 : 1;
    const previousHash = latest ? latest.currentHash : GENESIS_HASH;
    const timestamp = new Date();
    const currentHash = computeAuditHash({
      sequence,
      actorId,
      actorRole,
      action,
      entityType,
      entityId,
      companyId,
      metadata,
      timestamp,
      previousHash,
    });

    try {
      return await AuditLog.create({
        sequence,
        actorId,
        actorRole,
        action,
        entityType,
        entityId: String(entityId),
        companyId,
        metadata,
        timestamp,
        previousHash,
        currentHash,
      });
    } catch (error) {
      if (!isSequenceCollision(error) || attempt === 99) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(attempt + 1, 20)));
    }
  }
  throw new Error('Unable to allocate a unique audit sequence after retries');
}

async function verifyAuditChainIntegrity() {
  const cursor = AuditLog.find().sort({ sequence: 1 }).lean().cursor();
  let expectedPrev = GENESIS_HASH;
  let totalRecords = 0;
  for await (const log of cursor) {
    totalRecords += 1;
    if (log.sequence !== totalRecords || log.previousHash !== expectedPrev) {
      return {
        valid: false,
        totalRecords,
        brokenAtSequence: log.sequence,
        reason: 'Sequence gap or previousHash mismatch detected',
      };
    }

    const recomputed = computeAuditHash({
      sequence: log.sequence,
      actorId: log.actorId,
      actorRole: log.actorRole,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      companyId: log.companyId,
      metadata: log.metadata,
      timestamp: log.timestamp,
      previousHash: log.previousHash,
    });

    if (recomputed !== log.currentHash) {
      return {
        valid: false,
        totalRecords,
        brokenAtSequence: log.sequence,
        reason: 'Record payload hash mismatch (tampering detected)',
      };
    }

    expectedPrev = log.currentHash;
  }

  return {
    valid: true,
    totalRecords,
    brokenAtSequence: null,
    reason: totalRecords === 0 ? 'Audit log is empty' : 'All hash chain links verified',
  };
}

function buildAuditScopeFilter(user) {
  if (user.role === 'platform_admin') return {};
  if (user.role === 'company_admin' && user.companyId) {
    return { $or: [{ companyId: user.companyId }, { actorId: user._id }] };
  }
  return { actorId: user._id };
}

/**
 * Lists role-scoped audit log entries with optional action, entityType, and search filters.
 */
async function listAuditLogs({
  user,
  action = '',
  entityType = '',
  search = '',
  limit = 100,
}) {
  const filter = buildAuditScopeFilter(user);

  if (action && action !== 'all') filter.action = action;
  if (entityType && entityType !== 'all') filter.entityType = entityType;
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [{ $or: [{ entityId: regex }, { action: regex }, { currentHash: regex }] }];
  }

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const logs = await AuditLog.find(filter)
    .populate('actorId', 'name role')
    .sort({ sequence: -1 })
    .limit(safeLimit)
    .lean();

  return logs.map((l) => ({
    ...l,
    actorName: l.actorId?.name || 'System',
    actorId: l.actorId?._id || l.actorId || null,
  }));
}

module.exports = {
  GENESIS_HASH,
  computeAuditHash,
  appendAuditLog,
  verifyAuditChainIntegrity,
  listAuditLogs,
};
