const express = require('express');
const notificationController = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate);

router.get('/unread-count', async (req, res, next) => {
  try {
    const { Notification } = require('../models/Notification');
    const count = await Notification.countDocuments({ recipientId: req.user._id, isRead: false });
    res.status(200).json({ success: true, data: { unreadCount: count } });
  } catch (err) {
    next(err);
  }
});

router.get('/', notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:notificationId/read', validateObjectIdParam('notificationId'), notificationController.markRead);

module.exports = router;
