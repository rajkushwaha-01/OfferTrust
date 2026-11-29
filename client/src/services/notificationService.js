import api from './api';

export async function getNotifications() {
  const { data } = await api.get('/notifications');
  return data.data;
}

export async function getUnreadCount() {
  const { data } = await api.get('/notifications/unread-count');
  return data.data.unreadCount;
}

export async function markNotificationRead(notificationId) {
  const { data } = await api.patch(`/notifications/${notificationId}/read`);
  return data.data.notification;
}

export async function markAllNotificationsRead() {
  await api.patch('/notifications/read-all');
}
