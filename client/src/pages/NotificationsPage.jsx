import { useEffect, useState, useCallback } from 'react';
import {
  Bell,
  CheckCheck,
  FileCheck2,
  FileText,
  Lock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { extractErrorMessage } from '../services/api';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';

const TYPE_ICONS = {
  offer_issued: FileText,
  verification_result: FileCheck2,
  access_request: Lock,
  consent_decision: Lock,
  status_change: RefreshCw,
  fraud_decision: ShieldAlert,
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tab, setTab] = useState('all'); // 'all' | 'unread'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadInbox = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getNotifications();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load notifications'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to mark notification as read'));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to mark all as read'));
    }
  };

  const visible = notifications.filter((n) => (tab === 'unread' ? !n.isRead : true));

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
              Notifications
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-mono rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[#171717]">
              {unreadCount} Unread
            </span>
          </div>
          <p className="mt-1 text-xs text-[#737373]">
            Offer issuance alerts, AI verification updates, consent requests, and status changes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3 py-1 rounded font-medium ${
                tab === 'all'
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('unread')}
              className={`px-3 py-1 rounded font-medium ${
                tab === 'unread'
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium rounded"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
        {loading ? (
          <div className="p-10 text-center text-xs font-mono text-[#737373]">
            Loading notifications...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-6 h-6 text-[#737373] mx-auto" />
            <p className="text-sm font-medium text-[#171717]">
              {tab === 'unread' ? 'All caught up!' : 'No notifications yet'}
            </p>
            <p className="text-xs text-[#737373]">
              Notifications appear here when offers are issued, verified, or updated.
            </p>
          </div>
        ) : (
          visible.map((item) => {
            const Icon = TYPE_ICONS[item.type] || Bell;
            return (
              <div
                key={item._id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  item.isRead ? 'bg-white' : 'bg-[#FFFBF7]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-1 relative">
                    <div className="w-8 h-8 rounded border border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-center text-[#171717]">
                      <Icon className="w-4 h-4" />
                    </div>
                    {!item.isRead && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#F97316] ring-2 ring-white" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#171717]">
                        {item.title}
                      </span>
                      {item.entityId && (
                        <code className="text-[10px] font-mono px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[#525252]">
                          {item.entityId}
                        </code>
                      )}
                    </div>
                    <p className="text-xs text-[#525252] leading-relaxed">
                      {item.message}
                    </p>
                    <p className="text-[11px] font-mono text-[#737373]">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!item.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(item._id)}
                    className="px-2.5 py-1 border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded text-[11px] font-medium text-[#171717] shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
