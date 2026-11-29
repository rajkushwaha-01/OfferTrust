const { DEMO_TAG } = require('./data');

function makeSyntheticPdfBuffer(offerId, companyName, role, candidateEmail) {
  const content = `%PDF-1.4\n%OFFERTRUST_SYNTHETIC_DOCUMENT\nOfferID: ${offerId}\nCompany: ${companyName}\nRole: ${role}\nCandidate: ${candidateEmail}\nTag: ${DEMO_TAG}\n%%EOF`;
  return Buffer.from(content, 'utf8');
}

function printDryRunBanner() {
  console.log(`
================================================================
   OFFERTRUST DEMO DATASET GENERATOR — SAFETY LOCK
================================================================
This script generates a comprehensive synthetic dataset for hackathon
evaluation and demonstration purposes.

SAFETY GUARANTEE:
- Will NOT execute automatically or during server startup.
- Requires explicit '--confirm' flag to safeguard existing data.

AVAILABLE COMMANDS:
1. Seed Complete Demo Dataset:
   node server/scripts/seed.js --confirm

2. Clean / Purge Demo Dataset (Leaves all real user data intact):
   node server/scripts/seed.js --clean --confirm

DEMO ACCOUNTS TO BE CONFIGURED:
- Platform Admin:        admin@offertrust.demo
- Company Admins:         founder@acmesystems.io, admin@nexacloud.io, admin@apexfin.com, etc.
- HR Recruiters:          hr@acmesystems.io, hr@nexacloud.io, hr@apexfin.com, etc.
- Candidates:             aarav.sharma@college.edu, diya.patel@college.edu (15 total)
- Placement Coordinator:  tpo@college.edu (Dr. Meera Iyer)
- Universal Password:     DemoPass@2026
================================================================
`);
}

function printSeedSummary(integrity) {
  console.log('----------------------------------------------------------------');
  console.log('                 SEEDING SUMMARY & METRICS                     ');
  console.log('----------------------------------------------------------------');
  console.log('✓ Platform Admin:         1 account');
  console.log('✓ Companies:              5 verified, 1 pending');
  console.log('✓ Company Admins:         6 accounts');
  console.log('✓ HR Recruiter Accounts:  8 accounts (7 approved, 1 pending)');
  console.log('✓ Candidates:             15 accounts across CSE, IT, ECE');
  console.log('✓ Placement Coordinator:  1 account (Dr. Meera Iyer, TPO)');
  console.log('✓ Official Offers:        26 verified issued offers (PDFs + QRs)');
  console.log('✓ Suspicious Uploads:     5 forensic fraud scenarios');
  console.log('✓ Duplicate Scenarios:    3 collision test scenarios');
  console.log('✓ Pending Uploads:        5 offers awaiting review');
  console.log('✓ Consent Requests:       5 scenarios (pending, approved, denied, revoked, expired)');
  console.log('✓ Fraud Reports:          3 reports (pending, investigating, confirmed)');
  console.log('✓ Blacklist Entries:      3 entries (2 active, 1 revoked)');
  console.log('✓ Appeals:                2 appeals (1 approved, 1 rejected)');
  console.log(`✓ Cryptographic Audit:    ${integrity.totalRecords} records verified (Valid: ${integrity.valid})`);
  console.log('----------------------------------------------------------------\n');
}

module.exports = {
  makeSyntheticPdfBuffer,
  printDryRunBanner,
  printSeedSummary,
};
