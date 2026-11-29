/**
 * Standalone Synthetic Demo Dataset Generator for OfferTrust.
 *
 * SAFETY GUARANTEES:
 * - NEVER executes automatically.
 * - NEVER runs during server startup.
 * - Requires explicit '--confirm' flag to modify the database.
 * - All demo records are tagged and isolated so production records are never touched.
 * - Supports clean unseeding via '--clean --confirm'.
 *
 * Usage:
 *   node server/scripts/seed.js                  # Shows preview & instructions (dry run)
 *   node server/scripts/seed.js --confirm        # Seeds the complete demo dataset
 *   node server/scripts/seed.js --clean --confirm # Removes all synthetic demo data
 */

const bcrypt = require('bcrypt');
const { validateRequiredEnv, env } = require('../config/env');
const { connectDB } = require('../config/db');
const { verifyAuditChainIntegrity } = require('../services/audit.service');
const { DEMO_PASSWORD, DEMO_TAG } = require('./seed/data');
const { printDryRunBanner, printSeedSummary } = require('./seed/helpers');
const { seedAccounts } = require('./seed/accounts');
const { seedOffers } = require('./seed/offers');
const { seedGovernanceAndConsents } = require('./seed/governance');
const { cleanDemoData, assertSafeCleanupTarget } = require('./seed/cleanup');

async function seedDatabase() {
  console.log('================================================================');
  console.log('   OFFERTRUST HACKATHON DEMO DATASET GENERATOR   ');
  console.log('================================================================');
  console.log(`Target Database: ${env.MONGODB_URI.split('@').pop() || 'local'}`);
  console.log(`Demo Tag:        ${DEMO_TAG}`);
  console.log(`Standard Pass:   ${DEMO_PASSWORD}\n`);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const now = new Date();

  const { platformAdmin, companyMap, hrMap, candidateMap } = await seedAccounts(passwordHash, now);
  await seedOffers({ platformAdmin, companyMap, hrMap, candidateMap });
  await seedGovernanceAndConsents({ platformAdmin, hrMap, candidateMap, now });

  console.log('-> Verifying SHA-256 Hash Chain Integrity across seeded logs...');
  const integrity = await verifyAuditChainIntegrity();
  printSeedSummary(integrity);
}

async function main() {
  const args = process.argv.slice(2);
  const isConfirm = args.includes('--confirm');
  const isClean = args.includes('--clean') || args.includes('--reset');

  if (!isConfirm) {
    printDryRunBanner();
    process.exit(0);
  }

  validateRequiredEnv();
  await connectDB();

  try {
    if (isClean) {
      await cleanDemoData();
    } else {
      await seedDatabase();
    }
  } catch (err) {
    console.error('Execution failed:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { seedDatabase, cleanDemoData, assertSafeCleanupTarget };
