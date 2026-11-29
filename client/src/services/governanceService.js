import api from './api';

export async function submitFraudReport(formData) {
  const { data } = await api.post('/governance/fraud-reports', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data.report;
}

export async function getMyFraudReports() {
  const { data } = await api.get('/governance/fraud-reports/mine');
  return data.data.reports;
}

export async function getAdminFraudReports(status = 'all') {
  const { data } = await api.get('/governance/fraud-reports', {
    params: { status },
  });
  return data.data.reports;
}

export async function decideFraudReport(reportId, payload) {
  const { data } = await api.patch(
    `/governance/fraud-reports/${reportId}/decision`,
    payload
  );
  return data.data.report;
}

export async function getBlacklistEntries(status = 'all') {
  const { data } = await api.get('/governance/blacklist', {
    params: { status },
  });
  return data.data.entries;
}

export async function addBlacklistEntry(payload) {
  const { data } = await api.post('/governance/blacklist', payload);
  return data.data.entry;
}

export async function revokeBlacklistEntry(entryId, revokedReason) {
  const { data } = await api.patch(`/governance/blacklist/${entryId}/revoke`, {
    revokedReason,
  });
  return data.data.entry;
}

export async function submitAppeal(formData) {
  const { data } = await api.post('/governance/appeals', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data.appeal;
}

export async function getMyAppeals() {
  const { data } = await api.get('/governance/appeals/mine');
  return data.data.appeals;
}

export async function getAdminAppeals(status = 'all') {
  const { data } = await api.get('/governance/appeals', { params: { status } });
  return data.data.appeals;
}

export async function decideAppeal(appealId, payload) {
  const { data } = await api.patch(`/governance/appeals/${appealId}/decision`, payload);
  return data.data.appeal;
}

export function getEvidenceDownloadUrl(kind, id) {
  const base = import.meta.env.VITE_API_URL || '/api';
  const segment = kind === 'appeal' ? 'appeals' : 'fraud-reports';
  return `${base}/governance/${segment}/${id}/evidence`;
}
