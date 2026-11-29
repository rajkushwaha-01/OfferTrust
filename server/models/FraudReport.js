const mongoose = require('mongoose');

const fraudReportSchema = new mongoose.Schema(
  {
    reportCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reporterRole: {
      type: String,
      required: true,
    },
    reporterEmail: {
      type: String,
      required: true,
      lowercase: true,
    },
    targetType: {
      type: String,
      enum: ['offer', 'company', 'domain', 'recruiter'],
      required: true,
    },
    targetIdentifier: {
      type: String,
      required: true,
      trim: true,
    },
    targetCompanyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    category: {
      type: String,
      enum: [
        'registration_fee_demand',
        'impersonation',
        'forged_offer',
        'domain_spoofing',
        'other',
      ],
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    evidence: {
      originalName: { type: String, default: '' },
      storedName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      sha256Hash: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: ['pending', 'investigating', 'confirmed_fraud', 'dismissed'],
      default: 'pending',
      index: true,
    },
    decisionReason: {
      type: String,
      trim: true,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    blacklistEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BlacklistEntry',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.evidence) {
          delete ret.evidence.storedName;
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

const FraudReport = mongoose.model('FraudReport', fraudReportSchema);

module.exports = { FraudReport };
