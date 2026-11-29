const { Offer, OFFER_STATUSES } = require('../models/Offer');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { ConsentRequest } = require('../models/ConsentRequest');
const { VerificationReport } = require('../models/VerificationReport');
const { AuditLog } = require('../models/AuditLog');
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');

const MIN_PLACEMENT_GROUP_SIZE = 5;

function buildStatusList(rawCountsMap) {
  return OFFER_STATUSES.map((status) => ({
    status,
    count: rawCountsMap.get(status) || 0,
  }));
}

async function getCandidateAnalytics(user) {
  const match = {
    $or: [
      { candidateId: user._id },
      { candidateEmail: user.email.toLowerCase() },
    ],
  };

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
      {
        $group: {
          _id: '$issuerName',
          offersIssued: { $sum: 1 },
        },
      },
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

async function getPlacementAnalytics() {
  // Privacy rule: aggregate ONLY officially issued offers and suppress any group with < 5 offers.
  const allCompanyAgg = await Offer.aggregate([
    { $match: { source: 'issued' } },
    {
      $group: {
        _id: '$companyName',
        totalOffers: { $sum: 1 },
        acceptedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Accepted'] }, 1, 0] },
        },
        declinedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Declined'] }, 1, 0] },
        },
        joinedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Joined'] }, 1, 0] },
        },
      },
    },
    { $sort: { totalOffers: -1 } },
  ]);

  const companyStats = [];
  let suppressedCompanyGroups = 0;
  for (const row of allCompanyAgg) {
    if (row.totalOffers >= MIN_PLACEMENT_GROUP_SIZE) {
      companyStats.push({
        companyName: row._id,
        totalOffers: row.totalOffers,
        accepted: row.acceptedCount,
        declined: row.declinedCount,
        joined: row.joinedCount,
      });
    } else {
      suppressedCompanyGroups += 1;
    }
  }

  // Branch-wise aggregation joining candidate profile.branch by candidateId/candidateEmail
  const allBranchAgg = await Offer.aggregate([
    { $match: { source: 'issued' } },
    {
      $lookup: {
        from: 'users',
        localField: 'candidateEmail',
        foreignField: 'email',
        as: 'candidateDoc',
      },
    },
    {
      $addFields: {
        branchRaw: {
          $ifNull: [{ $arrayElemAt: ['$candidateDoc.profile.branch', 0] }, ''],
        },
      },
    },
    {
      $addFields: {
        branch: {
          $cond: [
            { $gt: [{ $strLenCP: '$branchRaw' }, 0] },
            '$branchRaw',
            'Unspecified',
          ],
        },
      },
    },
    {
      $group: {
        _id: '$branch',
        totalOffers: { $sum: 1 },
        acceptedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Accepted'] }, 1, 0] },
        },
        declinedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Declined'] }, 1, 0] },
        },
        joinedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Joined'] }, 1, 0] },
        },
      },
    },
    { $sort: { totalOffers: -1 } },
  ]);

  const branchStats = [];
  let suppressedBranchGroups = 0;
  for (const row of allBranchAgg) {
    if (row.totalOffers >= MIN_PLACEMENT_GROUP_SIZE) {
      branchStats.push({
        branch: row._id,
        totalOffers: row.totalOffers,
        accepted: row.acceptedCount,
        declined: row.declinedCount,
        joined: row.joinedCount,
      });
    } else {
      suppressedBranchGroups += 1;
    }
  }

  const totalIssuedCount = allCompanyAgg.reduce((acc, r) => acc + r.totalOffers, 0);
  const meetsGlobalThreshold = totalIssuedCount >= MIN_PLACEMENT_GROUP_SIZE;

  const kpis = meetsGlobalThreshold
    ? {
        totalOffers: totalIssuedCount,
        accepted: allCompanyAgg.reduce((acc, r) => acc + r.acceptedCount, 0),
        declined: allCompanyAgg.reduce((acc, r) => acc + r.declinedCount, 0),
        joined: allCompanyAgg.reduce((acc, r) => acc + r.joinedCount, 0),
        suppressed: false,
      }
    : {
        totalOffers: 0,
        accepted: 0,
        declined: 0,
        joined: 0,
        suppressed: true,
      };

  return {
    role: 'placement_coordinator',
    minGroupSize: MIN_PLACEMENT_GROUP_SIZE,
    kpis,
    companyStats,
    branchStats,
    suppressedCompanyGroups,
    suppressedBranchGroups,
  };
}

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
