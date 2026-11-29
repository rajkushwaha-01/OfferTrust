const asyncHandler = require('../utils/asyncHandler');
const passportService = require('../services/passport.service');
const { env } = require('../config/env');
const QRCode = require('qrcode');

const getMine = asyncHandler(async (req, res) => {
  const passports = await passportService.listCandidatePassports(req.user);
  res.status(200).json({ success: true, data: { passports } });
});

const createPresentation = asyncHandler(async (req, res) => {
  const presentation = await passportService.createCandidatePresentation(
    req.user,
    req.body.offerId,
    req.body.claimNames
  );
  const baseUrl = env.PUBLIC_APP_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/passport/verify/${presentation.presentationId}`;
  const qrCodeDataUrl = await QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 320,
  });
  res.status(201).json({
    success: true,
    data: { presentation, url, qrCodeDataUrl },
  });
});

const revokePresentation = asyncHandler(async (req, res) => {
  const record = await passportService.revokeCandidatePresentation(
    req.user,
    req.params.presentationId
  );
  res.status(200).json({
    success: true,
    message: 'Passport presentation revoked',
    data: { presentationId: record.presentationId, revokedAt: record.revokedAt },
  });
});

const getPresentation = asyncHandler(async (req, res) => {
  const result = await passportService.getPublicPresentation(
    req.params.presentationId
  );
  res.status(200).json({ success: true, data: result });
});

const verifyAttempt = asyncHandler(async (req, res) => {
  const result = await passportService.recordVerificationAttempt(
    req.params.presentationId,
    req.body.presentation || null,
    req.body.valid,
    req.body.reason
  );
  res.status(200).json({ success: true, data: result });
});

module.exports = {
  getMine,
  createPresentation,
  revokePresentation,
  getPresentation,
  verifyAttempt,
};
