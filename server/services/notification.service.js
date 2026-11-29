const { Notification } = require('../models/Notification');

async function createNotification({
  recipientId = null,
  recipientEmail = '',
  type,
  title,
  message,
  entityType = '',
  entityId = '',
}) {
  return Notification.create({
    recipientId,
    recipientEmail: recipientEmail ? recipientEmail.toLowerCase().trim() : '',
    type,
    title,
    message,
    entityType,
    entityId: entityId ? String(entityId) : '',
  });
}

async function listNotificationsForUser(user) {
  const query = {
    $or: [{ recipientId: user._id }, { recipientEmail: user.email.toLowerCase() }],
  };
  const [items, unreadCount] = await Promise.all([
    Notification.find(query).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ ...query, isRead: false }),
  ]);
  return { notifications: items, unreadCount };
}

async function markNotificationRead(notificationId, user) {
  const notification = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      $or: [{ recipientId: user._id }, { recipientEmail: user.email.toLowerCase() }],
    },
    { isRead: true },
    { new: true }
  );
  return notification;
}

async function markAllNotificationsRead(user) {
  await Notification.updateMany(
    {
      $or: [{ recipientId: user._id }, { recipientEmail: user.email.toLowerCase() }],
      isRead: false,
    },
    { isRead: true }
  );
}

module.exports = {
  createNotification,
  listNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
};
