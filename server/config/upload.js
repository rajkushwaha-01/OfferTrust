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

// Magic-byte signatures for supported file types
const MAGIC_SIGNATURES = {
  'application/pdf': { bytes: [0x25, 0x50, 0x44, 0x46], length: 4 },
  'image/png': { bytes: [0x89, 0x50, 0x4e, 0x47], length: 4 },
  'image/jpeg': { bytes: [0xff, 0xd8, 0xff], length: 3 },
  'image/jpg': { bytes: [0xff, 0xd8, 0xff], length: 3 },
};

/**
 * Post-upload middleware that verifies the magic bytes of the uploaded file
 * match the claimed mimetype. Deletes the file and rejects with 400 on mismatch.
 */
function verifyFileMagicBytes(req, _res, next) {
  if (!req.file) return next();

  const { path: filePath, mimetype } = req.file;
  const sig = MAGIC_SIGNATURES[mimetype];
  if (!sig) {
    fs.unlink(filePath, () => {});
    return next(new AppError('Unsupported file type', 400));
  }

  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(sig.length);
    fs.readSync(fd, buf, 0, sig.length, 0);
    fs.closeSync(fd);

    const matches = sig.bytes.every((byte, i) => buf[i] === byte);
    if (!matches) {
      fs.unlink(filePath, () => {});
      return next(new AppError('File content does not match its declared type', 400));
    }
  } catch (_err) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch (_) {}
    }
    fs.unlink(filePath, () => {});
    return next(new AppError('Could not read uploaded file', 400));
  }

  return next();
}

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
  verifyFileMagicBytes,
};
