const mongoose = require('mongoose');

const appealSchema = new mongoose.Schema(
  {
    appealCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    appellantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    appellantRole: {
      type: String,
      required: true,
    },
    appellantEmail: {
      type: String,
      required: true,
      lowercase: true,
    },
    blacklistEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BlacklistEntry',
      default: null,
    },
    targetIdentifier: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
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
      enum: ['pending', 'approved', 'rejected'],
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

const Appeal = mongoose.model('Appeal', appealSchema);

module.exports = { Appeal };
