import api from './api';

export async function getAuditLogs(params = {}) {
  const { data } = await api.get('/audit/logs', { params });
  return data.data.logs;
}

export async function verifyAuditIntegrity() {
  const { data } = await api.post('/audit/verify');
  return data.data.integrity;
}
