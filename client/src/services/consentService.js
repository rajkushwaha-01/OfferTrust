import api from './api';

export const OFFER_FIELD_LABELS = {
  companyName: 'Company Name',
  jobRole: 'Job Role',
  location: 'Work Location',
  currency: 'Currency',
  ctc: 'Total Annual CTC',
  fixedSalary: 'Fixed Salary',
  variableSalary: 'Variable Salary',
  joiningDate: 'Joining Date',
  expiryDate: 'Offer Expiry Date',
  status: 'Offer Status',
  verificationStatus: 'Verification Status',
};

export const ALL_SHAREABLE_FIELDS = Object.keys(OFFER_FIELD_LABELS);

export async function updateOfferPrivacy(offerId, payload) {
  const { data } = await api.patch(
    `/consent/offers/${encodeURIComponent(offerId)}/privacy`,
    payload
  );
  return data.data.offer;
}

export async function getCandidateConsentRequests() {
  const { data } = await api.get('/consent/candidate/requests');
  return data.data.requests;
}

export async function decideConsentRequest(requestId, payload) {
  const { data } = await api.patch(`/consent/requests/${requestId}/decide`, payload);
  return data.data.consentRequest;
}

export async function revokeConsentRequest(requestId) {
  const { data } = await api.patch(`/consent/requests/${requestId}/revoke`);
  return data.data.consentRequest;
}

export async function searchCandidateByEmail(email) {
  const { data } = await api.get('/consent/hr/search', { params: { email } });
  return data.data;
}

export async function createConsentRequest(payload) {
  const { data } = await api.post('/consent/requests', payload);
  return data.data.consentRequest;
}

export async function getHrConsentRequests() {
  const { data } = await api.get('/consent/hr/requests');
  return data.data.requests;
}

export async function getConsentedOfferData(requestId) {
  const { data } = await api.get(`/consent/hr/requests/${requestId}/data`);
  return data.data;
}
