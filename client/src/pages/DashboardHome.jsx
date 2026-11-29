import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS } from '../utils/roles';
import StatusBadge from '../components/StatusBadge';
import {
  ArrowRight,
  Building2,
  FileCheck2,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Upload,
} from 'lucide-react';

const ROLE_SUMMARIES = {
  candidate: {
    subtitle:
      'Upload received offer letters, review AI fraud analysis, and govern candidate data consent.',
    steps: [
      {
        phase: 'Phase 5',
        title: 'Upload Offer Letter',
        description: 'Submit PDF or image offer letters for SHA-256 hashing and Gemini analysis.',
      },
      {
        phase: 'Phase 6',
        title: 'Duplicate & Collision Checks',
        description: 'Detect reused Offer IDs and conflicting parallel offers.',
      },
      {
        phase: 'Phase 7',
        title: 'Privacy & Consent Engine',
        description: 'Control field-level visibility and approve or revoke HR access requests.',
      },
    ],
  },
  hr: {
    subtitle:
      'Issue official QR-enabled offer letters, verify documents, and request consented candidate details.',
    steps: [
      {
        phase: 'Phase 2',
        title: 'Company Onboarding',
        description: 'Link to a verified company and await Company Admin HR approval.',
      },
      {
        phase: 'Phase 3',
        title: 'Official Offer Issuance',
        description: 'Generate PDF offers with embedded QR codes and SHA-256 hashes.',
      },
      {
        phase: 'Phase 7',
        title: 'Consented Access',
        description: 'Request candidate offer fields with explicit purpose and expiry.',
      },
    ],
  },
  company_admin: {
    subtitle:
      'Register and verify your corporate entity, approve HR users, and monitor company offers.',
    steps: [
      {
        phase: 'Phase 2',
        title: 'Company Profile & Domain',
        description: 'Submit corporate registration details and official email domain.',
      },
      {
        phase: 'Phase 2',
        title: 'HR Approval Queue',
        description: 'Review and approve HR recruiters registering under your organization.',
      },
      {
        phase: 'Phase 9',
        title: 'Company Audit Logs',
        description: 'Track all offer issuance and verification events under your company.',
      },
    ],
  },
  placement_coordinator: {
    subtitle:
      'Monitor aggregated company-wise and branch-wise placement statistics with strict privacy safeguards.',
    steps: [
      {
        phase: 'Phase 11',
        title: 'Aggregated Placement Metrics',
        description: 'Inspect company-wise and branch-wise counts where cohort size >= 5.',
      },
      {
        phase: 'Privacy Rule',
        title: 'Zero Confidential Exposure',
        description: 'Individual candidate offers and salaries are strictly masked from coordinator views.',
      },
      {
        phase: 'Phase 11',
        title: 'Status Outcomes',
        description: 'Track aggregated Accepted, Declined, and Joined distributions.',
      },
    ],
  },
  platform_admin: {
    subtitle:
      'Verify companies, investigate fraud reports, manage the blacklist, and verify audit chain integrity.',
    steps: [
      {
        phase: 'Phase 2',
        title: 'Company Verification Queue',
        description: 'Approve or reject pending company registrations before they issue offers.',
      },
      {
        phase: 'Phase 10',
        title: 'Fraud & Blacklist Governance',
        description: 'Investigate flagged entities, record written reasons, and review appeals.',
      },
      {
        phase: 'Phase 9',
        title: 'Audit Chain Integrity',
        description: 'Recompute SHA-256 hash chains across the global append-only audit log.',
      },
    ],
  },
};

export default function DashboardHome() {
  const { user } = useAuth();
  const roleInfo = ROLE_SUMMARIES[user?.role] || ROLE_SUMMARIES.candidate;
  const roleLabel = ROLE_LABELS[user?.role] || 'User';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E5E5E5]">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#737373]">
            <span>Workspace</span>
            <span className="text-[#E5E5E5]">/</span>
            <span className="text-[#171717] font-medium">{roleLabel}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#171717]">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-[#737373] max-w-2xl">
            {roleInfo.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto px-3 py-2 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          <KeyRound className="w-3.5 h-3.5 text-[#737373]" />
          <span className="text-[#737373]">Account Status:</span>
          <StatusBadge
            status={user?.role === 'hr' && user?.hrApprovalStatus === 'pending' ? 'pending' : 'verified'}
            label={
              user?.role === 'hr' && user?.hrApprovalStatus === 'pending'
                ? 'HR Pending Company Approval'
                : 'Active'
            }
          />
        </div>
      </div>

      {/* Role Workflow Modules */}
      <section className="rounded border border-[#E5E5E5] bg-[#FAFAFA] p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#F97316] font-medium">
              Workspace Modules
            </span>
            <h2 className="mt-0.5 text-base font-semibold text-[#171717]">
              {roleLabel} capabilities
            </h2>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#E5E5E5] text-[#737373]">
            Phase 2 Active
          </span>
        </div>

        {(user?.role === 'company_admin' ||
          user?.role === 'hr' ||
          user?.role === 'platform_admin') && (
          <div className="mb-4 p-4 bg-white border border-[#E5E5E5] rounded flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <span className="font-semibold text-[#171717]">
                {user.role === 'company_admin'
                  ? 'Manage Company Verification & HR Team'
                  : user.role === 'hr'
                  ? 'Complete HR Company Onboarding'
                  : 'Review Pending Company Registrations'}
              </span>
              <p className="text-[#737373] mt-0.5">
                {user.role === 'company_admin'
                  ? 'Submit your corporate domain, upload registration documents, and approve HR users.'
                  : user.role === 'hr'
                  ? 'Link your HR account to a verified company or redeem an invite code.'
                  : 'Inspect company verification documents and approve or reject organizations.'}
              </p>
            </div>
            <Link
              to={
                user.role === 'company_admin'
                  ? '/dashboard/company-admin/team'
                  : user.role === 'hr'
                  ? '/dashboard/hr/onboarding'
                  : '/dashboard/admin/companies'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded transition-colors"
            >
              <span>Open Module</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {roleInfo.steps.map((step, idx) => (
            <div
              key={step.title}
              className="p-5 bg-white border border-[#E5E5E5] rounded flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-mono text-[#737373]">
                    0{idx + 1} · {step.phase}
                  </span>
                  {idx === 0 && <Upload className="w-4 h-4 text-[#737373]" />}
                  {idx === 1 && <Building2 className="w-4 h-4 text-[#737373]" />}
                  {idx === 2 && <ShieldCheck className="w-4 h-4 text-[#737373]" />}
                </div>
                <h3 className="text-sm font-semibold text-[#171717]">{step.title}</h3>
                <p className="mt-1.5 text-xs text-[#737373] leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Account Session Summary */}
      <section className="border border-[#E5E5E5] rounded bg-white">
        <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#737373]" />
            <h3 className="text-sm font-semibold text-[#171717]">
              Authenticated Identity Record
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#737373]">httpOnly JWT</span>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="block text-[#737373] mb-1">Registered Email</span>
            <span className="font-mono text-[#171717]">{user?.email}</span>
          </div>
          <div>
            <span className="block text-[#737373] mb-1">Assigned Role</span>
            <span className="font-medium text-[#171717]">{roleLabel}</span>
          </div>
          <div>
            <span className="block text-[#737373] mb-1">User ID</span>
            <span className="font-mono text-[#171717]">{user?._id}</span>
          </div>
        </div>
      </section>

      {/* Architecture Footer */}
      <div className="pt-4 border-t border-[#E5E5E5] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded border border-[#E5E5E5] bg-[#FAFAFA] flex items-start gap-2.5">
          <Fingerprint className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[#171717]">Backend RBAC Enforced</p>
            <p className="mt-0.5 text-[#737373]">
              Every protected endpoint validates session cookie, role, and ownership.
            </p>
          </div>
        </div>
        <div className="p-4 rounded border border-[#E5E5E5] bg-[#FAFAFA] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[#171717]">Bcrypt Password Security</p>
            <p className="mt-0.5 text-[#737373]">
              Credentials are hashed with bcrypt and never returned in API payloads.
            </p>
          </div>
        </div>
        <div className="p-4 rounded border border-[#E5E5E5] bg-[#FAFAFA] flex items-start gap-2.5">
          <KeyRound className="w-4 h-4 text-[#171717] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[#171717]">Session Isolation</p>
            <p className="mt-0.5 text-[#737373]">
              JWT tokens are stored exclusively in httpOnly cookies.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
