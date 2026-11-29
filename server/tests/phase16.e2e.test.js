process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_for_phase16_e2e_suite_32chars!!';
process.env.GEMINI_API_KEY = '';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcrypt');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { Offer } = require('../models/Offer');
const { VerificationReport } = require('../models/VerificationReport');
const { ConsentRequest } = require('../models/ConsentRequest');
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');
const { Appeal } = require('../models/Appeal');
const { Notification } = require('../models/Notification');
const { AuditLog } = require('../models/AuditLog');
const { OFFER_DOCS_DIR } = require('../config/upload');
const { uploadAndVerifyOffer } = require('../services/verification.service');

let mongod;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  if (!fs.existsSync(OFFER_DOCS_DIR)) {
    fs.mkdirSync(OFFER_DOCS_DIR, { recursive: true });
  }
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('Phase 16 E2E: Full lifecycle of recruitment offer, verification, consent, governance, and audit trail', async () => {
  try {
  // -------------------------------------------------------------------------
  // 1. SETUP ACTORS: Platform Admin
  // -------------------------------------------------------------------------
  const rootPassword = 'RootPass@2026';
  const rootHash = await bcrypt.hash(rootPassword, 10);
  await User.create({
    name: 'Platform Root Admin',
    email: 'root@offertrust.demo',
    passwordHash: rootHash,
    role: 'platform_admin',
    emailVerified: true,
  });

  const platformAdminAgent = request.agent(app);
  await platformAdminAgent
    .post('/api/auth/login')
    .send({ email: 'root@offertrust.demo', password: rootPassword })
    .expect(200);

  // -------------------------------------------------------------------------
  // 2. COMPANY REGISTRATION & ADMIN APPROVAL; HR ONBOARDING & APPROVAL
  // -------------------------------------------------------------------------
  // Company Admin registers Acme Corp
  const companyAdminAgent = request.agent(app);
  await companyAdminAgent
    .post('/api/auth/register')
    .send({
      name: 'Acme Admin',
      email: 'admin@acmesystems.io',
      password: 'Password123!',
      role: 'company_admin',
    })
    .expect(201);

  const compRegRes = await companyAdminAgent
    .post('/api/companies/register')
    .field('name', 'Acme Systems')
    .field('officialDomain', 'acmesystems.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 official cert doc'), {
      filename: 'cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);

  const companyId = compRegRes.body.data.company._id;
  assert.equal(compRegRes.body.data.company.verificationStatus, 'pending');

  // Platform admin approves the company
  const compReviewRes = await platformAdminAgent
    .patch(`/api/companies/${companyId}/review`)
    .send({ status: 'verified', decisionReason: 'Corporate entity docs verified' })
    .expect(200);
  assert.equal(compReviewRes.body.data.company.verificationStatus, 'verified');

  // HR Recruiter registers and requests link to Acme Systems
  const hrAgent = request.agent(app);
  const hrRegRes = await hrAgent
    .post('/api/auth/register')
    .send({
      name: 'Sarah HR',
      email: 'sarah.hr@acmesystems.io',
      password: 'Password123!',
      role: 'hr',
    })
    .expect(201);
  const hrUserId = hrRegRes.body.data.user._id;

  await hrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId })
    .expect(200);

  // Company Admin approves HR
  const hrReviewRes = await companyAdminAgent
    .patch(`/api/companies/hr/${hrUserId}/review`)
    .send({ status: 'approved' })
    .expect(200);
  assert.equal(hrReviewRes.body.data.hrUser.hrApprovalStatus, 'approved');

  // -------------------------------------------------------------------------
  // 3. HR ISSUES OFFICIAL OFFER (Unique Offer ID, Hash stored, Status Verified)
  // -------------------------------------------------------------------------
  // Candidate registers and email is verified
  const candidateAgent = request.agent(app);
  const candRegRes = await candidateAgent
    .post('/api/auth/register')
    .send({
      name: 'Aarav Sharma',
      email: 'aarav.sharma@college.edu',
      password: 'Password123!',
      role: 'candidate',
      collegeName: 'National Tech Institute',
      branch: 'CSE',
      graduationYear: 2026,
    })
    .expect(201);
  const candidateId = candRegRes.body.data.user._id;

  // Mark candidate emailVerified: true for official access and consent ownership
  await User.findByIdAndUpdate(candidateId, { emailVerified: true });

  const issueRes = await hrAgent
    .post('/api/offers/issue')
    .send({
      candidateEmail: 'aarav.sharma@college.edu',
      candidateName: 'Aarav Sharma',
      jobRole: 'Software Engineer',
      location: 'Bengaluru',
      currency: 'INR',
      ctc: 1800000,
      fixedSalary: 1500000,
      variableSalary: 300000,
      joiningDate: new Date(Date.now() + 60 * 86400000).toISOString(),
      expiryDate: new Date(Date.now() + 14 * 86400000).toISOString(),
    })
    .expect(201);

  const issuedOffer = issueRes.body.data.offer;
  assert.ok(issuedOffer.offerId && issuedOffer.offerId.startsWith('OT-'));
  assert.equal(issuedOffer.verificationStatus, 'Verified');
  assert.equal(issuedOffer.source, 'issued');
  assert.ok(issuedOffer.document.sha256Hash);
  assert.equal(issuedOffer.document.sha256Hash.length, 64);
  assert.ok(issuedOffer.qrPayloadUrl && issuedOffer.qrPayloadUrl.includes(issuedOffer.offerId));

  // -------------------------------------------------------------------------
  // 4. PUBLIC VERIFY RETURNS GENUINE STATUS & NO CANDIDATE NAME OR SALARY
  // -------------------------------------------------------------------------
  const publicVerifyRes = await request(app)
    .get(`/api/public/verify/${issuedOffer.offerId}`)
    .expect(200);

  assert.equal(publicVerifyRes.body.success, true);
  assert.equal(publicVerifyRes.body.data.result, 'Genuine');
  assert.equal(publicVerifyRes.body.data.issuingCompany, 'Acme Systems');
  assert.equal(publicVerifyRes.body.data.verificationStatus, 'Verified');

  const publicPayloadStr = JSON.stringify(publicVerifyRes.body);
  assert.equal(publicPayloadStr.includes('Aarav'), false);
  assert.equal(publicPayloadStr.includes('Sharma'), false);
  assert.equal(publicPayloadStr.includes('aarav.sharma@college.edu'), false);
  assert.equal(publicPayloadStr.includes('1800000'), false);
  assert.equal(publicPayloadStr.includes('1500000'), false);

  // Public hash check: Genuine match vs tampered hash
  const hashMatchRes = await request(app)
    .post(`/api/public/verify/${issuedOffer.offerId}/hash`)
    .send({ sha256Hash: issuedOffer.document.sha256Hash })
    .expect(200);
  assert.equal(hashMatchRes.body.data.hashMatch, true);

  const hashMismatchRes = await request(app)
    .post(`/api/public/verify/${issuedOffer.offerId}/hash`)
    .send({ sha256Hash: '0'.repeat(64) })
    .expect(200);
  assert.equal(hashMismatchRes.body.data.hashMatch, false);

  // -------------------------------------------------------------------------
  // 5. CANDIDATE UPLOADS DUPLICATE / EDITED LETTER -> DUPLICATE FLAGGED & TAMPERED HASH NOT VERIFIED
  // -------------------------------------------------------------------------
  const duplicatePdfFile = `dup-letter-${Date.now()}.pdf`;
  const duplicatePdfPath = path.join(OFFER_DOCS_DIR, duplicatePdfFile);
  fs.writeFileSync(duplicatePdfPath, Buffer.from('%PDF-1.4 official issued letter payload copy'));
  const duplicateHash = crypto.createHash('sha256').update(fs.readFileSync(duplicatePdfPath)).digest('hex');

  // Link issued offer to the same hash for duplication check
  await Offer.findByIdAndUpdate(issuedOffer._id, { 'document.sha256Hash': duplicateHash });

  const duplicateMockGemini = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            companyName: 'Acme Systems',
            jobRole: 'Software Engineer',
            ctc: 1800000,
            fixedSalary: 1500000,
            variableSalary: 300000,
            joiningDate: '2026-07-01',
            location: 'Bengaluru',
            hrName: 'Sarah HR',
            hrEmail: 'sarah.hr@acmesystems.io',
            offerId: issuedOffer.offerId,
            signatory: 'Acme HR Director',
            paymentOrDepositDemands: false,
            paymentDemandDetails: '',
            urgencyLanguageDetected: false,
            formattingAnomaliesDetected: false,
            missingCompanyInfo: false,
            promptInjectionDetected: false,
            aiFraudIndicators: [],
            summary: 'Duplicate of official offer',
          }),
        };
      },
    },
  };

  const candidateTwoAgent = request.agent(app);
  const candTwoReg = await candidateTwoAgent
    .post('/api/auth/register')
    .send({
      name: 'Rohan Gupta',
      email: 'rohan.gupta@college.edu',
      password: 'Password123!',
      role: 'candidate',
    })
    .expect(201);
  const candidateTwoId = candTwoReg.body.data.user._id;

  const uploadDupRes = await uploadAndVerifyOffer(
    { _id: candidateTwoId, email: 'rohan.gupta@college.edu', role: 'candidate', name: 'Rohan Gupta' },
    {
      filename: duplicatePdfFile,
      path: duplicatePdfPath,
      originalname: duplicatePdfFile,
      mimetype: 'application/pdf',
      size: 512,
    },
    {
      claimedCompany: 'Acme Systems',
      claimedOfferId: issuedOffer.offerId,
      geminiClient: duplicateMockGemini,
    }
  );

  const hashMatchDup = uploadDupRes.report.duplicates.find((d) => d.matchType === 'exact_hash');
  assert.ok(hashMatchDup);
  assert.ok(uploadDupRes.report.signals.some((s) => s.code === 'DUPLICATE_COLLISION'));

  // Tampered letter upload (modified content/hash)
  const tamperedPdfFile = `tampered-letter-${Date.now()}.pdf`;
  const tamperedPdfPath = path.join(OFFER_DOCS_DIR, tamperedPdfFile);
  fs.writeFileSync(tamperedPdfPath, Buffer.from('%PDF-1.4 altered content forged numbers'));

  const tamperedMockGemini = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            companyName: 'Acme Systems',
            jobRole: 'Software Engineer',
            ctc: 4500000, // Inflated CTC
            fixedSalary: 4000000,
            variableSalary: 500000,
            joiningDate: '2026-07-01',
            location: 'Bengaluru',
            hrName: 'Sarah HR',
            hrEmail: 'sarah.hr@acmesystems.io',
            offerId: issuedOffer.offerId,
            signatory: 'Acme HR Director',
            paymentOrDepositDemands: false,
            paymentDemandDetails: '',
            urgencyLanguageDetected: false,
            formattingAnomaliesDetected: true,
            missingCompanyInfo: false,
            promptInjectionDetected: false,
            aiFraudIndicators: ['Compensation mismatch with official registry'],
            summary: 'Tampered offer claiming official ID with altered compensation',
          }),
        };
      },
    },
  };

  const uploadTamperedRes = await uploadAndVerifyOffer(
    { _id: candidateTwoId, email: 'rohan.gupta@college.edu', role: 'candidate', name: 'Rohan Gupta' },
    {
      filename: tamperedPdfFile,
      path: tamperedPdfPath,
      originalname: tamperedPdfFile,
      mimetype: 'application/pdf',
      size: 600,
    },
    {
      claimedCompany: 'Acme Systems',
      claimedOfferId: issuedOffer.offerId,
      geminiClient: tamperedMockGemini,
    }
  );

  // Tampered upload MUST NOT be Verified
  assert.notEqual(uploadTamperedRes.offer.verificationStatus, 'Verified');
  assert.ok(uploadTamperedRes.report.signals.some((s) => s.code === 'HASH_MISMATCH'));

  // -------------------------------------------------------------------------
  // 6. AI-ONLY EVIDENCE STAYS PENDING VERIFICATION, NEVER VERIFIED
  // -------------------------------------------------------------------------
  const unverifiedPdfFile = `unverified-${Date.now()}.pdf`;
  const unverifiedPdfPath = path.join(OFFER_DOCS_DIR, unverifiedPdfFile);
  fs.writeFileSync(unverifiedPdfPath, Buffer.from('%PDF-1.4 unverified candidate offer from external company'));

  const cleanExternalGemini = {
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            companyName: 'External Tech Corp', // Unregistered company
            jobRole: 'Frontend Developer',
            ctc: 1200000,
            fixedSalary: 1000000,
            variableSalary: 200000,
            joiningDate: '2026-09-01',
            location: 'Remote',
            hrName: 'External HR',
            hrEmail: 'recruiting@externaltech.com',
            offerId: 'EXT-998877',
            signatory: 'CEO',
            paymentOrDepositDemands: false,
            paymentDemandDetails: '',
            urgencyLanguageDetected: false,
            formattingAnomaliesDetected: false,
            missingCompanyInfo: false,
            promptInjectionDetected: false,
            aiFraudIndicators: [],
            summary: 'Clean candidate upload with no official portal match',
          }),
        };
      },
    },
  };

  const uploadAiOnlyRes = await uploadAndVerifyOffer(
    { _id: candidateId, email: 'aarav.sharma@college.edu', role: 'candidate', name: 'Aarav Sharma' },
    {
      filename: unverifiedPdfFile,
      path: unverifiedPdfPath,
      originalname: unverifiedPdfFile,
      mimetype: 'application/pdf',
      size: 512,
    },
    {
      claimedCompany: 'External Tech Corp',
      claimedOfferId: 'EXT-998877',
      geminiClient: cleanExternalGemini,
    }
  );

  // CRITICAL: AI extraction alone MUST NOT mark offer as 'Verified'
  assert.equal(uploadAiOnlyRes.offer.verificationStatus, 'Pending Verification');
  assert.notEqual(uploadAiOnlyRes.offer.verificationStatus, 'Verified');

  // -------------------------------------------------------------------------
  // 7. ANOTHER HR REQUESTS ACCESS -> CANDIDATE APPROVES ONLY SOME FIELDS -> HR RESPONSE CONTAINS ONLY THOSE
  // -------------------------------------------------------------------------
  // Register second company (NexaCloud) and HR (Marcus)
  const nexaAdminAgent = request.agent(app);
  await nexaAdminAgent
    .post('/api/auth/register')
    .send({
      name: 'Nexa Admin',
      email: 'admin@nexacloud.io',
      password: 'Password123!',
      role: 'company_admin',
    })
    .expect(201);

  const nexaCompRes = await nexaAdminAgent
    .post('/api/companies/register')
    .field('name', 'NexaCloud Technologies')
    .field('officialDomain', 'nexacloud.io')
    .attach('verificationDocument', Buffer.from('%PDF-1.4 nexa cert'), {
      filename: 'nexa-cert.pdf',
      contentType: 'application/pdf',
    })
    .expect(200);
  const nexaCompanyId = nexaCompRes.body.data.company._id;

  await platformAdminAgent
    .patch(`/api/companies/${nexaCompanyId}/review`)
    .send({ status: 'verified', decisionReason: 'NexaCloud corporate cert verified' })
    .expect(200);

  const nexaHrAgent = request.agent(app);
  const nexaHrReg = await nexaHrAgent
    .post('/api/auth/register')
    .send({
      name: 'Marcus HR',
      email: 'marcus.hr@nexacloud.io',
      password: 'Password123!',
      role: 'hr',
    })
    .expect(201);
  const nexaHrUserId = nexaHrReg.body.data.user._id;

  await nexaHrAgent
    .post('/api/companies/hr/request-link')
    .send({ companyId: nexaCompanyId })
    .expect(200);

  await nexaAdminAgent
    .patch(`/api/companies/hr/${nexaHrUserId}/review`)
    .send({ status: 'approved' })
    .expect(200);

  // Marcus HR requests access to Aarav's issued offer
  const requestAccessRes = await nexaHrAgent
    .post('/api/consent/requests')
    .send({
      candidateEmail: 'aarav.sharma@college.edu',
      offerId: issuedOffer.offerId,
      purpose: 'Cross-verification during technical recruitment round',
      requestedFields: ['companyName', 'jobRole', 'ctc', 'joiningDate'],
      expiresInDays: 7,
    })
    .expect(201);
  const consentRequestId = requestAccessRes.body.data.consentRequest._id;

  // Candidate approves ONLY ['companyName', 'jobRole'] and OMITS 'ctc'
  await candidateAgent
    .patch(`/api/consent/requests/${consentRequestId}/decide`)
    .send({
      decision: 'approve',
      approvedFields: ['companyName', 'jobRole'],
    })
    .expect(200);

  // Marcus HR accesses the shared offer data
  const hrAccessedOfferRes = await nexaHrAgent
    .get(`/api/consent/hr/requests/${consentRequestId}/data`)
    .expect(200);

  const sharedData = hrAccessedOfferRes.body.data.offerData;
  assert.equal(sharedData.companyName, 'Acme Systems');
  assert.equal(sharedData.jobRole, 'Software Engineer');
  // Salary / CTC MUST be absent (masked/unpermitted)
  assert.equal(sharedData.ctc, undefined);
  assert.equal(sharedData.fixedSalary, undefined);
  assert.equal(sharedData.variableSalary, undefined);
  assert.ok(hrAccessedOfferRes.body.data.maskedFields.includes('ctc'));

  // -------------------------------------------------------------------------
  // 8. CANDIDATE UPDATES OFFER STATUS; NOTIFICATION CREATED
  // -------------------------------------------------------------------------
  // Candidate updates status of their offer to 'Accepted'
  const updateStatusRes = await candidateAgent
    .patch(`/api/offers/${issuedOffer.offerId}/status`)
    .send({ status: 'Accepted', reason: 'Excited to join the team!' })
    .expect(200);
  assert.equal(updateStatusRes.body.data.offer.status, 'Accepted');

  // Verify that an in-app notification was dispatched to HR
  const hrNotificationsRes = await hrAgent
    .get('/api/notifications')
    .expect(200);
  assert.ok(
    hrNotificationsRes.body.data.notifications.some(
      (n) => n.type === 'offer_status_change' || n.title.includes('Candidate') || n.title.includes('Accepted')
    )
  );

  // -------------------------------------------------------------------------
  // 9. FRAUD REPORT -> ADMIN REVIEW -> BLACKLIST WITH REASON -> APPEAL -> DECISION RECORDED
  // -------------------------------------------------------------------------
  // Candidate reports a scammer entity
  const fraudReportRes = await candidateAgent
    .post('/api/governance/fraud-reports')
    .field('targetType', 'domain')
    .field('targetIdentifier', 'fake-jobs-agency.com')
    .field('category', 'registration_fee_demand')
    .field('description', 'Demanded Rs 10000 refundable security fee before interview dispatch')
    .attach('evidence', Buffer.from('%PDF-1.4 invoice screenshot'), {
      filename: 'evidence.pdf',
      contentType: 'application/pdf',
    })
    .expect(201);
  const report = fraudReportRes.body.data.report;

  // Platform admin reviews fraud report and issues a blacklist entry
  const decisionRes = await platformAdminAgent
    .patch(`/api/governance/fraud-reports/${report._id}/decision`)
    .send({
      status: 'confirmed_fraud',
      decisionReason: 'Verified fake company demanding upfront fees',
      blacklistTarget: true,
    })
    .expect(200);
  assert.equal(decisionRes.body.data.report.status, 'confirmed_fraud');
  assert.ok(decisionRes.body.data.report.blacklistEntryId);

  // Recruiter/Owner of entity submits an appeal against the blacklist
  const appealSubmitRes = await candidateAgent
    .post('/api/governance/appeals')
    .field('targetIdentifier', 'fake-jobs-agency.com')
    .field(
      'reason',
      'We operate legitimate hiring, please re-evaluate documentary proofs.'
    )
    .expect(201);
  const appealId = appealSubmitRes.body.data.appeal._id;

  // Platform Admin reviews appeal and records a rejection decision
  const appealReviewRes = await platformAdminAgent
    .patch(`/api/governance/appeals/${appealId}/decision`)
    .send({
      status: 'rejected',
      decisionReason: 'Evidence of extortion confirmed via payment receipts. Appeal denied.',
    })
    .expect(200);
  assert.equal(appealReviewRes.body.data.appeal.status, 'rejected');

  // -------------------------------------------------------------------------
  // 10. AUDIT CHAIN VERIFIES, AND FAILS AFTER A LOG ENTRY IS TAMPERED
  // -------------------------------------------------------------------------
  // Initial integrity check on audit chain
  const auditValidRes = await platformAdminAgent
    .post('/api/audit/verify')
    .expect(200);
  assert.equal(auditValidRes.body.data.integrity.valid, true);
  assert.ok(auditValidRes.body.data.integrity.totalRecords >= 5);

  // Directly tamper an audit log in MongoDB
  const targetLog = await AuditLog.findOne({ sequence: 2 });
  if (targetLog) {
    await AuditLog.updateOne({ sequence: 2 }, { $set: { action: 'UNAUTHORIZED_TAMPERED_ACTION' } });
    const auditTamperedRes = await platformAdminAgent
      .post('/api/audit/verify')
      .expect(200);
    assert.equal(auditTamperedRes.body.data.integrity.valid, false);
    assert.equal(auditTamperedRes.body.data.integrity.brokenAtSequence, 2);
  }

  // -------------------------------------------------------------------------
  // 11. TRANSPARENCY / ANALYTICS ENDPOINTS NEVER RETURN INDIVIDUAL CONFIDENTIAL RECORDS AND RESPECT MINIMUM GROUP SIZE
  // -------------------------------------------------------------------------
  // Setup Placement Coordinator
  const coordPassword = 'CoordPass@2026';
  const coordHash = await bcrypt.hash(coordPassword, 10);
  const coordinatorUser = await User.create({
    name: 'Dr. Meera Iyer',
    email: 'tpo@college.edu',
    passwordHash: coordHash,
    role: 'placement_coordinator',
    emailVerified: true,
    collegeName: 'National Tech Institute',
  });

  const coordAgent = request.agent(app);
  await coordAgent
    .post('/api/auth/login')
    .send({ email: 'tpo@college.edu', password: coordPassword })
    .expect(200);

  // Candidate registered earlier (Aarav Sharma) has email aarav.sharma@college.edu
  // Ensure Aarav's candidate account has branch 'CSE' in profile
  await User.updateOne({ email: 'aarav.sharma@college.edu' }, { $set: { 'profile.branch': 'CSE' } });

  // Clean up extra CSE offers to test suppression
  await Offer.deleteMany({ offerId: /^OT-2026-CSE-/ });

  const eceCandidate = await User.create({
    name: 'Student ECE',
    email: 'ece.student@college.edu',
    passwordHash: 'hash',
    role: 'candidate',
    emailVerified: true,
    profile: { branch: 'ECE' },
  });

  // Add 3 offers for SmallStartup (ECE) -> < 5, MUST BE SUPPRESSED
  for (let i = 1; i <= 3; i++) {
    await Offer.create({
      offerId: `OT-2026-ECE-00${i}`,
      source: 'issued',
      candidateId: eceCandidate._id,
      candidateEmail: 'ece.student@college.edu',
      companyId: new mongoose.Types.ObjectId(),
      companyName: 'SmallStartup Secret',
      jobRole: 'Embedded Engineer',
      location: 'Bengaluru',
      ctc: 1200000,
      fixedSalary: 1000000,
      variableSalary: 200000,
      joiningDate: new Date(),
      expiryDate: new Date(Date.now() + 30 * 86400000),
      verificationStatus: 'Verified',
      issuer: { type: 'official_hr', issuerId: hrUserId },
    });
  }

  // Add 6 offers for BigCorp Systems (CSE) with Aarav Sharma -> >= 5, should appear
  for (let i = 1; i <= 6; i++) {
    await Offer.create({
      offerId: `OT-2026-BIG-00${i}`,
      source: 'issued',
      candidateId: candidateId,
      candidateEmail: 'aarav.sharma@college.edu',
      companyId: companyId,
      companyName: 'BigCorp Systems',
      jobRole: 'Software Engineer',
      location: 'Bengaluru',
      ctc: 1500000,
      fixedSalary: 1300000,
      variableSalary: 200000,
      joiningDate: new Date(),
      expiryDate: new Date(Date.now() + 30 * 86400000),
      verificationStatus: 'Verified',
      issuer: { type: 'official_hr', issuerId: hrUserId },
    });
  }

  const placementRes = await coordAgent
    .get('/api/analytics/dashboard')
    .expect(200);

  const analytics = placementRes.body.data.analytics;
  assert.equal(analytics.minGroupSize, 5);
  // BigCorp Systems (6 offers) is present, SmallStartup (3 offers) is suppressed
  assert.ok(analytics.companyStats.some((c) => c.companyName === 'BigCorp Systems' && c.totalOffers === 6));
  assert.equal(analytics.companyStats.some((c) => c.companyName === 'SmallStartup Secret'), false);
  assert.ok(analytics.suppressedCompanyGroups >= 1);

  // Branch stats: CSE (>= 5) is present, ECE (3 offers) is suppressed
  assert.ok(analytics.branchStats.some((b) => b.branch === 'CSE' && b.totalOffers >= 5));
  assert.equal(analytics.branchStats.some((b) => b.branch === 'ECE'), false);
  assert.ok(analytics.suppressedBranchGroups >= 1);

  // Assert NO individual student records, names, or emails are returned in analytics
  const analyticsJson = JSON.stringify(placementRes.body);
  assert.equal(analyticsJson.includes('Aarav'), false);
  assert.equal(analyticsJson.includes('Rohan'), false);
  assert.equal(analyticsJson.includes('aarav.sharma@college.edu'), false);
  assert.equal(analyticsJson.includes('ece.student@college.edu'), false);
  } catch (err) {
    console.error('PHASE_16_CAUGHT_ERROR_STACK:', err.stack);
    if (err.response) {
      console.error('STATUS:', err.response.status, 'BODY:', err.response.body, 'TEXT:', err.response.text);
    }
    throw err;
  }
});
