const express = require('express');
const { z } = require('zod');
const publicController = require('../controllers/public.controller');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const hashVerifySchema = z.object({
  sha256Hash: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, 'Valid 64-character SHA-256 hex digest required'),
});

router.get('/verify/:offerId', publicController.verifyByOfferId);
router.post(
  '/verify/:offerId/hash',
  validateBody(hashVerifySchema),
  publicController.verifyDocumentHash
);

module.exports = router;
