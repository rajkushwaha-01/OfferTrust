import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { getDashboardAnalytics } from '../services/analyticsService';
import { ROLE_LABELS } from '../utils/roles';
import {
  CandidateDashboard,
  HrDashboard,
  CompanyAdminDashboard,
  CoordinatorDashboard,
  PlatformAdminDashboard,
} from './dashboard/RoleDashboardViews';

const ROLE_VIEWS = {
  candidate: CandidateDashboard,
  hr: HrDashboard,
  company_admin: CompanyAdminDashboard,
  placement_coordinator: CoordinatorDashboard,
  platform_admin: PlatformAdminDashboard,
};

export default function DashboardHome() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getDashboardAnalytics()
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Failed to load dashboard analytics'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  const roleLabel = ROLE_LABELS[user?.role] || 'User';
  const RoleView = ROLE_VIEWS[user?.role];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">Dashboard</h1>
          <p className="mt-0.5 text-xs text-[#737373]">
            {roleLabel} · {user?.name}
          </p>
        </div>

        {user?.role === 'hr' && user?.hrApprovalStatus === 'pending' && (
          <StatusBadge status="pending" label="HR Pending Approval" />
        )}
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#B91C1C]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div role="status" aria-live="polite" className="py-16 text-center text-xs font-mono text-[#737373]">
          Loading real-time analytics...
        </div>
      ) : (
        RoleView && <RoleView kpis={analytics?.kpis || {}} analytics={analytics} />
      )}
    </div>
  );
}
