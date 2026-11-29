import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Fingerprint,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import DuplicateWarningsPanel from '../../components/DuplicateWarningsPanel';
import { extractErrorMessage } from '../../services/api';
import {
  checkIssuanceEligibility,
  getOfferPdfUrl,
  issueOfficialOffer,
} from '../../services/offerService';

export default function IssueOfferPage() {
  const [checking, setChecking] = useState(true);
  const [eligibleCompany, setEligibleCompany] = useState(null);
  const [eligibilityError, setEligibilityError] = useState('');

  // Form state
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidateName, setCandidateName] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [location, setLocation] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [ctc, setCtc] = useState('');
  const [fixedSalary, setFixedSalary] = useState('');
  const [variableSalary, setVariableSalary] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [issuedOffer, setIssuedOffer] = useState(null);
  const [duplicateWarnings, setDuplicateWarnings] = useState([]);

  useEffect(() => {
    let active = true;
    checkIssuanceEligibility()
      .then((res) => {
        if (active) setEligibleCompany(res.company);
      })
      .catch((err) => {
        if (active) {
          setEligibilityError(
            extractErrorMessage(
              err,
              'Your company or HR account is not yet verified to issue offers.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const numCtc = Number(ctc || 0);
  const numFixed = Number(fixedSalary || 0);
  const numVar = Number(variableSalary || 0);
  const hasCompInputs = ctc !== '' || fixedSalary !== '' || variableSalary !== '';
  const compMatches =
    ctc !== '' &&
    fixedSalary !== '' &&
    variableSalary !== '' &&
    Math.abs(numFixed + numVar - numCtc) < 0.01;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setIssuedOffer(null);

    if (!compMatches) {
      setFormError('Fixed salary + Variable salary must exactly equal CTC.');
      return;
    }

    setSubmitting(true);
    setDuplicateWarnings([]);
    try {
      const { offer, duplicateWarnings: dups } = await issueOfficialOffer({
        candidateEmail,
        candidateName,
        jobRole,
        location,
        currency,
        ctc: numCtc,
        fixedSalary: numFixed,
        variableSalary: numVar,
        joiningDate,
        expiryDate,
      });
      setIssuedOffer(offer);
      setDuplicateWarnings(dups || []);
      setCandidateEmail('');
      setCandidateName('');
      setJobRole('');
      setLocation('');
      setCtc('');
      setFixedSalary('');
      setVariableSalary('');
      setJoiningDate('');
      setExpiryDate('');
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to issue offer'));
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="py-16 text-center text-xs font-mono text-[#737373]">
        Checking company verification &amp; HR issuance eligibility...
      </div>
    );
  }

  if (!eligibleCompany) {
    return (
      <div className="max-w-xl border border-[#E5E5E5] rounded bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#D97706]">
          <AlertCircle className="w-5 h-5" />
          <h1 className="text-base font-semibold text-[#171717]">
            Offer Issuance Locked
          </h1>
        </div>
        <p className="text-xs text-[#525252] leading-relaxed">{eligibilityError}</p>
        <p className="text-xs text-[#737373]">
          To issue official offers, your HR seat must be approved by your Company Admin
          and your company must be verified by a Platform Admin.
        </p>
        <Link
          to="/dashboard/hr/onboarding"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded"
        >
          <span>View Onboarding Status</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
              Issue Official Offer
            </h1>
            <StatusBadge
              status="verified"
              label={`${eligibleCompany.name} • Verified`}
            />
          </div>
          <p className="mt-1 text-xs text-[#737373]">
            Generate a QR-enabled official offer letter with SHA-256 integrity hash and audit log record.
          </p>
        </div>

        <Link
          to="/dashboard/hr/offers"
          className="px-3 py-1.5 text-xs font-medium border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded"
        >
          View Offer Register
        </Link>
      </div>

      {issuedOffer && (
        <div className="p-5 bg-[#F0FDF4] border border-[#BBF7D0] rounded space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Offer Issued: {issuedOffer.offerId}</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={getOfferPdfUrl(issuedOffer.offerId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium rounded"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Offer PDF</span>
              </a>
              <Link
                to={`/verify/${issuedOffer.offerId}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium text-[#171717] rounded"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Public Verify</span>
              </Link>
            </div>
          </div>
          <div className="text-xs font-mono text-[#171717] break-all">
            SHA-256: {issuedOffer.document?.sha256Hash}
          </div>
          {duplicateWarnings.length > 0 && (
            <div className="pt-2">
              <DuplicateWarningsPanel duplicates={duplicateWarnings} />
            </div>
          )}
        </div>
      )}

      {/* Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white border border-[#E5E5E5] rounded p-6">
          {formError && (
            <div className="mb-5 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Candidate & Role */}
            <div className="space-y-4">
              <h2 className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
                Candidate &amp; Role Details
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Candidate Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={candidateEmail}
                    onChange={(e) => setCandidateEmail(e.target.value)}
                    placeholder="candidate@example.com"
                    className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Candidate Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="Candidate name"
                    className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Job Role *
                  </label>
                  <input
                    type="text"
                    required
                    value={jobRole}
                    onChange={(e) => setJobRole(e.target.value)}
                    placeholder="Software Engineer"
                    className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Issuing Company
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      readOnly
                      value={eligibleCompany.name}
                      className="w-full h-9 pl-3 pr-8 text-xs bg-[#FAFAFA] text-[#525252] border border-[#E5E5E5] rounded cursor-not-allowed"
                    />
                    <Lock className="w-3.5 h-3.5 text-[#737373] absolute right-2.5" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Work Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Bengaluru, India (Hybrid)"
                    className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  >
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="h-px bg-[#E5E5E5]" />

            {/* Compensation */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
                  Compensation Breakdown
                </h2>
                {hasCompInputs && (
                  <StatusBadge
                    status={compMatches ? 'verified' : 'rejected'}
                    label={
                      compMatches
                        ? 'Fixed + Variable = CTC'
                        : `Sum (${(numFixed + numVar).toLocaleString()}) != CTC (${numCtc.toLocaleString()})`
                    }
                  />
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Total CTC *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={ctc}
                    onChange={(e) => setCtc(e.target.value)}
                    placeholder="1800000"
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Fixed Salary *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={fixedSalary}
                    onChange={(e) => setFixedSalary(e.target.value)}
                    placeholder="1500000"
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Variable Salary *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={variableSalary}
                    onChange={(e) => setVariableSalary(e.target.value)}
                    placeholder="300000"
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            </div>

            <div className="h-px bg-[#E5E5E5]" />

            {/* Dates */}
            <div className="space-y-4">
              <h2 className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
                Effective Dates
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Joining Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Offer Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
              >
                {submitting
                  ? 'Generating Offer & PDF...'
                  : 'Issue Official Offer & Generate PDF'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Issuance Pipeline */}
        <aside className="bg-[#FAFAFA] border border-[#E5E5E5] rounded p-5 space-y-4">
          <h2 className="text-xs font-semibold text-[#171717]">
            Issuance Output Pipeline
          </h2>
          <p className="text-xs text-[#737373] leading-relaxed">
            Submitting this form executes the following cryptographic and audit steps synchronously:
          </p>
          <ul className="space-y-3 text-xs text-[#525252]">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Assigns a unique Offer ID (`OT-YYYY-XXXXXX`).</span>
            </li>
            <li className="flex items-start gap-2.5">
              <QrCode className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Generates a QR code linking to `/verify/:offerId`.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Renders an official PDF offer letter via PDFKit.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Fingerprint className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Computes and stores the SHA-256 document hash.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>Notifies the candidate and appends a hash-chained audit entry.</span>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
