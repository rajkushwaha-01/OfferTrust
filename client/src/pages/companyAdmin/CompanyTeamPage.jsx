import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Upload,
  UserPlus,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import {
  getCompanyDocumentUrl,
  getMyCompanyWorkspace,
  inviteHrMember,
  reviewHrMember,
  saveCompanyProfile,
} from '../../services/companyService';

export default function CompanyTeamPage() {
  const { refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [hrMembers, setHrMembers] = useState([]);
  const [invites, setInvites] = useState([]);

  // Company form fields
  const [name, setName] = useState('');
  const [officialDomain, setOfficialDomain] = useState('');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState('Enterprise Software');
  const [headquarters, setHeadquarters] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [docFile, setDocFile] = useState(null);

  const [savingCompany, setSavingCompany] = useState(false);
  const [companyMsg, setCompanyMsg] = useState('');
  const [companyErr, setCompanyErr] = useState('');

  // Invite HR fields
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDesignation, setInviteDesignation] = useState('');
  const [inviting, setInviting] = useState(false);
  const [hrMsg, setHrMsg] = useState('');
  const [hrErr, setHrErr] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMyCompanyWorkspace();
      setCompany(data.company);
      setHrMembers(data.hrMembers || []);
      setInvites(data.invites || []);

      if (data.company) {
        setName(data.company.name || '');
        setOfficialDomain(data.company.officialDomain || '');
        setWebsite(data.company.website || '');
        setIndustry(data.company.industry || 'Enterprise Software');
        setHeadquarters(data.company.headquarters || '');
        setRegistrationNumber(data.company.registrationNumber || '');
      }
    } catch (err) {
      setCompanyErr(extractErrorMessage(err, 'Failed to load company workspace'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setCompanyMsg('');
    setCompanyErr('');
    setSavingCompany(true);

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('officialDomain', officialDomain);
      formData.append('website', website);
      formData.append('industry', industry);
      formData.append('headquarters', headquarters);
      formData.append('registrationNumber', registrationNumber);
      if (docFile) {
        formData.append('verificationDocument', docFile);
      }

      const saved = await saveCompanyProfile(formData);
      setCompany(saved);
      setDocFile(null);
      setCompanyMsg('Company details saved and submitted for platform verification.');
      await refreshUser();
      await loadWorkspace();
    } catch (err) {
      setCompanyErr(extractErrorMessage(err, 'Failed to save company profile'));
    } finally {
      setSavingCompany(false);
    }
  };

  const handleInviteHr = async (e) => {
    e.preventDefault();
    setHrMsg('');
    setHrErr('');
    setInviting(true);

    try {
      const invite = await inviteHrMember({
        email: inviteEmail,
        designation: inviteDesignation,
      });
      setInviteEmail('');
      setInviteDesignation('');
      setHrMsg(`Invite created: ${invite.inviteCode}`);
      await loadWorkspace();
    } catch (err) {
      setHrErr(extractErrorMessage(err, 'Failed to invite HR recruiter'));
    } finally {
      setInviting(false);
    }
  };

  const handleReviewHr = async (userId, status) => {
    setHrMsg('');
    setHrErr('');
    try {
      await reviewHrMember(userId, status);
      setHrMsg(`HR member marked as ${status}.`);
      await loadWorkspace();
    } catch (err) {
      setHrErr(extractErrorMessage(err, 'Failed to update HR status'));
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 2000);
    } catch (_err) {
      // Clipboard fallback ignored
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs font-mono text-[#737373]">
        Loading company workspace...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Company Profile &amp; HR Team
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Register your organization, validate your official domain, and approve HR recruiters.
          </p>
        </div>

        {/* Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-medium text-[#737373]">Verification Status:</span>
            {company ? (
              <StatusBadge status={company.verificationStatus} />
            ) : (
              <StatusBadge status="pending" label="Not Registered" />
            )}

            {company?.officialDomain && (
              <>
                <span className="text-[#E5E5E5]">|</span>
                <span className="text-[#737373]">Official Domain:</span>
                <span className="px-2 py-0.5 rounded border border-[#E5E5E5] bg-white font-mono text-[11px] text-[#171717]">
                  {company.officialDomain}
                </span>
              </>
            )}

            {company?.entityCode && (
              <>
                <span className="text-[#E5E5E5]">|</span>
                <span className="font-mono text-[11px] text-[#737373]">
                  {company.entityCode}
                </span>
              </>
            )}
          </div>

          {company?.verificationDocument?.originalName && (
            <a
              href={getCompanyDocumentUrl(company._id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171717] hover:text-[#F97316] transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#737373]" />
              <span className="font-mono text-[11px]">
                {company.verificationDocument.originalName}
              </span>
              <Download className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {company?.verificationStatus === 'rejected' && company?.decisionReason && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-medium">Verification Rejected:</span>{' '}
              {company.decisionReason}
            </div>
          </div>
        )}
      </div>

      {/* Registration / Profile Card */}
      <section className="bg-white border border-[#E5E5E5] rounded">
        <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#171717]">
              Company Registration &amp; Profile
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Only platform-verified companies can authorize HR users to issue official offers.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveCompany} className="p-6 space-y-5">
          {companyMsg && (
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{companyMsg}</span>
            </div>
          )}
          {companyErr && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{companyErr}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Legal Company Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Acme Systems Pvt Ltd"
                className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Official Domain (no free providers)
              </label>
              <input
                type="text"
                required
                value={officialDomain}
                onChange={(e) => setOfficialDomain(e.target.value)}
                placeholder="acme.com"
                className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Website URL
              </label>
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://acme.com"
                className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Industry
              </label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              >
                <option value="Enterprise Software">Enterprise Software</option>
                <option value="Financial Technology">Financial Technology</option>
                <option value="Healthcare & Biotech">Healthcare &amp; Biotech</option>
                <option value="E-Commerce & Retail">E-Commerce &amp; Retail</option>
                <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                <option value="Consulting & Services">Consulting &amp; Services</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Headquarters Location
              </label>
              <input
                type="text"
                value={headquarters}
                onChange={(e) => setHeadquarters(e.target.value)}
                placeholder="Bengaluru, India"
                className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Registration / CIN / Tax ID
              </label>
              <input
                type="text"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                placeholder="CIN-U72900KA2021PTC104829"
                className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Verification Document (PDF, PNG, JPG — max 10MB)
            </label>
            <label className="flex flex-col items-center justify-center gap-1.5 px-6 py-5 border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] hover:bg-[#F4F4F5] cursor-pointer transition-colors">
              <Upload className="w-5 h-5 text-[#737373]" />
              <span className="text-xs font-medium text-[#171717]">
                {docFile
                  ? docFile.name
                  : company?.verificationDocument?.originalName
                  ? `Replace current document (${company.verificationDocument.originalName})`
                  : 'Select incorporation certificate or registration proof'}
              </span>
              <span className="text-[11px] text-[#737373]">
                Stored securely with SHA-256 hash; never publicly exposed
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingCompany}
              className="px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
            >
              {savingCompany ? 'Saving...' : 'Save & Submit for Verification'}
            </button>
          </div>
        </form>
      </section>

      {/* HR Onboarding & Team Access */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#171717]">
              HR Onboarding &amp; Team Access
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Invite HR recruiters using your official domain or approve pending affiliation requests.
            </p>
          </div>

          {company && (
            <form onSubmit={handleInviteHr} className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder={`hr@${company.officialDomain}`}
                className="w-48 h-8 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
              <input
                type="text"
                value={inviteDesignation}
                onChange={(e) => setInviteDesignation(e.target.value)}
                placeholder="Designation"
                className="w-40 h-8 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
              <button
                type="submit"
                disabled={inviting}
                className="h-8 px-3 bg-[#171717] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-medium rounded inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{inviting ? 'Inviting...' : 'Generate Invite'}</span>
              </button>
            </form>
          )}
        </div>

        {hrMsg && (
          <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#16A34A]">
            {hrMsg}
          </div>
        )}
        {hrErr && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
            {hrErr}
          </div>
        )}

        {/* HR Members Table */}
        <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  <th className="py-2.5 px-4">HR Name</th>
                  <th className="py-2.5 px-4">Official Email</th>
                  <th className="py-2.5 px-4">Designation</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-xs">
                {!company ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#737373]">
                      Register your company first to manage HR recruiters.
                    </td>
                  </tr>
                ) : hrMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#737373]">
                      No HR recruiters have requested access or redeemed an invite yet.
                    </td>
                  </tr>
                ) : (
                  hrMembers.map((member) => (
                    <tr key={member._id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-medium text-[#171717]">
                        {member.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#525252]">
                        {member.email}
                      </td>
                      <td className="py-3 px-4 text-[#737373]">
                        {member.profile?.designation || 'HR Recruiter'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={member.hrApprovalStatus} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {member.hrApprovalStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleReviewHr(member._id, 'approved')}
                              className="px-2.5 py-1 text-[11px] font-medium bg-[#171717] hover:bg-[#262626] text-white rounded"
                            >
                              Approve
                            </button>
                          )}
                          {member.hrApprovalStatus !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleReviewHr(member._id, 'rejected')}
                              className="px-2.5 py-1 text-[11px] font-medium border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] rounded"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Invites */}
        {invites.length > 0 && (
          <div className="bg-white border border-[#E5E5E5] rounded p-4">
            <h3 className="text-xs font-semibold text-[#171717] mb-3">
              Recent HR Invite Codes
            </h3>
            <div className="space-y-2">
              {invites.map((inv) => (
                <div
                  key={inv._id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[#171717]">{inv.email}</span>
                    <span className="text-[#737373]">{inv.designation}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-0.5 bg-white border border-[#E5E5E5] rounded font-mono text-[11px]">
                      {inv.inviteCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyCode(inv.inviteCode)}
                      className="p-1 text-[#737373] hover:text-[#171717]"
                      title="Copy invite code"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {copiedCode === inv.inviteCode && (
                      <span className="text-[10px] text-[#16A34A]">Copied</span>
                    )}
                    <StatusBadge
                      status={inv.status === 'accepted' ? 'approved' : inv.status}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
