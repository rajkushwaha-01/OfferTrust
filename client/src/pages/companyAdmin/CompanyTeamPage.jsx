import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, Download, FileText } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import CompanyProfileForm from './CompanyProfileForm';
import HrTeamSection from './HrTeamSection';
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
      if (docFile) formData.append('verificationDocument', docFile);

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
      const invite = await inviteHrMember({ email: inviteEmail, designation: inviteDesignation });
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
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Company Profile &amp; HR Team
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Register your organization, validate your official domain, and approve HR recruiters.
          </p>
        </div>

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
                <span className="font-mono text-[11px] text-[#737373]">{company.entityCode}</span>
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
              <span className="font-medium">Verification Rejected:</span> {company.decisionReason}
            </div>
          </div>
        )}
      </div>

      <CompanyProfileForm
        company={company}
        fields={{ name, officialDomain, website, industry, headquarters, registrationNumber }}
        setters={{
          setName,
          setOfficialDomain,
          setWebsite,
          setIndustry,
          setHeadquarters,
          setRegistrationNumber,
        }}
        docFile={docFile}
        setDocFile={setDocFile}
        savingCompany={savingCompany}
        companyMsg={companyMsg}
        companyErr={companyErr}
        onSubmit={handleSaveCompany}
      />

      <HrTeamSection
        company={company}
        hrMembers={hrMembers}
        invites={invites}
        inviteEmail={inviteEmail}
        setInviteEmail={setInviteEmail}
        inviteDesignation={inviteDesignation}
        setInviteDesignation={setInviteDesignation}
        inviting={inviting}
        hrMsg={hrMsg}
        hrErr={hrErr}
        copiedCode={copiedCode}
        onInviteHr={handleInviteHr}
        onReviewHr={handleReviewHr}
        onCopyCode={copyCode}
      />
    </div>
  );
}
