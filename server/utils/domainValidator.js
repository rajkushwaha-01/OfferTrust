const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'yahoo.co.uk',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'mail.com',
  'zoho.com',
  'yandex.com',
  'gmx.com',
  'rediffmail.com',
  'tutanota.com',
  'pm.me',
  'tempmail.com',
  'mailinator.com',
  'guerrillamail.com',
  '10minutemail.com',
]);

const DOMAIN_REGEX = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function normalizeDomain(input) {
  if (!input || typeof input !== 'string') return '';
  let domain = input.trim().toLowerCase();
  domain = domain.replace(/^https?:\/\//, '');
  domain = domain.replace(/^www\./, '');
  domain = domain.split('/')[0].split(':')[0];
  return domain;
}

function extractDomainFromEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return '';
  return email.split('@')[1].trim().toLowerCase();
}

function isFreeEmailDomain(domain) {
  const normalized = normalizeDomain(domain);
  return FREE_EMAIL_DOMAINS.has(normalized);
}

function isValidDomainFormat(domain) {
  const normalized = normalizeDomain(domain);
  return Boolean(normalized) && normalized.length <= 253 && DOMAIN_REGEX.test(normalized);
}

function isOfficialCorporateDomain(domain) {
  const normalized = normalizeDomain(domain);
  return isValidDomainFormat(normalized) && !isFreeEmailDomain(normalized);
}

function isEmailMatchingDomain(email, companyDomain) {
  const emailDomain = extractDomainFromEmail(email);
  const targetDomain = normalizeDomain(companyDomain);
  if (!emailDomain || !targetDomain) return false;
  return emailDomain === targetDomain || emailDomain.endsWith(`.${targetDomain}`);
}

module.exports = {
  FREE_EMAIL_DOMAINS,
  normalizeDomain,
  extractDomainFromEmail,
  isFreeEmailDomain,
  isValidDomainFormat,
  isOfficialCorporateDomain,
  isEmailMatchingDomain,
};
