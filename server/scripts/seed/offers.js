const { Offer } = require('../../models/Offer');
const { VerificationReport } = require('../../models/VerificationReport');
const { Notification } = require('../../models/Notification');
const { generateOfficialOfferPdf } = require('../../services/pdf.service');
const { appendAuditLog } = require('../../services/audit.service');
const { sha256Buffer } = require('../../services/hash.service');
const { GENUINE_OFFERS_SPEC, ADDITIONAL_GENUINE_SPEC, SUSPICIOUS_UPLOADS_SPEC, DUPLICATE_SCENARIOS_SPEC, PENDING_VERIFICATION_SPEC } = require('./data');
const { makeSyntheticPdfBuffer } = require('./helpers');

async function seedOffers({ platformAdmin, companyMap, hrMap, candidateMap }) {
  // -------------------------------------------------------------------------
  // F. Genuine Official Offers (26 issued offers total)
  // -------------------------------------------------------------------------
  console.log('-> Generating Official Verified Offers with PDF & QR...');
  const allGenuineSpecs = [...GENUINE_OFFERS_SPEC, ...ADDITIONAL_GENUINE_SPEC];
  const offerDocumentMap = new Map();

  for (const spec of allGenuineSpecs) {
    const companyEntry = companyMap.get(spec.companyDomain);
    const company = companyEntry.company;
    const hr = hrMap.get(`hr@${spec.companyDomain}`) || hrMap.get(`hr.sneha@${spec.companyDomain}`) || companyEntry.admin;
    const candidate = candidateMap.get(spec.candidateEmail);

    const issueDate = new Date(Date.now() - 10 * 86400000);
    const joiningDate = new Date(Date.now() + spec.daysAhead * 86400000);
    const expiryDate = spec.isExpired
      ? new Date(Date.now() - 5 * 86400000)
      : new Date(Date.now() + 20 * 86400000);
    const qrPayloadUrl = `${(process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/+$/, '')}/verify/${spec.offerId}`;

    let docMeta;
    try {
      docMeta = await generateOfficialOfferPdf({
        offerId: spec.offerId,
        companyName: company.name,
        officialDomain: company.officialDomain,
        candidateName: spec.candidateName,
        candidateEmail: spec.candidateEmail,
        jobRole: spec.role,
        location: spec.location,
        currency: 'INR',
        ctc: spec.ctc,
        fixedSalary: spec.fixed,
        variableSalary: spec.variable,
        joiningDate,
        expiryDate,
        issueDate,
        issuerName: hr.user ? hr.user.name : hr.name,
        issuerEmail: hr.user ? hr.user.email : hr.email,
        qrPayloadUrl,
      });
    } catch (_pdfErr) {
      const buf = makeSyntheticPdfBuffer(spec.offerId, company.name, spec.role, spec.candidateEmail);
      docMeta = {
        originalName: `${spec.offerId}.pdf`,
        storedName: `${spec.offerId}.pdf`,
        mimeType: 'application/pdf',
        size: buf.length,
        sha256Hash: sha256Buffer(buf),
        generatedAt: issueDate,
      };
    }

    offerDocumentMap.set(spec.offerId, docMeta);

    await Offer.findOneAndUpdate(
      { offerId: spec.offerId },
      {
        offerId: spec.offerId,
        source: 'issued',
        companyId: company._id,
        companyName: company.name,
        officialDomain: company.officialDomain,
        issuedBy: hr.user ? hr.user._id : hr._id,
        issuerName: hr.user ? hr.user.name : hr.name,
        issuerEmail: hr.user ? hr.user.email : hr.email,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: spec.candidateEmail,
        candidateName: spec.candidateName,
        jobRole: spec.role,
        location: spec.location,
        currency: 'INR',
        ctc: spec.ctc,
        fixedSalary: spec.fixed,
        variableSalary: spec.variable,
        joiningDate,
        expiryDate,
        issueDate,
        status: spec.status,
        statusHistory: [
          {
            status: 'Offered',
            changedBy: hr.user ? hr.user._id : hr._id,
            changedByRole: 'hr',
            reason: 'Official verified offer issued',
            changedAt: issueDate,
          },
          ...(spec.status !== 'Offered'
            ? [
                {
                  status: spec.status,
                  changedBy: candidate ? candidate._id : (hr.user ? hr.user._id : hr._id),
                  changedByRole: spec.status === 'Accepted' || spec.status === 'Declined' ? 'candidate' : 'hr',
                  reason: `Status transitioned to ${spec.status}`,
                  changedAt: new Date(issueDate.getTime() + 3 * 86400000),
                },
              ]
            : []),
        ],
        verificationStatus: 'Verified',
        document: docMeta,
        qrPayloadUrl,
        privacy: {
          visibility: spec.candidateEmail === 'aarav.sharma@college.edu' ? 'restricted' : 'verified_only',
          hiddenFields: ['ctc', 'variableSalary'],
        },
      },
      { upsert: true, new: true }
    );

    await appendAuditLog({
      actorId: hr.user ? hr.user._id : hr._id,
      actorRole: 'hr',
      action: 'OFFER_ISSUED',
      entityType: 'Offer',
      entityId: spec.offerId,
      companyId: company._id,
      metadata: {
        companyName: company.name,
        jobRole: spec.role,
        sha256Hash: docMeta.sha256Hash,
      },
    });

    if (candidate) {
      await Notification.findOneAndUpdate(
        { recipientId: candidate._id, entityId: spec.offerId, type: 'offer_issued' },
        {
          recipientId: candidate._id,
          recipientEmail: candidate.email,
          type: 'offer_issued',
          title: `Official Offer: ${company.name}`,
          message: `Official verified offer ${spec.offerId} (${spec.role}) has been issued.`,
          entityType: 'Offer',
          entityId: spec.offerId,
          isRead: spec.status !== 'Offered',
        },
        { upsert: true }
      );
    }
  }

  // -------------------------------------------------------------------------
  // G. Suspicious Uploads & Verification Reports (5 Scenarios)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Suspicious Uploads with Forensic Fraud Reports...');
  for (const s of SUSPICIOUS_UPLOADS_SPEC) {
    const candidate = candidateMap.get(s.uploaderEmail);
    const buf = makeSyntheticPdfBuffer(s.offerId, s.companyName, s.jobRole, s.uploaderEmail);
    const fileHash = sha256Buffer(buf);

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: s.offerId },
      {
        offerId: s.offerId,
        source: 'uploaded',
        companyId: null,
        companyName: s.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: s.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: s.jobRole,
        location: 'Remote / Unverified',
        currency: 'INR',
        ctc: 600000,
        fixedSalary: 500000,
        variableSalary: 100000,
        joiningDate: new Date(Date.now() + 15 * 86400000),
        expiryDate: new Date(Date.now() + 5 * 86400000),
        status: 'Offered',
        verificationStatus: s.verificationStatus,
        document: {
          originalName: `${s.offerId}.pdf`,
          storedName: `${s.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: buf.length,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: s.offerId },
      {
        offerId: s.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'success',
        extracted: {
          companyName: s.companyName,
          jobRole: s.jobRole,
          ctc: 600000,
          fixedSalary: 500000,
          variableSalary: 100000,
          hrEmail: s.hrEmail,
          offerId: s.claimedOfferId,
          paymentOrDepositDemands: s.signals.some((sig) => sig.code === 'PAYMENT_DEMAND'),
          paymentDemandDetails: s.signals.find((sig) => sig.code === 'PAYMENT_DEMAND')?.detail || '',
        },
        fraudScore: s.fraudScore,
        riskLevel: s.riskLevel,
        verificationStatus: s.verificationStatus,
        signals: s.signals,
        duplicates: [],
        recommendedAction: s.recommendedAction,
        summary: s.summary,
      },
      { upsert: true }
    );

    await appendAuditLog({
      actorId: candidate ? candidate._id : platformAdmin._id,
      actorRole: 'candidate',
      action: 'OFFER_UPLOADED',
      entityType: 'Offer',
      entityId: s.offerId,
      metadata: {
        fraudScore: s.fraudScore,
        riskLevel: s.riskLevel,
        verificationStatus: s.verificationStatus,
      },
    });
  }

  // -------------------------------------------------------------------------
  // H. Duplicate Offer Scenarios (3 Scenarios)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Duplicate Offer Collisions...');
  for (const dup of DUPLICATE_SCENARIOS_SPEC) {
    const candidate = candidateMap.get(dup.uploaderEmail);
    const genuineDoc = offerDocumentMap.get(dup.cloneOfOfferId);
    const fileHash = dup.matchType === 'EXACT_HASH' && genuineDoc
      ? genuineDoc.sha256Hash
      : sha256Buffer(makeSyntheticPdfBuffer(dup.offerId, dup.companyName, dup.jobRole, dup.uploaderEmail));

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: dup.offerId },
      {
        offerId: dup.offerId,
        source: 'uploaded',
        companyName: dup.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: dup.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: dup.jobRole,
        location: 'Bengaluru, India',
        ctc: dup.ctc || 1800000,
        fixedSalary: 1500000,
        variableSalary: 300000,
        joiningDate: new Date(Date.now() + 30 * 86400000),
        expiryDate: new Date(Date.now() + 10 * 86400000),
        status: 'Offered',
        verificationStatus: 'Suspicious',
        document: {
          originalName: `${dup.offerId}.pdf`,
          storedName: `${dup.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: 1024,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: dup.offerId },
      {
        offerId: dup.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'success',
        extracted: {
          companyName: dup.companyName,
          jobRole: dup.jobRole,
          ctc: dup.ctc || 1800000,
          offerId: dup.matchType === 'OFFER_ID_REUSE' ? dup.cloneOfOfferId : dup.offerId,
        },
        fraudScore: dup.severity === 'critical' ? 75 : 45,
        riskLevel: dup.severity === 'critical' ? 'High' : 'Medium',
        verificationStatus: 'Suspicious',
        signals: [
          {
            code: dup.matchType,
            label: 'Duplicate Registry Warning',
            severity: dup.severity === 'critical' ? 'critical' : 'warning',
            points: dup.severity === 'critical' ? 30 : 15,
            detail: dup.message,
          },
        ],
        duplicates: [
          {
            matchType: dup.matchType,
            severity: dup.severity,
            similarityScore: dup.matchType === 'EXACT_HASH' ? 100 : 92,
            message: dup.message,
            redacted: true,
            reference: {
              offerId: dup.cloneOfOfferId,
              companyName: dup.companyName,
              jobRole: dup.jobRole,
              source: 'issued',
              verificationStatus: 'Verified',
            },
          },
        ],
        recommendedAction: 'Potential duplicate conflict detected. Audit against existing issued records.',
        summary: `[SIMULATED DEMO ANALYSIS] ${dup.message}`,
      },
      { upsert: true }
    );
  }

  // -------------------------------------------------------------------------
  // I. Pending Verification Uploads (5 Offers)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Pending Verification Uploads...');
  for (const p of PENDING_VERIFICATION_SPEC) {
    const candidate = candidateMap.get(p.uploaderEmail);
    const buf = makeSyntheticPdfBuffer(p.offerId, p.companyName, p.jobRole, p.uploaderEmail);
    const fileHash = sha256Buffer(buf);

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: p.offerId },
      {
        offerId: p.offerId,
        source: 'uploaded',
        companyName: p.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: p.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: p.jobRole,
        location: 'Bengaluru, India',
        ctc: p.ctc,
        fixedSalary: p.ctc * 0.85,
        variableSalary: p.ctc * 0.15,
        joiningDate: new Date(Date.now() + 45 * 86400000),
        expiryDate: new Date(Date.now() + 15 * 86400000),
        status: 'Offered',
        verificationStatus: 'Pending Verification',
        document: {
          originalName: `${p.offerId}.pdf`,
          storedName: `${p.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: buf.length,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: p.offerId },
      {
        offerId: p.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'fallback_pending',
        fraudScore: 20,
        riskLevel: 'Low',
        verificationStatus: 'Pending Verification',
        signals: [
          {
            code: 'HASH_NO_MATCH',
            label: 'Document Hash Match',
            severity: 'warning',
            points: 0,
            detail: 'External upload awaiting manual or secondary verification.',
          },
        ],
        duplicates: [],
        recommendedAction: 'Under secondary trust assessment.',
        summary: '[SIMULATED DEMO] Offer uploaded by candidate; pending verification review.',
      },
      { upsert: true }
    );
  }

  return;
}

module.exports = { seedOffers };
