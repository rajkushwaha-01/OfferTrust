const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    entityCode: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    officialDomain: {
      type: String,
      required: [true, 'Official company domain is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      default: '',
    },
    headquarters: {
      type: String,
      trim: true,
      default: '',
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: '',
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    adminDomainAligned: {
      type: Boolean,
      default: false,
    },
    verificationDocument: {
      originalName: { type: String, default: '' },
      storedName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      sha256Hash: { type: String, default: '' },
      uploadedAt: { type: Date, default: null },
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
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
    isBlacklisted: {
      type: Boolean,
      default: false,
      index: true,
    },
    blacklistReason: {
      type: String,
      default: '',
    },
    passportPublicKey: {
      type: String,
      default: '',
    },
    passportPrivateKeyEncrypted: {
      type: String,
      default: '',
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.verificationDocument) {
          delete ret.verificationDocument.storedName;
        }
        delete ret.passportPrivateKeyEncrypted;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Company = mongoose.model('Company', companySchema);

module.exports = { Company };
