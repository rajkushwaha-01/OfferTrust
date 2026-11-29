const mongoose = require('mongoose');

const passportPresentationSchema = new mongoose.Schema(
  {
    presentationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    offerId: {
      type: String,
      required: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    disclosedClaimNames: {
      type: [String],
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

const PassportPresentation = mongoose.model(
  'PassportPresentation',
  passportPresentationSchema
);

module.exports = { PassportPresentation };
