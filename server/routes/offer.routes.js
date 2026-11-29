const express = require('express');
const { z } = require('zod');
const offerController = require('../controllers/offer.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { requireVerifiedHrCompany } = require('../middleware/company');
const { validateBody } = require('../middleware/validate');
const { offerDocUpload, verifyFileMagicBytes } = require('../config/upload');
const { OFFER_STATUSES } = require('../models/Offer');

const router = express.Router();

const uploadVerifyBodySchema = z.object({
  claimedOfferId: z.string().trim().max(60).optional().default(''),
});

const statusUpdateSchema = z.object({
  status: z.enum(OFFER_STATUSES),
  reason: z.string().trim().max(300).optional().default(''),
});

const issueOfferSchema = z
  .object({
    candidateEmail: z.string().trim().email('Valid candidate email is required'),
    candidateName: z.string().trim().max(120).optional().default(''),
    jobRole: z.string().trim().min(2, 'Job role is required').max(140),
    location: z.string().trim().min(2, 'Location is required').max(140),
    currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
    ctc: z.coerce.number().nonnegative('CTC must be zero or positive'),
    fixedSalary: z.coerce.number().nonnegative('Fixed salary must be zero or positive'),
    variableSalary: z.coerce
      .number()
      .nonnegative('Variable salary must be zero or positive'),
    joiningDate: z.string().min(1, 'Joining date is required'),
    expiryDate: z.string().min(1, 'Expiry date is required'),
  })
  .refine((data) => Math.abs(data.fixedSalary + data.variableSalary - data.ctc) < 0.01, {
    message: 'Fixed salary + Variable salary must equal CTC',
    path: ['ctc'],
  });

// HR: issue official offer (requires approved HR under a platform-verified company)
router.post(
  '/issue',
  authenticate,
  authorize('hr'),
  requireVerifiedHrCompany,
  validateBody(issueOfferSchema),
  offerController.issueOffer
);

// HR & Company Admin: view company offer register
router.get(
  '/company',
  authenticate,
  authorize('hr', 'company_admin'),
  offerController.getCompanyOffers
);

// Candidate & HR: upload offer PDF/image for AI + cryptographic verification
router.post(
  '/upload-verify',
  authenticate,
  authorize('candidate', 'hr'),
  offerDocUpload.single('document'),
  verifyFileMagicBytes,
  validateBody(uploadVerifyBodySchema),
  offerController.uploadAndVerify
);

// Candidate: list my received and uploaded offers
router.get(
  '/mine',
  authenticate,
  authorize('candidate'),
  offerController.getMyOffers
);

// Authorized offer & verification report detail
router.get(
  '/:offerId/report',
  authenticate,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  offerController.getOfferReport
);

// Authorized privacy-safe duplicate & collision check
router.get(
  '/:offerId/duplicates',
  authenticate,
  authorize('candidate', 'hr', 'company_admin', 'platform_admin'),
  offerController.getOfferDuplicates
);

// Candidate / HR / Company Admin: update offer status
router.patch(
  '/:offerId/status',
  authenticate,
  authorize('candidate', 'hr', 'company_admin'),
  validateBody(statusUpdateSchema),
  offerController.updateStatus
);

// Authorized offer PDF download
router.get(
  '/:offerId/pdf',
  authenticate,
  authorize('hr', 'company_admin', 'candidate', 'platform_admin'),
  offerController.downloadOfferPdf
);

module.exports = router;
