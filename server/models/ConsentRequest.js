const mongoose = require('mongoose');

const consentRequestSchema = new mongoose.Schema(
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
    requesterHrId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requesterHrName: {
      type: String,
      default: '',
    },
    requesterHrEmail: {
      type: String,
      default: '',
    },
    requesterCompanyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    requesterCompanyName: {
      type: String,
      required: true,
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    requestedFields: {
      type: [String],
      required: true,
    },
    approvedFields: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'denied', 'revoked', 'expired'],
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    decisionNote: {
      type: String,
      trim: true,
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

const ConsentRequest = mongoose.model('ConsentRequest', consentRequestSchema);

module.exports = { ConsentRequest };
