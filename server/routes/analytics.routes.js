const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

const router = express.Router();

router.get('/dashboard', authenticate, analyticsController.getDashboard);
router.get(
  '/placement',
  authenticate,
  authorize('placement_coordinator', 'platform_admin'),
  analyticsController.getPlacement
);

module.exports = router;
