const mongoose = require('mongoose');

const blacklistEntrySchema = new mongoose.Schema(
  {
    entryCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: ['company', 'domain', 'email', 'offer_id'],
      required: true,
    },
    entityValue: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sourceReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FraudReport',
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    revokedReason: {
      type: String,
      trim: true,
      default: '',
    },
    revokedAt: {
      type: Date,
      default: null,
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

const BlacklistEntry = mongoose.model('BlacklistEntry', blacklistEntrySchema);

module.exports = { BlacklistEntry };
