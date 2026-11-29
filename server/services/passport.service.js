const passportCrypto = require('./passport/crypto');
const passportStore = require('./passport/store');

module.exports = {
  CLAIM_NAMES: passportCrypto.CLAIM_NAMES,
  FIELD_NAMES: passportCrypto.FIELD_NAMES,
  THRESHOLDS: passportCrypto.THRESHOLDS,
  commitmentFor: passportCrypto.commitmentFor,
  signaturePayload: passportCrypto.signaturePayload,
  createSignedPassport: passportCrypto.createSignedPassport,
  createSignedPresentation: passportCrypto.createSignedPresentation,
  verifyPresentationProof: passportCrypto.verifyPresentationProof,
  ...passportStore,
};
