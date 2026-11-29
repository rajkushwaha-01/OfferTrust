const { Offer, OFFER_STATUSES } = require('../../models/Offer');
const { User } = require('../../models/User');
const { Company } = require('../../models/Company');
const { ConsentRequest } = require('../../models/ConsentRequest');
const { VerificationReport } = require('../../models/VerificationReport');
const { AuditLog } = require('../../models/AuditLog');
const { FraudReport } = require('../../models/FraudReport');
const { BlacklistEntry } = require('../../models/BlacklistEntry');

function buildStatusList(rawCountsMap) {
  return OFFER_STATUSES.map((status) => ({
    status,
    count: rawCountsMap.get(status) || 0,
  }));
}

/**
 * Computes candidate-scoped dashboard KPIs and offer status distribution.
 *
 * @param {Object} user - Authenticated candidate user.
 * @returns {Promise<Object>} Candidate analytics summary.
 */
async function getCandidateAnalytics(user) {
  const match = { candidateId: user._id };
  if (!user.emailVerified) match.source = 'uploaded';

  const [offers, statusGroups] = await Promise.all([
    Offer.find(match).select('verificationStatus status').lean(),
    Offer.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  let verifiedOffers = 0;
  let pendingOffers = 0;
  let rejectedOffers = 0;

  for (const o of offers) {
    if (o.verificationStatus === 'Verified') verifiedOffers += 1;
    else if (o.verificationStatus === 'Pending Verification') pendingOffers += 1;
    else rejectedOffers += 1;
  }

  const statusMap = new Map(statusGroups.map((g) => [g._id, g.count]));

  return {
    role: 'candidate',
    kpis: {
      totalOffers: offers.length,
      verifiedOffers,
      pendingOffers,
      rejectedOffers,
    },
    statusDistribution: buildStatusList(statusMap),
  };
}

/**
 * Computes HR-scoped dashboard KPIs and offer status distribution.
 *
 * @param {Object} user - Authenticated HR user.
 * @returns {Promise<Object>} HR analytics summary.
 */
async function getHrAnalytics(user) {
  if (!user.companyId) {
    return {
      role: 'hr',
      linked: false,
      kpis: { issuedOffers: 0, verifiedOffers: 0, pendingReviews: 0 },
      statusDistribution: buildStatusList(new Map()),
    };
  }

  const match = { companyId: user.companyId, source: 'issued' };
  const [issuedOffers, verifiedOffers, pendingConsent, pendingUploads, statusGroups] =
    await Promise.all([
      Offer.countDocuments(match),
      Offer.countDocuments({ ...match, verificationStatus: 'Verified' }),
      ConsentRequest.countDocuments({
        requesterHrId: user._id,
        status: 'pending',
      }),
      VerificationReport.countDocuments({
        uploadedBy: user._id,
        verificationStatus: 'Pending Verification',
      }),
      Offer.aggregate([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

  const statusMap = new Map(statusGroups.map((g) => [g._id, g.count]));

  return {
    role: 'hr',
    linked: true,
    kpis: {
      issuedOffers,
      verifiedOffers,
      pendingReviews: pendingConsent + pendingUploads,
    },
    statusDistribution: buildStatusList(statusMap),
  };
}

/**
 * Computes company-admin-scoped KPIs, HR activity, and audit summary.
 *
 * @param {Object} user - Authenticated company admin user.
 * @returns {Promise<Object>} Company admin analytics summary.
 */
async function getCompanyAdminAnalytics(user) {
  if (!user.companyId) {
    return {
      role: 'company_admin',
      linked: false,
      kpis: { totalOffers: 0, verifiedOffers: 0, approvedHr: 0, totalAuditEvents: 0 },
      statusDistribution: buildStatusList(new Map()),
      hrActivity: [],
      auditSummary: [],
    };
  }

  const offerMatch = { companyId: user.companyId, source: 'issued' };

  const [
    totalOffers,
    verifiedOffers,
    approvedHr,
    pendingHr,
    statusGroups,
    hrActivity,
    auditSummary,
    totalAuditEvents,
  ] = await Promise.all([
    Offer.countDocuments(offerMatch),
    Offer.countDocuments({ ...offerMatch, verificationStatus: 'Verified' }),
    User.countDocuments({
      companyId: user.companyId,
      role: 'hr',
      hrApprovalStatus: 'approved',
    }),
    User.countDocuments({
      companyId: user.companyId,
      role: 'hr',
      hrApprovalStatus: 'pending',
    }),
    Offer.aggregate([
      { $match: offerMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Offer.aggregate([
      { $match: offerMatch },
      { $group: { _id: '$issuerName', offersIssued: { $sum: 1 } } },
      { $sort: { offersIssued: -1 } },
      { $limit: 10 },
    ]),
    AuditLog.aggregate([
      { $match: { companyId: user.companyId } },
      { $group: { _id: '$action', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    AuditLog.countDocuments({ companyId: user.companyId }),
  ]);

  const statusMap = new Map(statusGroups.map((g) => [g._id, g.count]));

  return {
    role: 'company_admin',
    linked: true,
    kpis: {
      totalOffers,
      verifiedOffers,
      approvedHr,
      pendingHr,
      totalAuditEvents,
    },
    statusDistribution: buildStatusList(statusMap),
    hrActivity: hrActivity.map((h) => ({
      hrName: h._id || 'HR',
      offersIssued: h.offersIssued,
    })),
    auditSummary: auditSummary.map((a) => ({
      action: a._id,
      count: a.count,
    })),
  };
}

/**
 * Computes platform-wide governance, verification funnel, and company breakdown metrics.
 *
 * @returns {Promise<Object>} Platform admin analytics summary.
 */
async function getPlatformAdminAnalytics() {
  const [
    totalCompanies,
    verifiedCompanies,
    pendingCompanies,
    rejectedCompanies,
    totalOffers,
    issuedOffers,
    uploadedOffers,
    verifiedOffers,
    pendingOffers,
    suspiciousOrRejectedOffers,
    totalFraudReports,
    pendingFraudReports,
    confirmedFraudReports,
    activeBlacklist,
    revokedBlacklist,
  ] = await Promise.all([
    Company.countDocuments({}),
    Company.countDocuments({ verificationStatus: 'verified' }),
    Company.countDocuments({ verificationStatus: 'pending' }),
    Company.countDocuments({ verificationStatus: 'rejected' }),
    Offer.countDocuments({}),
    Offer.countDocuments({ source: 'issued' }),
    Offer.countDocuments({ source: 'uploaded' }),
    Offer.countDocuments({ verificationStatus: 'Verified' }),
    Offer.countDocuments({ verificationStatus: 'Pending Verification' }),
    Offer.countDocuments({
      verificationStatus: { $in: ['Suspicious', 'Rejected'] },
    }),
    FraudReport.countDocuments({}),
    FraudReport.countDocuments({ status: { $in: ['pending', 'investigating'] } }),
    FraudReport.countDocuments({ status: 'confirmed_fraud' }),
    BlacklistEntry.countDocuments({ status: 'active' }),
    BlacklistEntry.countDocuments({ status: 'revoked' }),
  ]);

  return {
    role: 'platform_admin',
    kpis: {
      totalCompanies,
      verifiedCompanies,
      pendingCompanies,
      rejectedCompanies,
      totalOffers,
      issuedOffers,
      uploadedOffers,
      totalFraudReports,
      pendingFraudReports,
      confirmedFraudReports,
      activeBlacklist,
      revokedBlacklist,
    },
    verificationFunnel: [
      { stage: 'Total Offers', count: totalOffers },
      { stage: 'Verified', count: verifiedOffers },
      { stage: 'Pending Review', count: pendingOffers },
      { stage: 'Suspicious / Rejected', count: suspiciousOrRejectedOffers },
    ],
    companyBreakdown: [
      { status: 'Verified', count: verifiedCompanies },
      { status: 'Pending', count: pendingCompanies },
      { status: 'Rejected', count: rejectedCompanies },
    ],
  };
}

module.exports = {
  getCandidateAnalytics,
  getHrAnalytics,
  getCompanyAdminAnalytics,
  getPlatformAdminAnalytics,
};
