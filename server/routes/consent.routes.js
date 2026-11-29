const express = require('express');
const { z } = require('zod');
const consentController = require('../controllers/consent.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { validateBody, validateObjectIdParam } = require('../middleware/validate');
const { SHAREABLE_OFFER_FIELDS } = require('../services/consent.service');

const router = express.Router();

const privacySchema = z.object({
  visibility: z.enum(['private', 'restricted', 'verified_only']),
  hiddenFields: z.array(z.enum(SHAREABLE_OFFER_FIELDS)).default([]),
});

const createRequestSchema = z.object({
  candidateEmail: z.string().trim().email('Valid candidate email required'),
  offerId: z.string().trim().min(1, 'Offer ID is required'),
  purpose: z.string().trim().min(5, 'Purpose must be at least 5 characters').max(500),
  requestedFields: z
    .array(z.enum(SHAREABLE_OFFER_FIELDS))
    .min(1, 'Select at least one field to request'),
  expiresInDays: z.coerce.number().int().min(1).max(90).optional().default(14),
});

const decideSchema = z.object({
  decision: z.enum(['approve', 'deny']),
  approvedFields: z.array(z.enum(SHAREABLE_OFFER_FIELDS)).optional().default([]),
  expiresInDays: z.coerce.number().int().min(1).max(90).optional(),
  decisionNote: z.string().trim().max(300).optional().default(''),
});

// Candidate: update per-offer visibility & hidden fields
router.patch(
  '/offers/:offerId/privacy',
  authenticate,
  authorize('candidate'),
  validateBody(privacySchema),
  consentController.updateOfferPrivacy
);

// Candidate: view & manage consent requests
router.get(
  '/candidate/requests',
  authenticate,
  authorize('candidate'),
  consentController.getCandidateRequests
);

router.patch(
  '/requests/:requestId/decide',
  authenticate,
  authorize('candidate'),
  validateObjectIdParam('requestId'),
  validateBody(decideSchema),
  consentController.decideRequest
);

router.patch(
  '/requests/:requestId/revoke',
  authenticate,
  authorize('candidate'),
  validateObjectIdParam('requestId'),
  consentController.revokeRequest
);

// HR: search candidate by email & manage access requests
router.get(
  '/hr/search',
  authenticate,
  authorize('hr'),
  consentController.searchCandidate
);

router.post(
  '/requests',
  authenticate,
  authorize('hr'),
  validateBody(createRequestSchema),
  consentController.createRequest
);

router.get(
  '/hr/requests',
  authenticate,
  authorize('hr'),
  consentController.getHrRequests
);

router.get(
  '/hr/requests/:requestId/data',
  authenticate,
  authorize('hr'),
  validateObjectIdParam('requestId'),
  consentController.getHrConsentedData
);

module.exports = router;
