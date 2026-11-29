import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  FilePlus2,
  FileSearch,
  FileText,
  Flag,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { getUnreadCount } from '../services/notificationService';
import { getHomePathForRole, ROLE_LABELS, ROLE_NAV_ITEMS } from '../utils/roles';

const ICON_MAP = {
  Bell,
  LayoutGrid,
  Building2,
  FilePlus2,
  FileSearch,
  FileText,
  Flag,
  Lock,
  ScrollText,
  Settings,
  ShieldCheck,
};

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchUnread = async () => {
      try {
        const count = await getUnreadCount();
        if (active) setUnreadCount(count || 0);
      } catch (_err) {
        // Ignore transient polling failures
      }
    };
    fetchUnread();
    const timer = setInterval(fetchUnread, 25000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  const navItems = ROLE_NAV_ITEMS[user?.role] || [];
  const roleLabel = ROLE_LABELS[user?.role] || 'User';
  const currentItem = navItems.find((item) => location.pathname === item.to);
  const pageTitle = currentItem?.label || 'Overview';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4 bg-[#FAFAFA]">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between px-1 pt-1">
          <BrandMark to={getHomePathForRole(user?.role)} />
          <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#E5E5E5] bg-white text-[#737373]">
            {roleLabel.split(' ')[0]}
          </span>
        </div>

        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.icon] || LayoutGrid;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[#F0F0F0] text-[#171717] font-medium'
                      : 'text-[#737373] hover:text-[#171717] hover:bg-[#F4F4F5]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E5E5E5] pt-3 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded bg-[#171717] text-white text-xs font-medium flex items-center justify-center shrink-0">
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-medium text-[#171717] truncate">
              {user?.name}
            </span>
            <span className="text-[11px] text-[#737373] truncate">
              {user?.email}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          title="Sign Out"
          aria-label="Sign Out"
          className="text-[#737373] hover:text-[#171717] p-1.5 rounded hover:bg-[#F0F0F0] transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-white focus:text-[#171717] focus:border focus:border-[#E5E5E5] focus:rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#F97316]"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden md:block fixed left-0 top-0 h-screen w-60 border-r border-[#E5E5E5] bg-[#FAFAFA] z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/20"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full border-r border-[#E5E5E5] bg-[#FAFAFA] z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 p-1 text-[#737373] hover:text-[#171717]"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="md:pl-60 flex flex-col min-h-screen">
        <header className="sticky top-0 h-14 bg-white border-b border-[#E5E5E5] z-30 px-4 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded border border-[#E5E5E5] text-[#171717] hover:bg-[#FAFAFA]"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#737373]">{roleLabel}</span>
              <span className="text-[#E5E5E5]">/</span>
              <span className="font-medium text-[#171717]">{pageTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/dashboard/notifications"
              title="Notifications"
              aria-label="Notifications"
              className="relative p-1.5 text-[#737373] hover:text-[#171717] rounded hover:bg-[#FAFAFA] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#F97316] text-white text-[10px] font-mono rounded-full flex items-center justify-center">
                  <span className="sr-only">{unreadCount} unread notifications</span>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-8 max-w-6xl w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
