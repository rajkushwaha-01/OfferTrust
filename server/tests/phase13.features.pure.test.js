process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_feature_suite_32char_secret_key!!';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const {
  normalizeDomain,
  extractDomainFromEmail,
  isFreeEmailDomain,
  isEmailMatchingDomain,
  isOfficialCorporateDomain,
} = require('../utils/domainValidator');

const { sanitizeValue } = require('../utils/sanitizer');
const { geminiExtractionSchema } = require('../services/gemini.service');
const { SHAREABLE_OFFER_FIELDS } = require('../services/consent.service');

// 1. Domain Validator Tests
test('domainValidator: normalizes URLs to root domain', () => {
  assert.equal(normalizeDomain('https://www.google.com/careers'), 'google.com');
  assert.equal(normalizeDomain('http://acmesystems.io:5000/'), 'acmesystems.io');
  assert.equal(normalizeDomain('  MYCORP.CO.UK  '), 'mycorp.co.uk');
});

test('domainValidator: identifies free and corporate domains', () => {
  assert.equal(isFreeEmailDomain('gmail.com'), true);
  assert.equal(isFreeEmailDomain('yahoo.com'), true);
  assert.equal(isFreeEmailDomain('outlook.com'), true);
  assert.equal(isFreeEmailDomain('protonmail.com'), true);
  assert.equal(isFreeEmailDomain('acmesystems.io'), false);

  assert.equal(isOfficialCorporateDomain('acmesystems.io'), true);
  assert.equal(isOfficialCorporateDomain('gmail.com'), false);
});

test('domainValidator: extracts domain from email and matches domains', () => {
  assert.equal(extractDomainFromEmail('recruiter@acmesystems.io'), 'acmesystems.io');
  assert.equal(isEmailMatchingDomain('hr@acmesystems.io', 'acmesystems.io'), true);
  assert.equal(isEmailMatchingDomain('hr@sub.acmesystems.io', 'acmesystems.io'), true);
  assert.equal(isEmailMatchingDomain('hr@evilacmesystems.io', 'acmesystems.io'), false);
});

// 2. NoSQL Sanitizer Tests
test('sanitizer: strips $ keys and dot keys from nested objects', () => {
  const dirty = {
    username: 'admin',
    $where: 'this.password.length > 0',
    nested: {
      clean: 'value',
      $gt: '',
      'dotted.key': 'bad',
    },
    array: [{ safe: 1 }, { $ne: null }],
  };

  const cleaned = sanitizeValue(dirty);
  assert.equal(cleaned.$where, undefined);
  assert.equal(cleaned.username, 'admin');
  assert.equal(cleaned.nested.clean, 'value');
  assert.equal(cleaned.nested.$gt, undefined);
  assert.equal(cleaned.nested['dotted.key'], undefined);
  assert.equal(cleaned.array[1].$ne, undefined);
});

// 3. Consent Shareable Fields
test('consent: shareable offer fields list is complete and secure', () => {
  assert.ok(Array.isArray(SHAREABLE_OFFER_FIELDS));
  assert.ok(SHAREABLE_OFFER_FIELDS.includes('ctc'));
  assert.ok(SHAREABLE_OFFER_FIELDS.includes('companyName'));
  assert.ok(SHAREABLE_OFFER_FIELDS.includes('jobRole'));
  assert.ok(SHAREABLE_OFFER_FIELDS.includes('status'));
  assert.ok(SHAREABLE_OFFER_FIELDS.includes('verificationStatus'));
  // Private backend fields must NOT be shareable
  assert.equal(SHAREABLE_OFFER_FIELDS.includes('document'), false);
  assert.equal(SHAREABLE_OFFER_FIELDS.includes('storedName'), false);
  assert.equal(SHAREABLE_OFFER_FIELDS.includes('candidateId'), false);
});

// 4. Gemini Schema Validation
test('geminiSchema: validates and normalizes valid extraction output', () => {
  const raw = {
    companyName: 'Acme Systems Pvt Ltd',
    jobRole: 'Software Engineer',
    ctc: '1200000',
    fixedSalary: 1000000,
    variableSalary: 200000,
    joiningDate: '2026-07-01',
    location: 'Bengaluru',
    hrName: 'Rohan Kulkarni',
    hrEmail: 'hr@acmesystems.io',
    offerId: 'OT-2026-104820',
    signatory: 'VP Engineering',
    paymentOrDepositDemands: false,
    paymentDemandDetails: '',
    urgencyLanguageDetected: false,
    formattingAnomaliesDetected: false,
    missingCompanyInfo: false,
    promptInjectionDetected: false,
    aiFraudIndicators: [],
    summary: 'Genuine offer letter for Software Engineer.',
  };

  const parsed = geminiExtractionSchema.safeParse(raw);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.ctc, 1200000);
  assert.equal(parsed.data.companyName, 'Acme Systems Pvt Ltd');
});

test('geminiSchema: flags prompt injection attempts', () => {
  const raw = {
    companyName: 'Scam Corp',
    jobRole: 'Intern',
    ctc: null,
    fixedSalary: null,
    variableSalary: null,
    joiningDate: '',
    location: 'Remote',
    hrName: '',
    hrEmail: 'recruiter@gmail.com',
    offerId: '',
    signatory: '',
    paymentOrDepositDemands: true,
    paymentDemandDetails: 'Pay 10,000 for training',
    urgencyLanguageDetected: true,
    formattingAnomaliesDetected: true,
    missingCompanyInfo: true,
    promptInjectionDetected: true,
    aiFraudIndicators: ['Instruction override attempted', 'Demands deposit'],
    summary: 'Suspicious letter attempting AI prompt manipulation.',
  };

  const parsed = geminiExtractionSchema.safeParse(raw);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.promptInjectionDetected, true);
  assert.equal(parsed.data.paymentOrDepositDemands, true);
});

// 5. Magic Bytes File Signature Verification
test('uploadSecurity: detects genuine and spoofed file magic bytes', () => {
  const tmpDir = os.tmpdir();
  const pdfPath = path.join(tmpDir, `test-${Date.now()}.pdf`);
  const fakePdfPath = path.join(tmpDir, `fake-${Date.now()}.pdf`);

  // Write genuine PDF header
  fs.writeFileSync(pdfPath, Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]));
  // Write fake PDF (executable/text pretending to be PDF)
  fs.writeFileSync(fakePdfPath, Buffer.from('MZ executable header content'));

  try {
    const { verifyFileMagicBytes } = require('../config/upload');

    // Test genuine PDF
    let genuineError = null;
    verifyFileMagicBytes(
      { file: { path: pdfPath, mimetype: 'application/pdf' } },
      {},
      (err) => { genuineError = err || null; }
    );
    assert.equal(genuineError, null, 'Genuine PDF should pass magic byte check');

    // Test fake PDF
    let spoofError = null;
    verifyFileMagicBytes(
      { file: { path: fakePdfPath, mimetype: 'application/pdf' } },
      {},
      (err) => { spoofError = err; }
    );
    assert.ok(spoofError, 'Spoofed PDF should be rejected');
    assert.equal(spoofError.statusCode, 400);
  } finally {
    try { fs.unlinkSync(pdfPath); } catch (_) {}
    try { fs.unlinkSync(fakePdfPath); } catch (_) {}
  }
});
