const { User } = require('../../models/User');
const { Company } = require('../../models/Company');
const { HrInvite } = require('../../models/HrInvite');
const { appendAuditLog } = require('../../services/audit.service');
const {
  DEMO_COMPANIES,
  PENDING_COMPANY,
  DEMO_HRS,
  DEMO_CANDIDATES,
} = require('./data');

async function seedAccounts(passwordHash, now) {
  console.log('-> Seeding Platform Admin...');
  const platformAdmin = await User.findOneAndUpdate(
    { email: 'admin@offertrust.demo' },
    {
      name: 'OfferTrust Safety Officer',
      email: 'admin@offertrust.demo',
      passwordHash,
      role: 'platform_admin',
      hrApprovalStatus: 'not_applicable',
      profile: { designation: 'Platform Administrator & Trust Lead' },
    },
    { upsert: true, new: true }
  );

  await appendAuditLog({
    actorId: platformAdmin._id,
    actorRole: 'platform_admin',
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: platformAdmin._id.toString(),
    metadata: { demoSeed: true, note: 'Platform Admin initialized' },
  });

  console.log('-> Seeding Companies & Company Admins...');
  const companyMap = new Map();

  for (const c of DEMO_COMPANIES) {
    const adminUser = await User.findOneAndUpdate(
      { email: c.adminEmail },
      {
        name: c.adminName,
        email: c.adminEmail,
        passwordHash,
        role: 'company_admin',
        hrApprovalStatus: 'not_applicable',
        profile: { designation: c.adminDesignation, requestedCompanyName: c.name },
      },
      { upsert: true, new: true }
    );

    const companyDoc = await Company.findOneAndUpdate(
      { officialDomain: c.officialDomain },
      {
        entityCode: c.entityCode,
        name: c.name,
        officialDomain: c.officialDomain,
        website: c.website,
        industry: c.industry,
        headquarters: c.headquarters,
        registrationNumber: c.registrationNumber,
        adminId: adminUser._id,
        adminDomainAligned: true,
        verificationStatus: c.verificationStatus,
        decisionReason: c.decisionReason,
        reviewedBy: platformAdmin._id,
        reviewedAt: now,
        isBlacklisted: false,
      },
      { upsert: true, new: true }
    );

    adminUser.companyId = companyDoc._id;
    await adminUser.save();
    companyMap.set(c.officialDomain, { company: companyDoc, admin: adminUser });

    await appendAuditLog({
      actorId: platformAdmin._id,
      actorRole: 'platform_admin',
      action: 'COMPANY_VERIFIED',
      entityType: 'Company',
      entityId: companyDoc.entityCode,
      companyId: companyDoc._id,
      metadata: { domain: c.officialDomain, name: c.name },
    });
  }

  const pendingAdmin = await User.findOneAndUpdate(
    { email: PENDING_COMPANY.adminEmail },
    {
      name: PENDING_COMPANY.adminName,
      email: PENDING_COMPANY.adminEmail,
      passwordHash,
      role: 'company_admin',
      hrApprovalStatus: 'not_applicable',
      profile: { designation: PENDING_COMPANY.adminDesignation },
    },
    { upsert: true, new: true }
  );

  const pendingCompanyDoc = await Company.findOneAndUpdate(
    { officialDomain: PENDING_COMPANY.officialDomain },
    {
      entityCode: PENDING_COMPANY.entityCode,
      name: PENDING_COMPANY.name,
      officialDomain: PENDING_COMPANY.officialDomain,
      website: PENDING_COMPANY.website,
      industry: PENDING_COMPANY.industry,
      headquarters: PENDING_COMPANY.headquarters,
      registrationNumber: PENDING_COMPANY.registrationNumber,
      adminId: pendingAdmin._id,
      adminDomainAligned: true,
      verificationStatus: 'pending',
      decisionReason: '',
      isBlacklisted: false,
    },
    { upsert: true, new: true }
  );
  pendingAdmin.companyId = pendingCompanyDoc._id;
  await pendingAdmin.save();

  console.log('-> Seeding HR Accounts & Invites...');
  const hrMap = new Map();

  for (const hr of DEMO_HRS) {
    const companyEntry = companyMap.get(hr.companyDomain);
    const company = companyEntry.company;

    const hrUser = await User.findOneAndUpdate(
      { email: hr.email },
      {
        name: hr.name,
        email: hr.email,
        passwordHash,
        role: 'hr',
        companyId: company._id,
        hrApprovalStatus: hr.status,
        profile: {
          designation: hr.designation,
          requestedCompanyName: company.name,
        },
      },
      { upsert: true, new: true }
    );

    hrMap.set(hr.email, { user: hrUser, company });

    if (hr.status === 'approved') {
      await appendAuditLog({
        actorId: companyEntry.admin._id,
        actorRole: 'company_admin',
        action: 'HR_MEMBER_APPROVED',
        entityType: 'User',
        entityId: hrUser._id.toString(),
        companyId: company._id,
        metadata: { hrEmail: hr.email, role: hr.designation },
      });
    }
  }

  await HrInvite.findOneAndUpdate(
    { inviteCode: 'OT-INV-DEMO-ACME' },
    {
      inviteCode: 'OT-INV-DEMO-ACME',
      companyId: companyMap.get('acmesystems.io').company._id,
      email: 'recruiter.candidate@acmesystems.io',
      designation: 'Campus Hiring Lead',
      createdBy: companyMap.get('acmesystems.io').admin._id,
      status: 'pending',
      expiresAt: new Date(Date.now() + 14 * 86400000),
    },
    { upsert: true }
  );

  console.log('-> Seeding Candidates...');
  const candidateMap = new Map();
  for (const cand of DEMO_CANDIDATES) {
    const candidateDoc = await User.findOneAndUpdate(
      { email: cand.email },
      {
        name: cand.name,
        email: cand.email,
        emailVerified: true,
        passwordHash,
        role: 'candidate',
        hrApprovalStatus: 'not_applicable',
        profile: {
          collegeName: cand.college,
          branch: cand.branch,
          rollNumber: cand.roll,
          graduationYear: cand.gradYear,
        },
      },
      { upsert: true, new: true }
    );
    candidateMap.set(cand.email, candidateDoc);
  }

  console.log('-> Seeding Placement Coordinator...');
  await User.findOneAndUpdate(
    { email: 'tpo@college.edu' },
    {
      name: 'Dr. Meera Iyer',
      email: 'tpo@college.edu',
      passwordHash,
      role: 'placement_coordinator',
      hrApprovalStatus: 'not_applicable',
      profile: {
        collegeName: 'National Institute of Engineering',
        department: 'Training & Placement Directorate',
        designation: 'Head of Placement & Corporate Relations',
      },
    },
    { upsert: true, new: true }
  );

  return { platformAdmin, companyMap, hrMap, candidateMap };
}

module.exports = { seedAccounts };
