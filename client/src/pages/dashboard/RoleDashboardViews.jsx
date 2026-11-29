import { lazy } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock } from 'lucide-react';

const StatusBarChart = lazy(() =>
  import('../../components/DashboardCharts').then((m) => ({ default: m.StatusBarChart }))
);
const PlacementOutcomeCharts = lazy(() =>
  import('../../components/DashboardCharts').then((m) => ({ default: m.PlacementOutcomeCharts }))
);

function KpiCard({ label, value, subtext }) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded p-4">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
        {label}
      </span>
      <p className="mt-1.5 font-mono text-2xl font-semibold text-[#171717]">{value}</p>
      {subtext && <p className="mt-1 text-[11px] text-[#737373]">{subtext}</p>}
    </div>
  );
}

export function CandidateDashboard({ kpis, analytics }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Offers" value={kpis.totalOffers ?? 0} />
        <KpiCard label="Verified Offers" value={kpis.verifiedOffers ?? 0} />
        <KpiCard label="Pending Verification" value={kpis.pendingOffers ?? 0} />
        <KpiCard label="Rejected / Suspicious" value={kpis.rejectedOffers ?? 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <StatusBarChart title="Offer Status Summary" data={analytics?.statusDistribution || []} />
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
  );
}

export function HrDashboard({ kpis, analytics }) {
  return (
    <div className="space-y-6">
      {!analytics?.linked && (
        <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
          <span>Link your HR account to a verified company to begin issuing official offers.</span>
          <Link
            to="/dashboard/hr/onboarding"
            className="px-3 py-1.5 bg-[#C2410C] text-white rounded font-medium"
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
  );
}

export function CompanyAdminDashboard({ kpis, analytics }) {
  const auditSummary = analytics?.auditSummary || [];
  return (
    <div className="space-y-6">
      {!analytics?.linked && (
        <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
          <span>Register your company and upload verification documents to get started.</span>
          <Link
            to="/dashboard/company-admin/team"
            className="px-3 py-1.5 bg-[#C2410C] text-white rounded font-medium"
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

      {auditSummary.length > 0 && (
        <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#171717]">Company Audit Activity Summary</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {auditSummary.map((item) => (
              <div key={item.action} className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
                <span className="font-mono text-[10px] text-[#737373]">{item.action}</span>
                <p className="mt-1 font-mono text-base font-semibold text-[#171717]">{item.count}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function CoordinatorDashboard({ kpis, analytics }) {
  const val = (n) => (kpis.suppressed ? '—' : n ?? 0);
  return (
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
          value={val(kpis.totalOffers)}
          subtext={kpis.suppressed ? 'Cohort < 5 suppressed' : undefined}
        />
        <KpiCard label="Accepted" value={val(kpis.accepted)} />
        <KpiCard label="Declined" value={val(kpis.declined)} />
        <KpiCard label="Joined" value={val(kpis.joined)} />
      </div>

      <PlacementOutcomeCharts
        companyStats={analytics?.companyStats || []}
        branchStats={analytics?.branchStats || []}
      />
    </div>
  );
}

export function PlatformAdminDashboard({ kpis, analytics }) {
  return (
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
  );
}
