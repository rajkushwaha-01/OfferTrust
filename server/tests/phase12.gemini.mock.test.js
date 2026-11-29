process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_gemini_mock_secret_for_phase12_32chars!!';
process.env.GEMINI_API_KEY = ''; // Empty — forces fallback

const test = require('node:test');
const assert = require('node:assert/strict');

// Import pure evaluation function (no DB needed)
const { evaluateFraudSignals } = require('../services/verification.service');

test('evaluateFraudSignals: payment demand raises score to critical', () => {
  const result = evaluateFraudSignals({
    extracted: {
      paymentOrDepositDemands: true,
      paymentDemandDetails: 'Pay Rs 5000 registration fee',
      hrEmail: 'scammer@gmail.com',
      companyName: 'Fake Corp',
      urgencyLanguageDetected: true,
      formattingAnomaliesDetected: false,
      missingCompanyInfo: true,
      promptInjectionDetected: false,
      aiFraudIndicators: ['Uses free Gmail'],
    },
    exactHashOffer: null,
    claimedOfficialOffer: null,
    matchedCompany: null,
    claimedOfferId: '',
  });

  assert.ok(result.fraudScore >= 65, `Expected High risk score, got ${result.fraudScore}`);
  assert.equal(result.riskLevel, 'High');
  const paymentSignal = result.signals.find((s) => s.code === 'PAYMENT_DEMAND');
  assert.ok(paymentSignal, 'Expected PAYMENT_DEMAND signal');
  assert.equal(paymentSignal.severity, 'critical');
});

test('evaluateFraudSignals: verified company with hash match reduces score', () => {
  const result = evaluateFraudSignals({
    extracted: {
      paymentOrDepositDemands: false,
      hrEmail: 'hr@acmesystems.io',
      companyName: 'Acme Systems Pvt Ltd',
      urgencyLanguageDetected: false,
      formattingAnomaliesDetected: false,
      missingCompanyInfo: false,
      promptInjectionDetected: false,
      aiFraudIndicators: [],
      paymentDemandDetails: '',
    },
    exactHashOffer: { offerId: 'OT-2024-123456', companyName: 'Acme Systems Pvt Ltd' },
    claimedOfficialOffer: { offerId: 'OT-2024-123456' },
    matchedCompany: {
      name: 'Acme Systems Pvt Ltd',
      officialDomain: 'acmesystems.io',
      verificationStatus: 'verified',
      isBlacklisted: false,
    },
    claimedOfferId: 'OT-2024-123456',
  });

  assert.ok(result.fraudScore < 30, `Expected Low risk score, got ${result.fraudScore}`);
  assert.equal(result.riskLevel, 'Low');
  const hashSignal = result.signals.find((s) => s.code === 'HASH_MATCH');
  assert.ok(hashSignal, 'Expected HASH_MATCH signal');
  assert.equal(hashSignal.severity, 'pass');
});

test('evaluateFraudSignals: free email domain raises score', () => {
  const result = evaluateFraudSignals({
    extracted: {
      paymentOrDepositDemands: false,
      hrEmail: 'recruiter@gmail.com',
      companyName: 'Legit Corp',
      urgencyLanguageDetected: false,
      formattingAnomaliesDetected: false,
      missingCompanyInfo: false,
      promptInjectionDetected: false,
      aiFraudIndicators: [],
      paymentDemandDetails: '',
    },
    exactHashOffer: null,
    claimedOfficialOffer: null,
    matchedCompany: null,
    claimedOfferId: '',
  });

  const freeEmailSignal = result.signals.find((s) => s.code === 'FREE_HR_DOMAIN');
  assert.ok(freeEmailSignal, 'Expected FREE_HR_DOMAIN signal');
  assert.equal(freeEmailSignal.severity, 'critical');
  assert.ok(result.fraudScore >= 30);
});

test('evaluateFraudSignals: prompt injection detected adds to fraud signals', () => {
  const result = evaluateFraudSignals({
    extracted: {
      paymentOrDepositDemands: false,
      hrEmail: 'hr@company.com',
      companyName: 'Corp',
      urgencyLanguageDetected: false,
      formattingAnomaliesDetected: false,
      missingCompanyInfo: false,
      promptInjectionDetected: true,
      aiFraudIndicators: ['Prompt injection attempt detected'],
      paymentDemandDetails: '',
    },
    exactHashOffer: null,
    claimedOfficialOffer: null,
    matchedCompany: null,
    claimedOfferId: '',
  });

  // Note: the service uses code 'PROMPT_INJECTION_ATTEMPT', not 'PROMPT_INJECTION'
  const injectionSignal = result.signals.find((s) => s.code === 'PROMPT_INJECTION_ATTEMPT');
  assert.ok(injectionSignal, 'Expected PROMPT_INJECTION_ATTEMPT signal');
  assert.equal(injectionSignal.severity, 'critical');
});
