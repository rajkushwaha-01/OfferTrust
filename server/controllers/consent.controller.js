const asyncHandler = require('../utils/asyncHandler');
const consentService = require('../services/consent.service');

const updateOfferPrivacy = asyncHandler(async (req, res) => {
  const offer = await consentService.updateOfferPrivacy(
    req.user,
    req.params.offerId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: 'Offer privacy settings updated',
    data: { offer },
  });
});

const searchCandidate = asyncHandler(async (req, res) => {
  const result = await consentService.searchCandidateForHr(
    req.user,
    req.query.email || ''
  );
  res.status(200).json({
    success: true,
    data: result,
  });
});

const createRequest = asyncHandler(async (req, res) => {
  const consentRequest = await consentService.createConsentRequest(
    req.user,
    req.body
  );
  res.status(201).json({
    success: true,
    message: 'Consent access request sent to candidate',
    data: { consentRequest },
  });
});

const getCandidateRequests = asyncHandler(async (req, res) => {
  const requests = await consentService.listCandidateConsentRequests(req.user);
  res.status(200).json({
    success: true,
    data: { requests },
  });
});

const decideRequest = asyncHandler(async (req, res) => {
  const consentRequest = await consentService.decideConsentRequest(
    req.user,
    req.params.requestId,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `Consent request ${consentRequest.status}`,
    data: { consentRequest },
  });
});

const revokeRequest = asyncHandler(async (req, res) => {
  const consentRequest = await consentService.revokeConsentRequest(
    req.user,
    req.params.requestId
  );
  res.status(200).json({
    success: true,
    message: 'Consent access revoked immediately',
    data: { consentRequest },
  });
});

const getHrRequests = asyncHandler(async (req, res) => {
  const requests = await consentService.listHrConsentRequests(req.user);
  res.status(200).json({
    success: true,
    data: { requests },
  });
});

const getHrConsentedData = asyncHandler(async (req, res) => {
  const result = await consentService.getConsentedOfferDataForHr(
    req.user,
    req.params.requestId
  );
  res.status(200).json({
    success: true,
    data: result,
  });
});

module.exports = {
  updateOfferPrivacy,
  searchCandidate,
  createRequest,
  getCandidateRequests,
  decideRequest,
  revokeRequest,
  getHrRequests,
  getHrConsentedData,
};
