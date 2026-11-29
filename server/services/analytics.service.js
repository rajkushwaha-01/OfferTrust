const {
  getCandidateAnalytics,
  getHrAnalytics,
  getCompanyAdminAnalytics,
  getPlatformAdminAnalytics,
} = require('./analytics/roleDashboards');
const {
  MIN_PLACEMENT_GROUP_SIZE,
  getPlacementAnalytics,
} = require('./analytics/placementAnalytics');

/**
 * Dispatches dashboard analytics calculation for the authenticated user's role.
 *
 * @param {Object} user - Authenticated user.
 * @returns {Promise<Object>} Role-specific analytics payload.
 */
async function getDashboardAnalytics(user) {
  switch (user.role) {
    case 'candidate':
      return getCandidateAnalytics(user);
    case 'hr':
      return getHrAnalytics(user);
    case 'company_admin':
      return getCompanyAdminAnalytics(user);
    case 'placement_coordinator':
      return getPlacementAnalytics();
    case 'platform_admin':
      return getPlatformAdminAnalytics();
    default:
      return { role: user.role, kpis: {} };
  }
}

module.exports = {
  MIN_PLACEMENT_GROUP_SIZE,
  getCandidateAnalytics,
  getHrAnalytics,
  getCompanyAdminAnalytics,
  getPlacementAnalytics,
  getPlatformAdminAnalytics,
  getDashboardAnalytics,
};
