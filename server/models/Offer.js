const mongoose = require('mongoose');

const OFFER_STATUSES = ['Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined', 'Expired'];
const VERIFICATION_STATUSES = [
  'Verified',
  'Pending Verification',
  'Suspicious',
  'Rejected',
];

const offerSchema = new mongoose.Schema(
  {
    offerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['issued', 'uploaded'],
      default: 'issued',
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    officialDomain: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    issuerName: {
      type: String,
      trim: true,
      default: '',
    },
    issuerEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    candidateEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    candidateName: {
      type: String,
      trim: true,
      default: '',
    },
    jobRole: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    currency: {
      type: String,
      enum: ['INR', 'USD', 'EUR', 'GBP'],
      default: 'INR',
    },
    ctc: {
      type: Number,
      required: true,
      min: 0,
    },
    fixedSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    variableSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    issueDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: OFFER_STATUSES,
      default: 'Offered',
      index: true,
    },
    statusHistory: [
      {
        status: { type: String, enum: OFFER_STATUSES, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changedByRole: { type: String, default: 'system' },
        reason: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'Verified',
      index: true,
    },
    document: {
      originalName: { type: String, default: '' },
      storedName: { type: String, default: '' },
      mimeType: { type: String, default: 'application/pdf' },
      size: { type: Number, default: 0 },
      sha256Hash: { type: String, default: '' },
      generatedAt: { type: Date, default: null },
    },
    qrPayloadUrl: {
      type: String,
      default: '',
    },
    privacy: {
      visibility: {
        type: String,
        enum: ['private', 'restricted', 'verified_only'],
        default: 'restricted',
      },
      hiddenFields: {
        type: [String],
        default: ['ctc', 'fixedSalary', 'variableSalary'],
      },
    },
    passport: {
      type: mongoose.Schema.Types.Mixed,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.document) {
          delete ret.document.storedName;
        }
        delete ret.passport;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound index for company offer lists (company + source + status)
offerSchema.index({ companyId: 1, source: 1, status: 1 });
// Compound index for candidate offer lookup
offerSchema.index({ candidateEmail: 1, source: 1 });
// Compound index for hash duplicate detection
offerSchema.index({ 'document.sha256Hash': 1 });

const Offer = mongoose.model('Offer', offerSchema);

module.exports = { Offer, OFFER_STATUSES, VERIFICATION_STATUSES };
