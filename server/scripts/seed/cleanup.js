const mongoose = require('mongoose');
const { env } = require('../../config/env');
const { User } = require('../../models/User');
const { Company } = require('../../models/Company');
const { HrInvite } = require('../../models/HrInvite');
const { Offer } = require('../../models/Offer');
const { VerificationReport } = require('../../models/VerificationReport');
const { ConsentRequest } = require('../../models/ConsentRequest');
const { FraudReport } = require('../../models/FraudReport');
const { BlacklistEntry } = require('../../models/BlacklistEntry');
const { Appeal } = require('../../models/Appeal');
const { Notification } = require('../../models/Notification');
const { DEMO_COMPANIES, DEMO_HRS, DEMO_CANDIDATES } = require('./data');

function assertSafeCleanupTarget(nodeEnv, databaseName) {
  const normalizedName = String(databaseName || '').toLowerCase();
  if (
    nodeEnv === 'production' ||
    (!normalizedName.includes('demo') && !normalizedName.includes('test'))
  ) {
    throw new Error(
      'Refusing demo cleanup: use a non-production MongoDB database whose name contains "demo" or "test".'
    );
  }
}

async function cleanDemoData() {
  assertSafeCleanupTarget(env.NODE_ENV, mongoose.connection.name);

  console.log('================================================================');
  console.log('   OFFERTRUST: CLEANING SYNTHETIC DEMO DATASET                 ');
  console.log('================================================================');

  const demoEmails = [
    'admin@offertrust.demo',
    'tpo@college.edu',
    'admin@cloudmatrix.dev',
    ...DEMO_COMPANIES.map((c) => c.adminEmail),
    ...DEMO_HRS.map((h) => h.email),
    ...DEMO_CANDIDATES.map((c) => c.email),
  ];

  const demoDomains = ['cloudmatrix.dev', ...DEMO_COMPANIES.map((c) => c.officialDomain)];

  const demoOfferFilter = {
    $or: [{ candidateEmail: { $in: demoEmails } }, { officialDomain: { $in: demoDomains } }],
  };
  const demoOffers = await Offer.find(demoOfferFilter).select('offerId').lean();
  const demoOfferIds = demoOffers.map(({ offerId }) => offerId);
  console.log(
    `Purging records matching ${demoEmails.length} demo accounts and ${demoDomains.length} domains...`
  );

  await Offer.deleteMany(demoOfferFilter);
  await VerificationReport.deleteMany({ offerId: { $in: demoOfferIds } });
  await ConsentRequest.deleteMany({ candidateEmail: { $in: demoEmails } });
  await FraudReport.deleteMany({
    reportCode: { $in: ['FR-2026-1001', 'FR-2026-1002', 'FR-2026-1003'] },
  });
  await BlacklistEntry.deleteMany({ entryCode: { $in: ['BL-881290', 'BL-881291', 'BL-881292'] } });
  await Appeal.deleteMany({ appealCode: { $in: ['AP-2026-001', 'AP-2026-002'] } });
  await Notification.deleteMany({ recipientEmail: { $in: demoEmails } });
  await HrInvite.deleteMany({ inviteCode: 'OT-INV-DEMO-ACME' });
  await Company.deleteMany({ officialDomain: { $in: demoDomains } });
  await User.deleteMany({ email: { $in: demoEmails } });

  console.log('✓ Synthetic demo records successfully removed.\n');
}

module.exports = {
  assertSafeCleanupTarget,
  cleanDemoData,
};
