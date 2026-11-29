const { z } = require('zod');
const { CURRENCIES } = require('../constants');

/**
 * Reusable Zod schema primitives shared across API routes.
 */
const emailSchema = z.string().trim().email('Valid email address is required');
const nonEmptyStringSchema = (msg = 'Value is required', max = 160) =>
  z.string().trim().min(1, msg).max(max);
const optionalReasonSchema = z.string().trim().max(500).optional().default('');
const requiredReasonSchema = z
  .string()
  .trim()
  .min(3, 'A written decision reason is required')
  .max(500);
const currencySchema = z.enum(CURRENCIES).optional().default('INR');

module.exports = {
  emailSchema,
  nonEmptyStringSchema,
  optionalReasonSchema,
  requiredReasonSchema,
  currencySchema,
};
