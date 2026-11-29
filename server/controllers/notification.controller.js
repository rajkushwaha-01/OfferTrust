const asyncHandler = require('../utils/asyncHandler');
const notificationService = require('../services/notification.service');
const AppError = require('../utils/AppError');

const listNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listNotificationsForUser(req.user);
  res.status(200).json({
    success: true,
    data: result,
  });
});

const markRead = asyncHandler(async (req, res) => {
  const updated = await notificationService.markNotificationRead(
    req.params.notificationId,
    req.user
  );
  if (!updated) {
    throw new AppError('Notification not found', 404);
  }
  res.status(200).json({
    success: true,
    data: { notification: updated },
  });
});

const markAllRead = asyncHandler(async (req, res) => {
  await notificationService.markAllNotificationsRead(req.user);
  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
  });
});

module.exports = {
  listNotifications,
  markRead,
  markAllRead,
};
