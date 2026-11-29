const { Offer } = require('../../models/Offer');
const { ConsentRequest } = require('../../models/ConsentRequest');
const { FraudReport } = require('../../models/FraudReport');
const { BlacklistEntry } = require('../../models/BlacklistEntry');
const { Appeal } = require('../../models/Appeal');

async function seedGovernanceAndConsents({ platformAdmin, hrMap, candidateMap, now }) {
  // -------------------------------------------------------------------------
  // J. Consent Management Scenarios (5 Requests)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Consent Engine Scenarios...');
  const aaravOffer = await Offer.findOne({ offerId: 'OT-2026-104821' });
  const diyaOffer = await Offer.findOne({ offerId: 'OT-2026-104822' });
  const rohitOffer = await Offer.findOne({ offerId: 'OT-2026-104823' });

  const nexaHr = hrMap.get('hr@nexacloud.io').user;
  const apexHr = hrMap.get('hr@apexfin.com').user;
  const bioHr = hrMap.get('hr@biogenix.health').user;

  // 1. Pending Request (NexaCloud HR asking Aarav Sharma for CTC & Fixed Salary)
  if (aaravOffer && nexaHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: aaravOffer.offerId, requesterHrId: nexaHr._id },
      {
        offerId: aaravOffer.offerId,
        offerObjectId: aaravOffer._id,
        candidateId: aaravOffer.candidateId,
        candidateEmail: aaravOffer.candidateEmail,
        requesterHrId: nexaHr._id,
        requesterHrName: nexaHr.name,
        requesterHrEmail: nexaHr.email,
        requesterCompanyId: nexaHr.companyId,
        requesterCompanyName: 'NexaCloud Technologies',
        purpose: 'Competing offer salary benchmark for SRE hiring package alignment.',
        requestedFields: ['companyName', 'jobRole', 'ctc', 'fixedSalary', 'verificationStatus'],
        status: 'pending',
        expiresAt: new Date(Date.now() + 14 * 86400000),
      },
      { upsert: true }
    );
  }

  // 2. Approved Request with CTC Masked (Apex HR requesting Diya Patel, Diya approved role & status only)
  if (diyaOffer && apexHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: diyaOffer.offerId, requesterHrId: apexHr._id },
      {
        offerId: diyaOffer.offerId,
        offerObjectId: diyaOffer._id,
        candidateId: diyaOffer.candidateId,
        candidateEmail: diyaOffer.candidateEmail,
        requesterHrId: apexHr._id,
        requesterHrName: apexHr.name,
        requesterHrEmail: apexHr.email,
        requesterCompanyId: apexHr.companyId,
        requesterCompanyName: 'Apex Financial Technologies',
        purpose: 'Background verification for campus engineering candidate.',
        requestedFields: ['companyName', 'jobRole', 'ctc', 'verificationStatus'],
        approvedFields: ['companyName', 'jobRole', 'verificationStatus'],
        status: 'approved',
        expiresAt: new Date(Date.now() + 10 * 86400000),
        decidedAt: new Date(),
        decisionNote: 'Approved role and authenticity verification only. Compensation kept private.',
      },
      { upsert: true }
    );
  }

  // 3. Denied Request (BioGenix HR requested Rohit Verma, candidate denied)
  if (rohitOffer && bioHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: rohitOffer.offerId, requesterHrId: bioHr._id },
      {
        offerId: rohitOffer.offerId,
        offerObjectId: rohitOffer._id,
        candidateId: rohitOffer.candidateId,
        candidateEmail: rohitOffer.candidateEmail,
        requesterHrId: bioHr._id,
        requesterHrName: bioHr.name,
        requesterHrEmail: bioHr.email,
        requesterCompanyId: bioHr.companyId,
        requesterCompanyName: 'BioGenix Health Solutions',
        purpose: 'Cross-industry compensation data request.',
        requestedFields: ['ctc', 'fixedSalary', 'variableSalary'],
        approvedFields: [],
        status: 'denied',
        expiresAt: new Date(Date.now() + 14 * 86400000),
        decidedAt: new Date(),
        decisionNote: 'Candidate elected not to share compensation details.',
      },
      { upsert: true }
    );
  }

  // 4. Revoked Request (Previously approved, then revoked by candidate)
  if (aaravOffer && apexHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: aaravOffer.offerId, requesterHrId: apexHr._id },
      {
        offerId: aaravOffer.offerId,
        offerObjectId: aaravOffer._id,
        candidateId: aaravOffer.candidateId,
        candidateEmail: aaravOffer.candidateEmail,
        requesterHrId: apexHr._id,
        requesterHrName: apexHr.name,
        requesterHrEmail: apexHr.email,
        requesterCompanyId: apexHr.companyId,
        requesterCompanyName: 'Apex Financial Technologies',
        purpose: 'Talent evaluation.',
        requestedFields: ['companyName', 'jobRole'],
        approvedFields: ['companyName', 'jobRole'],
        status: 'revoked',
        expiresAt: new Date(Date.now() + 7 * 86400000),
        decidedAt: new Date(Date.now() - 3 * 86400000),
        revokedAt: new Date(),
        decisionNote: 'Access granted during interview, revoked post offer finalization.',
      },
      { upsert: true }
    );
  }

  // 5. Expired Request (Time-bound auto-expiration)
  if (diyaOffer && nexaHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: diyaOffer.offerId, requesterHrId: nexaHr._id },
      {
        offerId: diyaOffer.offerId,
        offerObjectId: diyaOffer._id,
        candidateId: diyaOffer.candidateId,
        candidateEmail: diyaOffer.candidateEmail,
        requesterHrId: nexaHr._id,
        requesterHrName: nexaHr.name,
        requesterHrEmail: nexaHr.email,
        requesterCompanyId: nexaHr.companyId,
        requesterCompanyName: 'NexaCloud Technologies',
        purpose: 'Hiring audit window.',
        requestedFields: ['companyName', 'jobRole'],
        approvedFields: ['companyName', 'jobRole'],
        status: 'expired',
        expiresAt: new Date(Date.now() - 2 * 86400000),
        decidedAt: new Date(Date.now() - 16 * 86400000),
      },
      { upsert: true }
    );
  }

  // -------------------------------------------------------------------------
  // K. Governance: Fraud Reports, Blacklist & Appeals
  // -------------------------------------------------------------------------
  console.log('-> Seeding Governance: Fraud Reports, Blacklist & Appeals...');
  const aarav = candidateMap.get('aarav.sharma@college.edu');

  // Fraud Reports (1 pending, 1 investigating, 1 confirmed)
  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1001' },
    {
      reportCode: 'FR-2026-1001',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'domain',
      targetIdentifier: 'quickhire-scams.com',
      category: 'registration_fee_demand',
      description: 'Demanded Rs. 5000 registration fee for a fake engineering internship.',
      status: 'confirmed_fraud',
      decisionReason: 'Confirmed deposit scam. Domain blacklisted.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1002' },
    {
      reportCode: 'FR-2026-1002',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'recruiter',
      targetIdentifier: 'recruitment.apexfin@gmail.com',
      category: 'impersonation',
      description: 'Used free Gmail account claiming to represent Apex Financial.',
      status: 'investigating',
      reviewedBy: platformAdmin._id,
    },
    { upsert: true }
  );

  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1003' },
    {
      reportCode: 'FR-2026-1003',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'offer',
      targetIdentifier: 'OT-SCAM-99120',
      category: 'forged_offer',
      description: 'Offer letter with blurred logos and missing registration info.',
      status: 'pending',
    },
    { upsert: true }
  );

  // Blacklist Entries (2 active, 1 revoked)
  await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881290' },
    {
      entryCode: 'BL-881290',
      entityType: 'domain',
      entityValue: 'quickhire-scams.com',
      reason: 'Confirmed recruitment fee advance-fee fraud ring.',
      status: 'active',
      createdBy: platformAdmin._id,
    },
    { upsert: true, new: true }
  );

  const blEntry2 = await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881291' },
    {
      entryCode: 'BL-881291',
      entityType: 'email',
      entityValue: 'scam-recruiter@gmail.com',
      reason: 'Impersonating tier-1 IT firms to collect security deposits.',
      status: 'active',
      createdBy: platformAdmin._id,
    },
    { upsert: true, new: true }
  );

  const blEntry3 = await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881292' },
    {
      entryCode: 'BL-881292',
      entityType: 'company',
      entityValue: 'Fintech Innovations Ltd',
      reason: 'Misrepresented corporate entity identity.',
      status: 'revoked',
      createdBy: platformAdmin._id,
      revokedBy: platformAdmin._id,
      revokedReason: 'Corporate entity proved legitimate MCA registration and domain ownership.',
      revokedAt: now,
    },
    { upsert: true, new: true }
  );

  // Appeals (1 pending, 1 approved)
  await Appeal.findOneAndUpdate(
    { appealCode: 'AP-2026-001' },
    {
      appealCode: 'AP-2026-001',
      appellantId: platformAdmin._id,
      appellantRole: 'candidate',
      appellantEmail: 'appeals.desk@apexfin.com',
      blacklistEntryId: blEntry2._id,
      targetIdentifier: 'scam-recruiter@gmail.com',
      reason: 'Contesting email association with former external recruiter.',
      status: 'rejected',
      decisionReason: 'Email has been confirmed as unauthorized actor. Appeal rejected.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

  await Appeal.findOneAndUpdate(
    { appealCode: 'AP-2026-002' },
    {
      appealCode: 'AP-2026-002',
      appellantId: platformAdmin._id,
      appellantRole: 'company_admin',
      appellantEmail: 'founder@fintechinnovations.io',
      blacklistEntryId: blEntry3._id,
      targetIdentifier: 'Fintech Innovations Ltd',
      reason: 'Provided verified GST and Certificate of Incorporation.',
      status: 'approved',
      decisionReason: 'Incorporation verified. Blacklist entry revoked.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

}

module.exports = { seedGovernanceAndConsents };
