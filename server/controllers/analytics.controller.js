const asyncHandler = require('../utils/asyncHandler');
const analyticsService = require('../services/analytics.service');

const getDashboard = asyncHandler(async (req, res) => {
  const analytics = await analyticsService.getDashboardAnalytics(req.user);
  res.status(200).json({
    success: true,
    data: { analytics },
  });
});

const getPlacement = asyncHandler(async (_req, res) => {
  const analytics = await analyticsService.getPlacementAnalytics();
  res.status(200).json({
    success: true,
    data: { analytics },
  });
});

module.exports = {
  getDashboard,
  getPlacement,
};
