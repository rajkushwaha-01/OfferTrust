const asyncHandler = require('../utils/asyncHandler');
const auditService = require('../services/audit.service');

const getLogs = asyncHandler(async (req, res) => {
  const logs = await auditService.listAuditLogs({
    user: req.user,
    action: req.query.action || '',
    entityType: req.query.entityType || '',
    search: req.query.search || '',
    limit: req.query.limit || 100,
  });

  res.status(200).json({
    success: true,
    data: { logs },
  });
});

const verifyIntegrity = asyncHandler(async (_req, res) => {
  const report = await auditService.verifyAuditChainIntegrity();
  res.status(200).json({
    success: true,
    data: { integrity: report },
  });
});

module.exports = {
  getLogs,
  verifyIntegrity,
};
