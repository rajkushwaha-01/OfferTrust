const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { GENERATED_PDFS_DIR } = require('../config/upload');
const { sha256Buffer } = require('./hash.service');

function formatMoney(amount, currency = 'INR') {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch (_err) {
    return `${currency} ${Number(amount).toLocaleString()}`;
  }
}

function formatDate(dateVal) {
  return new Date(dateVal).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function renderPdfHeader(doc, { companyName, officialDomain, offerId, issueDate }) {
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#171717').text(companyName, 50, 50);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#737373')
    .text(`Official Domain: ${officialDomain}  |  Verified on OfferTrust`, 50, 76);
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#F97316')
    .text(`OFFER ID: ${offerId}`, 50, 54, { align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#737373')
    .text(`Issued: ${formatDate(issueDate)}`, 50, 70, { align: 'right' });
  doc.moveTo(50, 102).lineTo(545, 102).strokeColor('#E5E5E5').lineWidth(1).stroke();
}

function renderTermsBox(doc, { jobRole, location, currency, ctc, fixedSalary, variableSalary, joiningDate, expiryDate }) {
  const boxTop = 248;
  doc.rect(50, boxTop, 495, 195).fillAndStroke('#FAFAFA', '#E5E5E5');
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#171717').text('Offer Terms & Compensation Summary', 66, boxTop + 16);

  const rows = [
    ['Job Role', jobRole],
    ['Work Location', location],
    ['Total Annual CTC', formatMoney(ctc, currency)],
    ['Fixed Compensation', formatMoney(fixedSalary, currency)],
    ['Variable Compensation', formatMoney(variableSalary, currency)],
    ['Joining Date', formatDate(joiningDate)],
    ['Offer Expiry Date', formatDate(expiryDate)],
  ];

  let y = boxTop + 42;
  for (const [label, value] of rows) {
    doc.font('Helvetica').fontSize(10).fillColor('#737373').text(label, 66, y);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#171717').text(value, 240, y);
    y += 20;
  }
}

function renderFooterBlock(doc, { issuerName, issuerEmail, companyName, qrBuffer, qrPayloadUrl }) {
  const footerTop = 472;
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#171717').text('Authorized Signatory', 50, footerTop);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#3F3F46')
    .text(issuerName || 'HR Department', 50, footerTop + 18)
    .text(issuerEmail, 50, footerTop + 34)
    .text(companyName, 50, footerTop + 50);

  doc.font('Helvetica-Bold').fontSize(10).fillColor('#171717').text('Public QR Verification', 395, footerTop);
  doc.image(qrBuffer, 395, footerTop + 16, { width: 110, height: 110 });
  doc.font('Helvetica').fontSize(8).fillColor('#737373').text(`Verify at: ${qrPayloadUrl}`, 50, 620, { width: 495 });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#737373')
    .text('Note: Public verification exposes only issuing company, verification status, and issue date.', 50, 636, {
      width: 495,
    });
}

function renderPdfBuffer(payload, qrBuffer) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderPdfHeader(doc, payload);
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#171717').text('Official Offer of Employment', 50, 122);
    const greetingName = payload.candidateName
      ? `${payload.candidateName} (${payload.candidateEmail})`
      : payload.candidateEmail;
    doc.font('Helvetica').fontSize(11).fillColor('#171717').text(`Dear ${greetingName},`, 50, 156);
    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#3F3F46')
      .text(
        `We are pleased to extend an official offer of employment with ${payload.companyName} for the position of ${payload.jobRole} based in ${payload.location}. This document is registered on OfferTrust and can be independently verified using the Offer ID or QR code below.`,
        50,
        180,
        { width: 495, lineGap: 4 }
      );
    renderTermsBox(doc, payload);
    renderFooterBlock(doc, { ...payload, qrBuffer });
    doc.end();
  });
}

/**
 * Generates an official QR-enabled PDF offer letter, writes it to storage,
 * and returns file metadata including its SHA-256 digest.
 */
async function generateOfficialOfferPdf(payload) {
  const qrBuffer = await QRCode.toBuffer(payload.qrPayloadUrl, {
    type: 'png',
    width: 140,
    margin: 1,
    color: { dark: '#171717', light: '#FFFFFF' },
  });

  const pdfBuffer = await renderPdfBuffer(payload, qrBuffer);
  const sha256Hash = sha256Buffer(pdfBuffer);
  const storedName = `${crypto.randomUUID()}.pdf`;
  const filePath = path.join(GENERATED_PDFS_DIR, storedName);
  await fs.promises.writeFile(filePath, pdfBuffer);

  return {
    originalName: `${payload.offerId}_Offer_Letter.pdf`,
    storedName,
    mimeType: 'application/pdf',
    size: pdfBuffer.length,
    sha256Hash,
    generatedAt: new Date(),
  };
}

module.exports = { generateOfficialOfferPdf };
