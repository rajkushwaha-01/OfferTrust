import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Search,
  ShieldCheck,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import {
  getMyCompanyWorkspace,
  listCompaniesForHr,
  redeemHrInvite,
  requestHrCompanyLink,
} from '../../services/companyService';

export default function HrOnboardingPage() {
  const { user, refreshUser } = useAuth();
  const [company, setCompany] = useState(null);
  const [directory, setDirectory] = useState([]);
  const [search, setSearch] = useState('');
  const [designation, setDesignation] = useState(user?.profile?.designation || '');
  const [inviteCode, setInviteCode] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [workspace, companies] = await Promise.all([
        getMyCompanyWorkspace(),
        listCompaniesForHr(''),
      ]);
      setCompany(workspace.company);
      setDirectory(companies);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load onboarding workspace'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = async (e) => {
    e.preventDefault();
    try {
      const companies = await listCompaniesForHr(search);
      setDirectory(companies);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to search companies'));
    }
  };

  const handleRequestLink = async (companyId) => {
    setSuccess('');
    setError('');
    setSubmitting(true);
    try {
      await requestHrCompanyLink({ companyId, designation });
      setSuccess('Affiliation request submitted. Awaiting Company Admin approval.');
      await refreshUser();
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit affiliation request'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemInvite = async (e) => {
    e.preventDefault();
    setSuccess('');
    setError('');
    setSubmitting(true);
    try {
      await redeemHrInvite(inviteCode);
      setInviteCode('');
      setSuccess('Invite redeemed! Your HR account is now linked and approved.');
      await refreshUser();
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to redeem invite code'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs font-mono text-[#737373]">
        Loading HR onboarding...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5]">
        <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
          HR Onboarding &amp; Company Link
        </h1>
        <p className="mt-1 text-xs text-[#737373]">
          Connect your HR account to a verified organization before issuing official offers.
        </p>
      </div>

      {/* Dual Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 bg-white border border-[#E5E5E5] rounded space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#737373]">
              HR Account Approval
            </span>
            <StatusBadge
              status={user?.companyId ? user.hrApprovalStatus : 'pending'}
              label={user?.companyId ? undefined : 'Unlinked'}
            />
          </div>
          <p className="text-sm font-semibold text-[#171717]">
            {user?.hrApprovalStatus === 'approved'
              ? 'Approved to act on behalf of company'
              : user?.companyId
              ? 'Awaiting Company Admin Approval'
              : 'No Organization Linked'}
          </p>
          <p className="text-xs text-[#737373]">
            Registered Email: <span className="font-mono">{user?.email}</span>
          </p>
        </div>

        <div className="p-5 bg-white border border-[#E5E5E5] rounded space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#737373]">
              Linked Organization Status
            </span>
            {company ? (
              <StatusBadge status={company.verificationStatus} />
            ) : (
              <StatusBadge status="expired" label="None" />
            )}
          </div>
          <p className="text-sm font-semibold text-[#171717]">
            {company ? company.name : 'Select a company or redeem an invite'}
          </p>
          <p className="text-xs text-[#737373]">
            {company
              ? `Official domain: ${company.officialDomain}`
              : 'Only approved HR users in platform-verified companies can issue offers.'}
          </p>
        </div>
      </div>

      {success && (
        <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Search & Link Company */}
        <div className="lg:col-span-2 bg-white border border-[#E5E5E5] rounded p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#F97316]" />
            <h2 className="text-sm font-semibold text-[#171717]">
              Request Company Affiliation
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1">
                Your Designation
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Talent Acquisition Lead"
                className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>

            <form onSubmit={handleSearch}>
              <label className="block text-xs font-medium text-[#171717] mb-1">
                Search Companies
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name or domain..."
                    className="w-full h-9 pl-8 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-3 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium rounded"
                >
                  Filter
                </button>
              </div>
            </form>
          </div>

          <div className="border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
            {directory.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#737373]">
                No registered companies matched your search.
              </div>
            ) : (
              directory.map((item) => {
                const isCurrent = company?._id === item._id;
                return (
                  <div
                    key={item._id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAFAFA]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#171717]">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[#525252]">
                          {item.officialDomain}
                        </span>
                        <StatusBadge status={item.verificationStatus} />
                      </div>
                      <p className="text-[11px] text-[#737373] mt-1">
                        {item.industry || 'Corporate'} · {item.headquarters || 'Location unspecified'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={submitting || isCurrent}
                      onClick={() => handleRequestLink(item._id)}
                      className="px-3 py-1.5 bg-[#F97316] hover:bg-[#EA580C] disabled:bg-[#E5E5E5] disabled:text-[#737373] text-white text-xs font-medium rounded transition-colors"
                    >
                      {isCurrent ? 'Linked' : 'Request Link'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Redeem Invite Code + Info */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#171717]" />
              <h2 className="text-sm font-semibold text-[#171717]">
                Redeem Invite Code
              </h2>
            </div>
            <p className="text-xs text-[#737373]">
              If your Company Admin generated an invite for your email, enter the code below for instant approval.
            </p>
            <form onSubmit={handleRedeemInvite} className="space-y-3">
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="OT-INV-XXXX-XXXX"
                className="w-full h-9 px-3 text-xs font-mono uppercase border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-9 bg-[#171717] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
              >
                Redeem Invite
              </button>
            </form>
          </div>

          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171717]">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              <span>Domain Validation Policy</span>
            </div>
            <p className="text-xs text-[#737373] leading-relaxed">
              OfferTrust enforces corporate domain matching so unverified or personal email accounts cannot issue official offers under a company brand.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
