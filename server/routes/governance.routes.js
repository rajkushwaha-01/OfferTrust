const express = require('express');
const { z } = require('zod');
const governanceController = require('../controllers/governance.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { validateBody, validateObjectIdParam } = require('../middleware/validate');
const { evidenceDocUpload, verifyFileMagicBytes } = require('../config/upload');

const router = express.Router();

const fraudReportSchema = z.object({
  targetType: z.enum(['offer', 'company', 'domain', 'recruiter']),
  targetIdentifier: z.string().trim().min(2, 'Target identifier is required').max(200),
  category: z.enum([
    'registration_fee_demand',
    'impersonation',
    'forged_offer',
    'domain_spoofing',
    'other',
  ]),
  description: z.string().trim().min(10, 'Provide at least 10 characters').max(2000),
});

const fraudDecisionSchema = z.object({
  status: z.enum(['investigating', 'confirmed_fraud', 'dismissed']),
  decisionReason: z
    .string()
    .trim()
    .min(3, 'Written decision reason is required')
    .max(500),
  blacklistTarget: z.coerce.boolean().optional().default(false),
});

const addBlacklistSchema = z.object({
  entityType: z.enum(['company', 'domain', 'email', 'offer_id']),
  entityValue: z.string().trim().min(2).max(200),
  reason: z.string().trim().min(3, 'Written reason is required').max(1000),
});

const revokeBlacklistSchema = z.object({
  revokedReason: z
    .string()
    .trim()
    .min(3, 'Written revocation reason is required')
    .max(500),
});

const appealSchema = z.object({
  blacklistEntryId: z.string().trim().optional(),
  targetIdentifier: z.string().trim().min(2, 'Target identifier is required').max(200),
  reason: z.string().trim().min(10, 'Appeal explanation is required').max(2000),
});

const appealDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  decisionReason: z
    .string()
    .trim()
    .min(3, 'Written decision reason is required')
    .max(500),
});

// Fraud Reporting (Candidate & HR)
router.post(
  '/fraud-reports',
  authenticate,
  authorize('candidate', 'hr'),
  evidenceDocUpload.single('evidence'),
  verifyFileMagicBytes,
  validateBody(fraudReportSchema),
  governanceController.submitFraudReport
);

router.get(
  '/fraud-reports/mine',
  authenticate,
  authorize('candidate', 'hr'),
  governanceController.getMyFraudReports
);

router.get(
  '/fraud-reports/:reportId/evidence',
  authenticate,
  authorize('candidate', 'hr', 'platform_admin'),
  validateObjectIdParam('reportId'),
  governanceController.downloadReportEvidence
);

// Fraud Investigation (Platform Admin ONLY)
router.get(
  '/fraud-reports',
  authenticate,
  authorize('platform_admin'),
  governanceController.getAdminFraudReports
);

router.patch(
  '/fraud-reports/:reportId/decision',
  authenticate,
  authorize('platform_admin'),
  validateObjectIdParam('reportId'),
  validateBody(fraudDecisionSchema),
  governanceController.decideFraudReport
);

// Blacklist Management (Platform Admin ONLY)
router.get(
  '/blacklist',
  authenticate,
  authorize('platform_admin'),
  governanceController.getBlacklist
);

router.post(
  '/blacklist',
  authenticate,
  authorize('platform_admin'),
  validateBody(addBlacklistSchema),
  governanceController.addBlacklist
);

router.patch(
  '/blacklist/:entryId/revoke',
  authenticate,
  authorize('platform_admin'),
  validateObjectIdParam('entryId'),
  validateBody(revokeBlacklistSchema),
  governanceController.revokeBlacklist
);

// Appeals (Candidate, HR, Company Admin submit; Platform Admin decides)
router.post(
  '/appeals',
  authenticate,
  authorize('candidate', 'hr', 'company_admin'),
  evidenceDocUpload.single('evidence'),
  verifyFileMagicBytes,
  validateBody(appealSchema),
  governanceController.submitAppeal
);

router.get(
  '/appeals/mine',
  authenticate,
  authorize('candidate', 'hr', 'company_admin'),
  governanceController.getMyAppeals
);

router.get(
  '/appeals/:appealId/evidence',
  authenticate,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  validateObjectIdParam('appealId'),
  governanceController.downloadAppealEvidence
);

router.get(
  '/appeals',
  authenticate,
  authorize('platform_admin'),
  governanceController.getAdminAppeals
);

router.patch(
  '/appeals/:appealId/decision',
  authenticate,
  authorize('platform_admin'),
  validateObjectIdParam('appealId'),
  validateBody(appealDecisionSchema),
  governanceController.decideAppeal
);

module.exports = router;
