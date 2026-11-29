const express = require('express');
const auditController = require('../controllers/audit.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

const router = express.Router();

// Append-only audit log: strictly read & verify only (never update or delete)
router.get(
  '/logs',
  authenticate,
  authorize('platform_admin', 'company_admin', 'hr', 'candidate'),
  auditController.getLogs
);

router.post(
  '/verify',
  authenticate,
  authorize('platform_admin', 'company_admin', 'hr', 'candidate'),
  auditController.verifyIntegrity
);

module.exports = router;
