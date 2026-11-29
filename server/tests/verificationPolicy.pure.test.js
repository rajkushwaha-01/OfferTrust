const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateFraudSignals } = require('../services/verification.service');

const extracted = {
  companyName: 'Acme Corporation',
  jobRole: 'Engineer',
  ctc: 1200000,
  fixedSalary: 1000000,
  variableSalary: 200000,
  joiningDate: '2026-07-01',
  hrEmail: 'hr@acme.example',
  signatory: 'Recruiting Lead',
  paymentOrDepositDemands: false,
  urgencyLanguageDetected: false,
  formattingAnomaliesDetected: false,
  missingCompanyInfo: false,
  promptInjectionDetected: false,
};

const matchedCompany = {
  name: 'Acme Corporation',
  officialDomain: 'acme.example',
  verificationStatus: 'verified',
  isBlacklisted: false,
};

test('AI signals and a verified company cannot verify without an issuer record match', () => {
  const result = evaluateFraudSignals({
    extracted,
    exactHashOffer: null,
    claimedOfficialOffer: null,
    matchedCompany,
    claimedOfferId: '',
  });

  assert.equal(result.verificationStatus, 'Pending Verification');
  assert.match(result.recommendedAction, /AI signals alone cannot verify authenticity/i);
});

test('a matching issuer Offer ID can verify a low-risk offer', () => {
  const result = evaluateFraudSignals({
    extracted,
    exactHashOffer: null,
    claimedOfficialOffer: {
      offerId: 'OT-2026-000001',
      companyName: 'Acme Corporation',
    },
    matchedCompany,
    claimedOfferId: 'OT-2026-000001',
  });

  assert.equal(result.verificationStatus, 'Verified');
});
