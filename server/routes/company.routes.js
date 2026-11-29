const express = require('express');
const { z } = require('zod');
const companyController = require('../controllers/company.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { requireVerifiedHrCompany } = require('../middleware/company');
const { validateBody, validateObjectIdParam } = require('../middleware/validate');
const { companyDocUpload, verifyFileMagicBytes } = require('../config/upload');

const router = express.Router();

const companyProfileSchema = z.object({
  name: z.string().trim().min(2, 'Company name is required').max(160),
  officialDomain: z.string().trim().min(3, 'Official domain is required').max(160),
  website: z.string().trim().max(240).optional().default(''),
  industry: z.string().trim().max(120).optional().default(''),
  headquarters: z.string().trim().max(160).optional().default(''),
  registrationNumber: z.string().trim().max(100).optional().default(''),
});

const reviewCompanySchema = z.object({
  status: z.enum(['verified', 'rejected']),
  decisionReason: z
    .string()
    .trim()
    .min(3, 'A written decision reason is required')
    .max(500),
});

const inviteHrSchema = z.object({
  email: z.string().trim().email('Valid official email required'),
  designation: z.string().trim().max(120).optional(),
});

const requestLinkSchema = z.object({
  companyId: z.string().trim().min(1, 'Company selection is required'),
  designation: z.string().trim().max(120).optional(),
});

const redeemInviteSchema = z.object({
  inviteCode: z.string().trim().min(4, 'Invite code is required'),
});

const reviewHrSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

// Company Admin: register or update company + upload verification doc
router.post(
  '/register',
  authenticate,
  authorize('company_admin'),
  companyDocUpload.single('verificationDocument'),
  verifyFileMagicBytes,
  validateBody(companyProfileSchema),
  companyController.registerOrUpdateCompany
);

// Company Admin or HR: view linked company workspace
router.get(
  '/mine',
  authenticate,
  authorize('company_admin', 'hr'),
  companyController.getMyCompany
);

// HR: search registered companies to link to
router.get(
  '/directory',
  authenticate,
  authorize('hr'),
  companyController.listCompaniesForHr
);

// HR: request affiliation or redeem invite
router.post(
  '/hr/request-link',
  authenticate,
  authorize('hr'),
  validateBody(requestLinkSchema),
  companyController.requestCompanyLink
);

router.post(
  '/hr/redeem-invite',
  authenticate,
  authorize('hr'),
  validateBody(redeemInviteSchema),
  companyController.redeemInvite
);

// HR: verify eligibility to issue official offers (verified company + approved HR)
router.get(
  '/hr/issuance-eligibility',
  authenticate,
  authorize('hr'),
  requireVerifiedHrCompany,
  (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        eligible: true,
        company: req.company.toJSON(),
      },
    });
  }
);

// Company Admin: invite HR & approve/reject HR members in own company
router.post(
  '/hr/invite',
  authenticate,
  authorize('company_admin'),
  validateBody(inviteHrSchema),
  companyController.inviteHr
);

router.patch(
  '/hr/:userId/review',
  authenticate,
  authorize('company_admin'),
  validateObjectIdParam('userId'),
  validateBody(reviewHrSchema),
  companyController.reviewHrMember
);

// Platform Admin: list companies & approve/reject
router.get(
  '/admin/queue',
  authenticate,
  authorize('platform_admin'),
  companyController.listCompaniesAdmin
);

router.patch(
  '/:companyId/review',
  authenticate,
  authorize('platform_admin'),
  validateObjectIdParam('companyId'),
  validateBody(reviewCompanySchema),
  companyController.reviewCompany
);

router.get(
  '/:companyId/public-key',
  validateObjectIdParam('companyId'),
  companyController.getPublicKey
);

// Authorized document download (Platform Admin, owning Company Admin, or approved company HR)
router.get(
  '/:companyId/document',
  authenticate,
  authorize('platform_admin', 'company_admin', 'hr'),
  validateObjectIdParam('companyId'),
  companyController.downloadCompanyDocument
);

module.exports = router;
