const fraudReports = require('./governance/fraudReports');
const blacklist = require('./governance/blacklist');
const appeals = require('./governance/appeals');
const { getAuthorizedEvidenceFile } = require('./governance/helpers');

module.exports = {
  ...fraudReports,
  ...blacklist,
  ...appeals,
  getAuthorizedEvidenceFile,
};
