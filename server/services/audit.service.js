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

async function appendAuditLog({
  actorId = null,
  actorRole = 'system',
  action,
  entityType,
  entityId,
  companyId = null,
  metadata = {},
}) {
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

  const entry = await AuditLog.create({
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

  return entry;
}

async function verifyAuditChainIntegrity() {
  const logs = await AuditLog.find().sort({ sequence: 1 }).lean();
  let expectedPrev = GENESIS_HASH;

  for (let i = 0; i < logs.length; i += 1) {
    const log = logs[i];
    if (log.sequence !== i + 1 || log.previousHash !== expectedPrev) {
      return {
        valid: false,
        totalRecords: logs.length,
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
        totalRecords: logs.length,
        brokenAtSequence: log.sequence,
        reason: 'Record payload hash mismatch (tampering detected)',
      };
    }

    expectedPrev = log.currentHash;
  }

  return {
    valid: true,
    totalRecords: logs.length,
    brokenAtSequence: null,
    reason: logs.length === 0 ? 'Audit log is empty' : 'All hash chain links verified',
  };
}

module.exports = {
  GENESIS_HASH,
  computeAuditHash,
  appendAuditLog,
  verifyAuditChainIntegrity,
};
