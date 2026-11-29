const asyncHandler = require('../utils/asyncHandler');
const publicVerifyService = require('../services/publicVerify.service');

const verifyByOfferId = asyncHandler(async (req, res) => {
  const { found, payload } = await publicVerifyService.verifyPublicOfferById(
    req.params.offerId
  );
  res.status(found ? 200 : 404).json({
    success: found,
    data: payload,
  });
});

const verifyDocumentHash = asyncHandler(async (req, res) => {
  const { found, hashMatch } = await publicVerifyService.verifyOfferDocumentHash(
    req.params.offerId,
    req.body.sha256Hash
  );
  res.status(found ? 200 : 404).json({
    success: found,
    data: { hashMatch },
  });
});

module.exports = {
  verifyByOfferId,
  verifyDocumentHash,
};
