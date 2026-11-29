/**
 * Standalone manual demo seed script for OfferTrust.
 * NEVER imported or executed automatically by the server.
 * Run manually from server/: node scripts/seed.js
 */
const bcrypt = require('bcrypt');
const { validateRequiredEnv } = require('../config/env');
const { connectDB } = require('../config/db');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { generateOfficialOfferPdf } = require('../services/pdf.service');
const { appendAuditLog } = require('../services/audit.service');
const { createNotification } = require('../services/notification.service');

async function runSeed() {
  validateRequiredEnv();
  await connectDB();

  const passwordHash = await bcrypt.hash('DemoPass@2026', 12);

  const platformAdmin = await User.findOneAndUpdate(
    { email: 'admin@offertrust.demo' },
    {
      name: 'OfferTrust Platform Admin',
      email: 'admin@offertrust.demo',
      passwordHash,
      role: 'platform_admin',
      hrApprovalStatus: 'not_applicable',
    },
    { upsert: true, new: true }
  );

  const companyAdmin = await User.findOneAndUpdate(
    { email: 'founder@acmesystems.io' },
    {
      name: 'Priya Nair',
      email: 'founder@acmesystems.io',
      passwordHash,
      role: 'company_admin',
      profile: { designation: 'VP People Operations' },
    },
    { upsert: true, new: true }
  );

  const company = await Company.findOneAndUpdate(
    { officialDomain: 'acmesystems.io' },
    {
      entityCode: 'ENT-104820',
      name: 'Acme Systems Pvt Ltd',
      officialDomain: 'acmesystems.io',
      website: 'https://acmesystems.io',
      industry: 'Enterprise Software',
      headquarters: 'Bengaluru, India',
      registrationNumber: 'CIN-U72900KA2021PTC104820',
      adminId: companyAdmin._id,
      adminDomainAligned: true,
      verificationStatus: 'verified',
      decisionReason: 'Verified corporate entity for demo',
      reviewedBy: platformAdmin._id,
      reviewedAt: new Date(),
    },
    { upsert: true, new: true }
  );

  companyAdmin.companyId = company._id;
  await companyAdmin.save();

  const hrUser = await User.findOneAndUpdate(
    { email: 'hr@acmesystems.io' },
    {
      name: 'Rohan Kulkarni',
      email: 'hr@acmesystems.io',
      passwordHash,
      role: 'hr',
      companyId: company._id,
      hrApprovalStatus: 'approved',
      profile: { designation: 'Talent Acquisition Lead' },
    },
    { upsert: true, new: true }
  );

  const candidate = await User.findOneAndUpdate(
    { email: 'aarav.sharma@college.edu' },
    {
      name: 'Aarav Sharma',
      email: 'aarav.sharma@college.edu',
      passwordHash,
      role: 'candidate',
      profile: {
        collegeName: 'National Institute of Engineering',
        branch: 'CSE',
        rollNumber: 'CS2026-014',
        graduationYear: 2026,
      },
    },
    { upsert: true, new: true }
  );

  await User.findOneAndUpdate(
    { email: 'tpo@college.edu' },
    {
      name: 'Dr. Meera Iyer',
      email: 'tpo@college.edu',
      passwordHash,
      role: 'placement_coordinator',
      profile: {
        collegeName: 'National Institute of Engineering',
        department: 'Training & Placement Cell',
      },
    },
    { upsert: true, new: true }
  );

  const existingOffer = await Offer.findOne({ offerId: 'OT-2026-849201' });
  if (!existingOffer) {
    const issueDate = new Date();
    const joiningDate = new Date(Date.now() + 45 * 86400000);
    const expiryDate = new Date(Date.now() + 14 * 86400000);
    const qrPayloadUrl = `${(process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/+$/, '')}/verify/OT-2026-849201`;

    const docMeta = await generateOfficialOfferPdf({
      offerId: 'OT-2026-849201',
      companyName: company.name,
      officialDomain: company.officialDomain,
      candidateName: candidate.name,
      candidateEmail: candidate.email,
      jobRole: 'Software Engineer',
      location: 'Bengaluru, India',
      currency: 'INR',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate,
      expiryDate,
      issueDate,
      issuerName: hrUser.name,
      issuerEmail: hrUser.email,
      qrPayloadUrl,
    });

    await Offer.create({
      offerId: 'OT-2026-849201',
      source: 'issued',
      companyId: company._id,
      companyName: company.name,
      officialDomain: company.officialDomain,
      issuedBy: hrUser._id,
      issuerName: hrUser.name,
      issuerEmail: hrUser.email,
      candidateId: candidate._id,
      candidateEmail: candidate.email,
      candidateName: candidate.name,
      jobRole: 'Software Engineer',
      location: 'Bengaluru, India',
      currency: 'INR',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate,
      expiryDate,
      issueDate,
      status: 'Offered',
      statusHistory: [
        {
          status: 'Offered',
          changedBy: hrUser._id,
          changedByRole: 'hr',
          reason: 'Demo offer seeded',
          changedAt: issueDate,
        },
      ],
      verificationStatus: 'Verified',
      document: docMeta,
      qrPayloadUrl,
    });

    await createNotification({
      recipientId: candidate._id,
      recipientEmail: candidate.email,
      type: 'offer_issued',
      title: `New official offer from ${company.name}`,
      message: `Official offer OT-2026-849201 for Software Engineer is ready.`,
      entityType: 'Offer',
      entityId: 'OT-2026-849201',
    });

    await appendAuditLog({
      actorId: hrUser._id,
      actorRole: 'hr',
      action: 'OFFER_ISSUED',
      entityType: 'Offer',
      entityId: 'OT-2026-849201',
      companyId: company._id,
      metadata: { sha256Hash: docMeta.sha256Hash, seeded: true },
    });
  }

  console.log('Seed completed. Demo password for all accounts: DemoPass@2026');
  console.log('Accounts:');
  console.log(' - Platform Admin:        admin@offertrust.demo');
  console.log(' - Company Admin:         founder@acmesystems.io');
  console.log(' - HR Recruiter:          hr@acmesystems.io');
  console.log(' - Candidate:             aarav.sharma@college.edu');
  console.log(' - Placement Coordinator: tpo@college.edu');
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
