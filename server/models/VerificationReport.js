const mongoose = require('mongoose');
const { VERIFICATION_STATUSES } = require('../constants');

const verificationReportSchema = new mongoose.Schema(
  {
    offerId: {
      type: String,
      required: true,
      index: true,
    },
    offerObjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Offer',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    fileHash: {
      type: String,
      required: true,
      index: true,
    },
    exactHashMatchOfferId: {
      type: String,
      default: '',
    },
    matchedOfficialOfferId: {
      type: String,
      default: '',
    },
    geminiModel: {
      type: String,
      default: '',
    },
    geminiStatus: {
      type: String,
      enum: [
        'success',
        'retried_success',
        'fallback_pending',
        'not_configured',
        'cache_hit',
      ],
      default: 'fallback_pending',
    },
    extracted: {
      companyName: { type: String, default: '' },
      jobRole: { type: String, default: '' },
      ctc: { type: Number, default: null },
      fixedSalary: { type: Number, default: null },
      variableSalary: { type: Number, default: null },
      joiningDate: { type: String, default: '' },
      location: { type: String, default: '' },
      hrName: { type: String, default: '' },
      hrEmail: { type: String, default: '' },
      offerId: { type: String, default: '' },
      signatory: { type: String, default: '' },
      paymentOrDepositDemands: { type: Boolean, default: false },
      paymentDemandDetails: { type: String, default: '' },
    },
    fraudScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskLevel: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      required: true,
    },
    signals: [
      {
        code: { type: String, required: true },
        label: { type: String, required: true },
        severity: { type: String, enum: ['pass', 'warning', 'critical'], required: true },
        points: { type: Number, default: 0 },
        detail: { type: String, required: true },
      },
    ],
    duplicates: [
      {
        matchType: { type: String, required: true },
        severity: { type: String, enum: ['info', 'warning', 'critical'], required: true },
        similarityScore: { type: Number, default: 100 },
        message: { type: String, required: true },
        redacted: { type: Boolean, default: true },
        reference: {
          offerId: { type: String },
          companyName: { type: String },
          jobRole: { type: String },
          source: { type: String },
          verificationStatus: { type: String },
        },
      },
    ],
    recommendedAction: {
      type: String,
      required: true,
    },
    disclaimer: {
      type: String,
      default:
        'AI-assisted analysis and heuristic checks do not alone guarantee authenticity. Always confirm via official Offer ID or verified company channels.',
    },
    summary: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

const VerificationReport = mongoose.model(
  'VerificationReport',
  verificationReportSchema
);

module.exports = { VerificationReport };
