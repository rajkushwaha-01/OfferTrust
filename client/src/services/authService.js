import api from './api';

export async function registerUser(payload) {
  const { data } = await api.post('/auth/register', payload);
  return data.data.user;
}

export async function resendEmailVerification(email) {
  const { data } = await api.post('/auth/resend-verification', { email });
  return data;
}

export async function loginUser(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data.data.user;
}

export async function logoutUser() {
  await api.post('/auth/logout');
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  return data.data.user;
}

export async function updateProfile(payload) {
  const { data } = await api.patch('/auth/profile', payload);
  return data.data.user;
}
