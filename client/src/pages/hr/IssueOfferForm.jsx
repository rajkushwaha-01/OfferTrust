import { useState } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import { issueOfficialOffer } from '../../services/offerService';

export default function IssueOfferForm({ eligibleCompany, onOfferReset, onOfferIssued }) {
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
    onOfferReset();

    if (!compMatches) {
      setFormError('Fixed salary + Variable salary must exactly equal CTC.');
      return;
    }

    setSubmitting(true);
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
      onOfferIssued(offer, dups || []);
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

  return (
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
  );
}
