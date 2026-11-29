const { Offer } = require('../../models/Offer');
const { ANALYTICS_LIMITS } = require('../../constants');

const MIN_PLACEMENT_GROUP_SIZE = ANALYTICS_LIMITS.MIN_PLACEMENT_GROUP_SIZE;

function buildOfferCountsProjection() {
  return {
    totalOffers: { $sum: 1 },
    acceptedCount: { $sum: { $cond: [{ $eq: ['$status', 'Accepted'] }, 1, 0] } },
    declinedCount: { $sum: { $cond: [{ $eq: ['$status', 'Declined'] }, 1, 0] } },
    joinedCount: { $sum: { $cond: [{ $eq: ['$status', 'Joined'] }, 1, 0] } },
  };
}

function suppressSmallGroups(rows, keyField) {
  const visible = [];
  let suppressedGroups = 0;
  for (const row of rows) {
    if (row.totalOffers >= MIN_PLACEMENT_GROUP_SIZE) {
      visible.push({
        [keyField]: row._id,
        totalOffers: row.totalOffers,
        accepted: row.acceptedCount,
        declined: row.declinedCount,
        joined: row.joinedCount,
      });
    } else {
      suppressedGroups += 1;
    }
  }
  return { visible, suppressedGroups };
}

/**
 * Computes privacy-preserving placement analytics across officially issued offers,
 * suppressing any company or branch cohort smaller than `MIN_PLACEMENT_GROUP_SIZE` (5).
 *
 * @returns {Promise<Object>} Aggregated placement statistics without individual PII.
 */
async function getPlacementAnalytics() {
  const counts = buildOfferCountsProjection();

  const [allCompanyAgg, allBranchAgg] = await Promise.all([
    Offer.aggregate([
      { $match: { source: 'issued' } },
      { $group: { _id: '$companyName', ...counts } },
      { $sort: { totalOffers: -1 } },
    ]),
    Offer.aggregate([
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
            $cond: [{ $gt: [{ $strLenCP: '$branchRaw' }, 0] }, '$branchRaw', 'Unspecified'],
          },
        },
      },
      { $group: { _id: '$branch', ...counts } },
      { $sort: { totalOffers: -1 } },
    ]),
  ]);

  const { visible: companyStats, suppressedGroups: suppressedCompanyGroups } =
    suppressSmallGroups(allCompanyAgg, 'companyName');
  const { visible: branchStats, suppressedGroups: suppressedBranchGroups } =
    suppressSmallGroups(allBranchAgg, 'branch');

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

module.exports = {
  MIN_PLACEMENT_GROUP_SIZE,
  getPlacementAnalytics,
};
