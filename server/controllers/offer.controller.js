const asyncHandler = require('../utils/asyncHandler');
const offerService = require('../services/offer.service');
const verificationService = require('../services/verification.service');

const issueOffer = asyncHandler(async (req, res) => {
  const { offer, duplicateWarnings } = await offerService.issueOfficialOffer(
    req.user,
    req.company,
    req.body
  );
  res.status(201).json({
    success: true,
    message: `Official offer ${offer.offerId} issued and PDF generated`,
    data: { offer, duplicateWarnings },
  });
});

const getCompanyOffers = asyncHandler(async (req, res) => {
  const result = await offerService.listCompanyOffers(req.user, {
    status: req.query.status || 'all',
    search: req.query.search || '',
    page: parseInt(req.query.page, 10) || 1,
    limit: Math.min(parseInt(req.query.limit, 10) || 50, 100),
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

const downloadOfferPdf = asyncHandler(async (req, res) => {
  const file = await offerService.getAuthorizedOfferPdf(
    req.params.offerId,
    req.user
  );
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(file.originalName)}"`
  );
  res.sendFile(file.filePath);
});

const uploadAndVerify = asyncHandler(async (req, res) => {
  const result = await verificationService.uploadAndVerifyOffer(
    req.user,
    req.file,
    {
      claimedOfferId: req.body?.claimedOfferId || '',
    }
  );
  res.status(201).json({
    success: true,
    message: `Document analyzed: ${result.report.verificationStatus}`,
    data: result,
  });
});

const getMyOffers = asyncHandler(async (req, res) => {
  const offers = await verificationService.listCandidateOffers(req.user);
  res.status(200).json({
    success: true,
    data: { offers },
  });
});

const getOfferReport = asyncHandler(async (req, res) => {
  const result = await verificationService.getOfferAndReport(
    req.params.offerId,
    req.user
  );
  res.status(200).json({
    success: true,
    data: result,
  });
});

const getOfferDuplicates = asyncHandler(async (req, res) => {
  const result = await verificationService.getOfferAndReport(
    req.params.offerId,
    req.user
  );
  res.status(200).json({
    success: true,
    data: {
      offerId: req.params.offerId,
      duplicates: result.duplicates || [],
    },
  });
});

const updateStatus = asyncHandler(async (req, res) => {
  const offer = await offerService.updateOfferStatus(
    req.params.offerId,
    req.user,
    req.body
  );
  res.status(200).json({
    success: true,
    message: `Offer status updated to ${offer.status}`,
    data: { offer },
  });
});

module.exports = {
  issueOffer,
  getCompanyOffers,
  downloadOfferPdf,
  uploadAndVerify,
  getMyOffers,
  getOfferReport,
  getOfferDuplicates,
  updateStatus,
};
