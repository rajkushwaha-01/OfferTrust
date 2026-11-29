import api from './api';

export async function getDashboardAnalytics() {
  const { data } = await api.get('/analytics/dashboard');
  return data.data.analytics;
}
