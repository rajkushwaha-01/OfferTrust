import api from './api';

export async function checkIssuanceEligibility() {
  const { data } = await api.get('/companies/hr/issuance-eligibility');
  return data.data;
}

export async function issueOfficialOffer(payload) {
  const { data } = await api.post('/offers/issue', payload);
  return data.data;
}

export async function getOfferDuplicates(offerId) {
  const { data } = await api.get(`/offers/${encodeURIComponent(offerId)}/duplicates`);
  return data.data.duplicates;
}

export async function updateOfferStatus(offerId, payload) {
  const { data } = await api.patch(
    `/offers/${encodeURIComponent(offerId)}/status`,
    payload
  );
  return data.data.offer;
}

export async function getCompanyOffers(status = 'all', search = '') {
  const { data } = await api.get('/offers/company', {
    params: { status, search },
  });
  return data.data;
}

export async function uploadAndVerifyOffer(formData) {
  const { data } = await api.post('/offers/upload-verify', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data;
}

export async function getMyOffers() {
  const { data } = await api.get('/offers/mine');
  return data.data.offers;
}

export async function getOfferReport(offerId) {
  const { data } = await api.get(`/offers/${encodeURIComponent(offerId)}/report`);
  return data.data;
}

export function getOfferPdfUrl(offerId) {
  const base = import.meta.env.VITE_API_URL || '/api';
  return `${base}/offers/${encodeURIComponent(offerId)}/pdf`;
}
