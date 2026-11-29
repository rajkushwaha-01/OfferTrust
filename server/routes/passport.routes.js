const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { validateBody } = require('../middleware/validate');
const { CLAIM_NAMES } = require('../services/passport.service');
const passportController = require('../controllers/passport.controller');
const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

const router = express.Router();
const presentationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many passport presentation requests. Please try again later.',
  },
});

const createPresentationSchema = z.object({
  offerId: z.string().trim().min(1).max(60),
  claimNames: z
    .array(z.enum(CLAIM_NAMES))
    .min(1)
    .max(CLAIM_NAMES.length)
    .refine((names) => new Set(names).size === names.length, {
      message: 'Claims must not be repeated',
    }),
});

const verifyAttemptSchema = z.object({
  valid: z.boolean(),
  reason: z.string().trim().max(200).optional().default(''),
  presentation: z.record(z.string(), z.unknown()).optional(),
});

router.get(
  '/mine',
  authenticate,
  authorize('candidate'),
  passportController.getMine
);
router.post(
  '/presentations',
  authenticate,
  authorize('candidate'),
  presentationLimiter,
  validateBody(createPresentationSchema),
  passportController.createPresentation
);
router.delete(
  '/presentations/:presentationId',
  authenticate,
  authorize('candidate'),
  passportController.revokePresentation
);
router.get(
  '/presentations/:presentationId',
  presentationLimiter,
  passportController.getPresentation
);
router.post(
  '/presentations/:presentationId/verify',
  presentationLimiter,
  validateBody(verifyAttemptSchema),
  passportController.verifyAttempt
);

module.exports = router;
