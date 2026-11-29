import api from './api';

export async function getMyCompanyWorkspace() {
  const { data } = await api.get('/companies/mine');
  return data.data;
}

export async function saveCompanyProfile(formData) {
  const { data } = await api.post('/companies/register', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data.company;
}

export async function listCompaniesForHr(search = '') {
  const { data } = await api.get('/companies/directory', {
    params: search ? { search } : {},
  });
  return data.data.companies;
}

export async function requestHrCompanyLink(payload) {
  const { data } = await api.post('/companies/hr/request-link', payload);
  return data.data;
}

export async function redeemHrInvite(inviteCode) {
  const { data } = await api.post('/companies/hr/redeem-invite', { inviteCode });
  return data.data;
}

export async function inviteHrMember(payload) {
  const { data } = await api.post('/companies/hr/invite', payload);
  return data.data.invite;
}

export async function reviewHrMember(userId, status) {
  const { data } = await api.patch(`/companies/hr/${userId}/review`, { status });
  return data.data.hrUser;
}

export async function listCompaniesAdmin(status = 'all', search = '') {
  const { data } = await api.get('/companies/admin/queue', {
    params: { status, search },
  });
  return data.data;
}

export async function reviewCompanyAdmin(companyId, payload) {
  const { data } = await api.patch(`/companies/${companyId}/review`, payload);
  return data.data.company;
}

export function getCompanyDocumentUrl(companyId) {
  const base = import.meta.env.VITE_API_URL || '/api';
  return `${base}/companies/${companyId}/document`;
}
