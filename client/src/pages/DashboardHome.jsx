import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { getDashboardAnalytics } from '../services/analyticsService';
import { ROLE_LABELS } from '../utils/roles';

function KpiCard({ label, value, subtext }) {
  return (
    <div className="p-4 bg-white border border-[#E5E5E5] rounded">
      <span className="text-[11px] text-[#737373]">{label}</span>
      <p className="mt-1 text-2xl font-semibold font-mono text-[#171717]">
        {value}
      </p>
      {subtext && <p className="mt-0.5 text-[11px] text-[#737373]">{subtext}</p>}
    </div>
  );
}

function StatusBarChart({ title, data, dataKey = 'count', xKey = 'status', color = '#F97316' }) {
  const hasData = (data || []).some((d) => Number(d[dataKey]) > 0);

  return (
    <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
      <h2 className="text-sm font-semibold text-[#171717]">{title}</h2>
      {!hasData ? (
        <div className="h-56 flex items-center justify-center text-xs text-[#737373] border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA]">
          No recorded data yet for this chart.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
              <XAxis
                dataKey={xKey}
                tick={{ fontSize: 11, fill: '#737373' }}
                axisLine={{ stroke: '#E5E5E5' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#737373' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E5E5E5',
                  fontSize: '12px',
                  borderRadius: '4px',
                }}
              />
              <Bar dataKey={dataKey} fill={color} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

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
  const kpis = analytics?.kpis || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5E5E5] flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#737373]">
            <span>Workspace</span>
            <span className="text-[#E5E5E5]">/</span>
            <span className="text-[#171717] font-medium">{roleLabel}</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#171717]">
            Welcome, {user?.name}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
          <StatusBadge
            status={
              user?.role === 'hr' && user?.hrApprovalStatus === 'pending'
                ? 'pending'
                : 'verified'
            }
            label={
              user?.role === 'hr' && user?.hrApprovalStatus === 'pending'
                ? 'HR Pending Approval'
                : 'Active'
            }
          />
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs font-mono text-[#737373]">
          Loading real-time analytics...
        </div>
      ) : (
        <>
          {/* CANDIDATE DASHBOARD */}
          {user?.role === 'candidate' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Total Offers" value={kpis.totalOffers ?? 0} />
                <KpiCard label="Verified Offers" value={kpis.verifiedOffers ?? 0} />
                <KpiCard label="Pending Verification" value={kpis.pendingOffers ?? 0} />
                <KpiCard label="Rejected / Suspicious" value={kpis.rejectedOffers ?? 0} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2">
                  <StatusBarChart
                    title="Offer Status Summary"
                    data={analytics?.statusDistribution || []}
                  />
                </div>
                <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#171717]">Quick Actions</h2>
                  <Link
                    to="/dashboard/candidate/verify"
                    className="flex items-center justify-between p-3 border border-[#E5E5E5] hover:border-[#F97316] rounded text-xs font-medium"
                  >
                    <span>Upload &amp; Verify Offer</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#F97316]" />
                  </Link>
                  <Link
                    to="/dashboard/candidate/offers"
                    className="flex items-center justify-between p-3 border border-[#E5E5E5] hover:border-[#171717] rounded text-xs font-medium"
                  >
                    <span>View &amp; Compare My Offers</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/dashboard/candidate/privacy"
                    className="flex items-center justify-between p-3 border border-[#E5E5E5] hover:border-[#171717] rounded text-xs font-medium"
                  >
                    <span>Manage Privacy &amp; Consent</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* HR DASHBOARD */}
          {user?.role === 'hr' && (
            <div className="space-y-6">
              {!analytics?.linked && (
                <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded flex flex-wrap items-center justify-between gap-3 text-xs text-[#D97706]">
                  <span>
                    Link your HR account to a verified company to begin issuing official offers.
                  </span>
                  <Link
                    to="/dashboard/hr/onboarding"
                    className="px-3 py-1.5 bg-[#F97316] text-white rounded font-medium"
                  >
                    Complete Onboarding
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label="Issued Offers" value={kpis.issuedOffers ?? 0} />
                <KpiCard label="Verified Offers" value={kpis.verifiedOffers ?? 0} />
                <KpiCard label="Pending Reviews" value={kpis.pendingReviews ?? 0} />
              </div>

              <StatusBarChart
                title="Company Offer Status Distribution"
                data={analytics?.statusDistribution || []}
              />
            </div>
          )}

          {/* COMPANY ADMIN DASHBOARD */}
          {user?.role === 'company_admin' && (
            <div className="space-y-6">
              {!analytics?.linked && (
                <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded flex flex-wrap items-center justify-between gap-3 text-xs text-[#D97706]">
                  <span>
                    Register your company and upload verification documents to get started.
                  </span>
                  <Link
                    to="/dashboard/company-admin/team"
                    className="px-3 py-1.5 bg-[#F97316] text-white rounded font-medium"
                  >
                    Register Company
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Issued Offers" value={kpis.totalOffers ?? 0} />
                <KpiCard label="Verified Offers" value={kpis.verifiedOffers ?? 0} />
                <KpiCard
                  label="Approved HR Users"
                  value={kpis.approvedHr ?? 0}
                  subtext={`${kpis.pendingHr ?? 0} pending approval`}
                />
                <KpiCard label="Company Audit Events" value={kpis.totalAuditEvents ?? 0} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <StatusBarChart
                  title="Company Offer Status Distribution"
                  data={analytics?.statusDistribution || []}
                />
                <StatusBarChart
                  title="HR Issuance Activity"
                  data={analytics?.hrActivity || []}
                  dataKey="offersIssued"
                  xKey="hrName"
                  color="#171717"
                />
              </div>

              {(analytics?.auditSummary || []).length > 0 && (
                <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#171717]">
                    Company Audit Activity Summary
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {analytics.auditSummary.map((item) => (
                      <div
                        key={item.action}
                        className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded"
                      >
                        <span className="font-mono text-[10px] text-[#737373]">
                          {item.action}
                        </span>
                        <p className="mt-1 font-mono text-base font-semibold text-[#171717]">
                          {item.count}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PLACEMENT COORDINATOR DASHBOARD */}
          {user?.role === 'placement_coordinator' && (
            <div className="space-y-6">
              <div className="p-4 bg-[#FAFAFA] border border-[#E5E5E5] rounded flex items-start gap-2.5 text-xs text-[#525252]">
                <Lock className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#171717]">
                    Privacy Threshold Active (Minimum Group Size: {analytics?.minGroupSize ?? 5} Offers)
                  </span>
                  <p className="mt-0.5 text-[#737373]">
                    Aggregated groups with fewer than 5 offers are suppressed to protect student and company confidentiality. Suppressed: {analytics?.suppressedCompanyGroups ?? 0} company group(s), {analytics?.suppressedBranchGroups ?? 0} branch group(s).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  label="Total Official Offers"
                  value={kpis.suppressed ? '—' : kpis.totalOffers ?? 0}
                  subtext={kpis.suppressed ? 'Cohort < 5 suppressed' : undefined}
                />
                <KpiCard
                  label="Accepted"
                  value={kpis.suppressed ? '—' : kpis.accepted ?? 0}
                />
                <KpiCard
                  label="Declined"
                  value={kpis.suppressed ? '—' : kpis.declined ?? 0}
                />
                <KpiCard
                  label="Joined"
                  value={kpis.suppressed ? '—' : kpis.joined ?? 0}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-[#171717]">
                    Company-Wise Outcomes (5+ Offers)
                  </h2>
                  {(analytics?.companyStats || []).length === 0 ? (
                    <div className="h-56 flex items-center justify-center text-xs text-[#737373] border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] px-4 text-center">
                      No company has reached the 5-offer privacy threshold yet.
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.companyStats}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                          <XAxis dataKey="companyName" tick={{ fontSize: 11, fill: '#737373' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#737373' }} />
                          <Tooltip />
                          <Bar dataKey="accepted" fill="#16A34A" name="Accepted" />
                          <Bar dataKey="joined" fill="#F97316" name="Joined" />
                          <Bar dataKey="declined" fill="#DC2626" name="Declined" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-[#171717]">
                    Branch-Wise Outcomes (5+ Offers)
                  </h2>
                  {(analytics?.branchStats || []).length === 0 ? (
                    <div className="h-56 flex items-center justify-center text-xs text-[#737373] border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] px-4 text-center">
                      No branch has reached the 5-offer privacy threshold yet.
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.branchStats}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                          <XAxis dataKey="branch" tick={{ fontSize: 11, fill: '#737373' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#737373' }} />
                          <Tooltip />
                          <Bar dataKey="accepted" fill="#16A34A" name="Accepted" />
                          <Bar dataKey="joined" fill="#F97316" name="Joined" />
                          <Bar dataKey="declined" fill="#DC2626" name="Declined" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PLATFORM ADMIN DASHBOARD */}
          {user?.role === 'platform_admin' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  label="Total Companies"
                  value={kpis.totalCompanies ?? 0}
                  subtext={`${kpis.verifiedCompanies ?? 0} verified · ${kpis.pendingCompanies ?? 0} pending`}
                />
                <KpiCard
                  label="Total Offers"
                  value={kpis.totalOffers ?? 0}
                  subtext={`${kpis.issuedOffers ?? 0} issued · ${kpis.uploadedOffers ?? 0} uploaded`}
                />
                <KpiCard
                  label="Fraud Reports"
                  value={kpis.totalFraudReports ?? 0}
                  subtext={`${kpis.pendingFraudReports ?? 0} open · ${kpis.confirmedFraudReports ?? 0} confirmed`}
                />
                <KpiCard
                  label="Blacklist Entries"
                  value={kpis.activeBlacklist ?? 0}
                  subtext={`${kpis.revokedBlacklist ?? 0} revoked`}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <StatusBarChart
                  title="Verification Funnel"
                  data={analytics?.verificationFunnel || []}
                  xKey="stage"
                  color="#F97316"
                />
                <StatusBarChart
                  title="Company Verification Breakdown"
                  data={analytics?.companyBreakdown || []}
                  xKey="status"
                  color="#171717"
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
