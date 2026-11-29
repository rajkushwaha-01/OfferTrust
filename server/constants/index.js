/**
 * Centralized domain constants, roles, statuses, limits, and thresholds.
 */

const ROLES = [
  'candidate',
  'hr',
  'company_admin',
  'placement_coordinator',
  'platform_admin',
];

const OFFER_STATUSES = [
  'Offered',
  'Accepted',
  'Declined',
  'Withdrawn',
  'Joined',
  'Expired',
];

const VERIFICATION_STATUSES = [
  'Verified',
  'Pending Verification',
  'Suspicious',
  'Rejected',
];

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];

const FRAUD_THRESHOLDS = {
  HIGH_RISK_MIN: 65,
  MEDIUM_RISK_MIN: 30,
  BASELINE_SCORE: 20,
  MAX_SCORE: 100,
  MIN_SCORE: 0,
  SALARY_MISMATCH_TOLERANCE: 0.02,
};

const UPLOAD_LIMITS = {
  MAX_FILE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_JSON_BODY: '1mb',
};

const ANALYTICS_LIMITS = {
  MIN_PLACEMENT_GROUP_SIZE: 5,
};

const PAGINATION_DEFAULTS = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

module.exports = {
  ROLES,
  OFFER_STATUSES,
  VERIFICATION_STATUSES,
  CURRENCIES,
  FRAUD_THRESHOLDS,
  UPLOAD_LIMITS,
  ANALYTICS_LIMITS,
  PAGINATION_DEFAULTS,
  MS_PER_DAY,
};
