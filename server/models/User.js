const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const ROLES = [
  'candidate',
  'hr',
  'company_admin',
  'placement_coordinator',
  'platform_admin',
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    hrApprovalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'not_applicable'],
      default: 'not_applicable',
    },
    profile: {
      collegeName: { type: String, trim: true, default: '' },
      branch: { type: String, trim: true, default: '' },
      rollNumber: { type: String, trim: true, default: '' },
      graduationYear: { type: Number, default: null },
      department: { type: String, trim: true, default: '' },
      designation: { type: String, trim: true, default: '' },
      requestedCompanyName: { type: String, trim: true, default: '' },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

const User = mongoose.model('User', userSchema);

module.exports = { User, ROLES };
