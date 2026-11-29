const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');

const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');
const COMPANY_DOCS_DIR = path.join(UPLOADS_ROOT, 'company-docs');
const OFFER_DOCS_DIR = path.join(UPLOADS_ROOT, 'offers');
const GENERATED_PDFS_DIR = path.join(UPLOADS_ROOT, 'generated-pdfs');
const EVIDENCE_DOCS_DIR = path.join(UPLOADS_ROOT, 'evidence');

for (const dir of [
  UPLOADS_ROOT,
  COMPANY_DOCS_DIR,
  OFFER_DOCS_DIR,
  GENERATED_PDFS_DIR,
  EVIDENCE_DOCS_DIR,
]) {
  fs.mkdirSync(dir, { recursive: true });
}

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
]);

const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
};

function createDiskUpload(destinationDir, maxBytes = 10 * 1024 * 1024) {
  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, destinationDir);
    },
    filename(_req, file, cb) {
      const ext = MIME_TO_EXT[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.bin';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxBytes },
    fileFilter(_req, file, cb) {
      if (!ALLOWED_DOC_MIMES.has(file.mimetype)) {
        return cb(new AppError('Only PDF, PNG, and JPG files are allowed', 400));
      }
      return cb(null, true);
    },
  });
}

const companyDocUpload = createDiskUpload(COMPANY_DOCS_DIR, 10 * 1024 * 1024);
const offerDocUpload = createDiskUpload(OFFER_DOCS_DIR, 10 * 1024 * 1024);
const evidenceDocUpload = createDiskUpload(EVIDENCE_DOCS_DIR, 10 * 1024 * 1024);

module.exports = {
  UPLOADS_ROOT,
  COMPANY_DOCS_DIR,
  OFFER_DOCS_DIR,
  GENERATED_PDFS_DIR,
  EVIDENCE_DOCS_DIR,
  companyDocUpload,
  offerDocUpload,
  evidenceDocUpload,
};
