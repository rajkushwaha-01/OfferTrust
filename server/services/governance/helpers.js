const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Company } = require('../../models/Company');
const { Offer } = require('../../models/Offer');
const { FraudReport } = require('../../models/FraudReport');
const { Appeal } = require('../../models/Appeal');
const { EVIDENCE_DOCS_DIR } = require('../../config/upload');
const { sha256File } = require('../hash.service');
const { isSameObjectId } = require('../../utils/ownership');
const AppError = require('../../utils/AppError');

function generateCode(prefix) {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${crypto.randomInt(100000, 999999)}`;
}

async function buildEvidenceMeta(file) {
  if (!file) return undefined;
  const sha256Hash = await sha256File(file.path);
  return {
    originalName: file.originalname,
    storedName: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    sha256Hash,
  };
}

async function resolveCompanyFromTarget(targetType, targetIdentifier) {
  const clean = String(targetIdentifier || '').trim();
  if (!clean) return null;

  if (targetType === 'offer') {
    const offer = await Offer.findOne({ offerId: clean }).select('companyId').lean();
    if (offer?.companyId) return offer.companyId;
  }
  if (targetType === 'domain') {
    const comp = await Company.findOne({ officialDomain: clean.toLowerCase() })
      .select('_id')
      .lean();
    if (comp) return comp._id;
  }
  if (targetType === 'company') {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const comp = await Company.findOne({ name: new RegExp(`^${escaped}$`, 'i') })
      .select('_id')
      .lean();
    if (comp) return comp._id;
  }
  return null;
}

/**
 * Resolves an evidence file path for a FraudReport or Appeal after verifying ownership or admin role.
 *
 * @param {'appeal'|'fraud_report'} kind - Evidence document type.
 * @param {string} id - Document ObjectId.
 * @param {Object} user - Authenticated requesting user.
 * @returns {Promise<{ filePath: string, originalName: string, mimeType: string }>}
 * @throws {AppError} 403 if unauthorized or 404 if missing.
 */
async function getAuthorizedEvidenceFile(kind, id, user) {
  const Model = kind === 'appeal' ? Appeal : FraudReport;
  const doc = await Model.findById(id);
  if (!doc || !doc.evidence?.storedName) {
    throw new AppError('Evidence file not found', 404);
  }

  const ownerField = kind === 'appeal' ? doc.appellantId : doc.reporterId;
  const isOwner = isSameObjectId(ownerField, user._id);
  const isAdmin = user.role === 'platform_admin';

  if (!isOwner && !isAdmin) {
    throw new AppError('Not authorized to access this evidence file', 403);
  }

  const filePath = path.join(EVIDENCE_DOCS_DIR, doc.evidence.storedName);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Evidence file missing from storage', 404);
  }

  return {
    filePath,
    originalName: doc.evidence.originalName,
    mimeType: doc.evidence.mimeType,
  };
}

module.exports = {
  generateCode,
  buildEvidenceMeta,
  resolveCompanyFromTarget,
  getAuthorizedEvidenceFile,
};
