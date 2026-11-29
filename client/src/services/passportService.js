import api from './api';

export async function getMyPassports() {
  const { data } = await api.get('/passports/mine');
  return data.data.passports;
}

export async function createPassportPresentation(offerId, claimNames) {
  const { data } = await api.post('/passports/presentations', {
    offerId,
    claimNames,
  });
  return data.data;
}

export async function revokePassportPresentation(presentationId) {
  const { data } = await api.delete(
    `/passports/presentations/${encodeURIComponent(presentationId)}`
  );
  return data.data;
}

export async function getPassportPresentation(presentationId) {
  const { data } = await api.get(
    `/passports/presentations/${encodeURIComponent(presentationId)}`
  );
  return data.data;
}

export async function getCompanyPassportKey(companyId) {
  const { data } = await api.get(`/companies/${encodeURIComponent(companyId)}/public-key`);
  return data.data;
}

export async function recordPassportVerification(
  presentationId,
  presentation,
  valid,
  reason
) {
  const { data } = await api.post(
    `/passports/presentations/${encodeURIComponent(presentationId)}/verify`,
    { presentation, valid, reason }
  );
  return data.data;
}
