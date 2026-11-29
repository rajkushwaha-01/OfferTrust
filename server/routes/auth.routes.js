const express = require('express');
const { z } = require('zod');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { authLimiter } = require('../middleware/rateLimiter');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const SELF_REGISTER_ROLES = [
  'candidate',
  'hr',
  'company_admin',
  'placement_coordinator',
];

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  role: z.enum(SELF_REGISTER_ROLES, {
    errorMap: () => ({ message: 'Invalid account role selected' }),
  }),
  collegeName: z.string().trim().max(160).optional(),
  branch: z.string().trim().max(100).optional(),
  rollNumber: z.string().trim().max(60).optional(),
  graduationYear: z.coerce.number().int().min(1980).max(2040).nullable().optional(),
  department: z.string().trim().max(120).optional(),
  designation: z.string().trim().max(120).optional(),
  requestedCompanyName: z.string().trim().max(160).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  collegeName: z.string().trim().max(160).optional(),
  branch: z.string().trim().max(100).optional(),
  rollNumber: z.string().trim().max(60).optional(),
  graduationYear: z.coerce.number().int().min(1980).max(2040).nullable().optional(),
  department: z.string().trim().max(120).optional(),
  designation: z.string().trim().max(120).optional(),
});

router.post('/register', authLimiter, validateBody(registerSchema), authController.register);
router.post('/login', authLimiter, validateBody(loginSchema), authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.getMe);
router.patch('/profile', authenticate, validateBody(updateProfileSchema), authController.updateProfile);

// Role verification endpoint for testing RBAC boundaries
router.get(
  '/admin-ping',
  authenticate,
  authorize('platform_admin'),
  (_req, res) => {
    res.json({ success: true, message: 'Platform admin access verified' });
  }
);

module.exports = router;
