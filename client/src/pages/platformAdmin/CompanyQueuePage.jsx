import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Search,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import {
  getCompanyDocumentUrl,
  listCompaniesAdmin,
  reviewCompanyAdmin,
} from '../../services/companyService';

export default function CompanyQueuePage() {
  const [companies, setCompanies] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, verified: 0, rejected: 0, all: 0 });
  const [statusFilter, setStatusFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [decisionReason, setDecisionReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      const data = await listCompaniesAdmin(statusFilter, search);
      setCompanies(data.companies || []);
      setCounts(data.counts || { pending: 0, verified: 0, rejected: 0, all: 0 });
      if (data.companies?.length > 0) {
        setSelected((prev) =>
          prev
            ? data.companies.find((c) => c._id === prev._id) || data.companies[0]
            : data.companies[0]
        );
      } else {
        setSelected(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load verification queue'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = async (status) => {
    if (!selected) return;
    setError('');
    setMessage('');
    if (decisionReason.trim().length < 3) {
      setError('Please enter a written decision reason (minimum 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await reviewCompanyAdmin(selected._id, {
        status,
        decisionReason,
      });
      setMessage(`${updated.name} marked as ${updated.verificationStatus}.`);
      setDecisionReason('');
      await loadQueue();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit decision'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5]">
        <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
          Company Verification Queue
        </h1>
        <p className="mt-1 text-xs text-[#737373]">
          Review legal entity documents and domain alignment before granting official offer issuance rights.
        </p>

        {/* Real DB Metric Strip */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { key: 'all', label: 'Total Registered', value: counts.all },
            { key: 'pending', label: 'Pending Review', value: counts.pending },
            { key: 'verified', label: 'Verified', value: counts.verified },
            { key: 'rejected', label: 'Rejected', value: counts.rejected },
          ].map((stat) => (
            <div
              key={stat.key}
              className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded"
            >
              <span className="text-[11px] text-[#737373]">{stat.label}</span>
              <p className="mt-1 text-xl font-semibold font-mono text-[#171717]">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {[
            { id: 'pending', label: `Pending (${counts.pending})` },
            { id: 'verified', label: `Verified (${counts.verified})` },
            { id: 'rejected', label: `Rejected (${counts.rejected})` },
            { id: 'all', label: `All (${counts.all})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373] hover:text-[#171717]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter company or domain..."
            className="w-full h-8 pl-8 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>

      {message && (
        <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Queue Table */}
        <div className="xl:col-span-2 bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  <th className="py-2.5 px-4">Company</th>
                  <th className="py-2.5 px-4">Domain</th>
                  <th className="py-2.5 px-4">Admin</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#737373]">
                      Loading queue...
                    </td>
                  </tr>
                ) : companies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#737373]">
                      No companies found in this status filter.
                    </td>
                  </tr>
                ) : (
                  companies.map((c) => {
                    const active = selected?._id === c._id;
                    return (
                      <tr
                        key={c._id}
                        onClick={() => setSelected(c)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-[#FFF7ED]' : 'hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#171717]">{c.name}</div>
                          <div className="font-mono text-[10px] text-[#737373]">
                            {c.entityCode}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                          {c.officialDomain}
                        </td>
                        <td className="py-3 px-4 text-[#525252]">
                          {c.adminId?.email || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={c.verificationStatus} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Review Dossier */}
        <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
          {!selected ? (
            <div className="py-10 text-center text-xs text-[#737373]">
              Select a company from the table to inspect details and record a decision.
            </div>
          ) : (
            <>
              <div className="pb-3 border-b border-[#E5E5E5] flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] text-[#737373]">
                    {selected.entityCode}
                  </span>
                  <h2 className="text-sm font-semibold text-[#171717]">
                    {selected.name}
                  </h2>
                </div>
                <StatusBadge status={selected.verificationStatus} />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#737373]">Official Domain</span>
                  <span className="font-mono text-[#171717]">
                    {selected.officialDomain}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#737373]">Admin Email Match</span>
                  <span
                    className={`font-medium ${
                      selected.adminDomainAligned
                        ? 'text-[#16A34A]'
                        : 'text-[#D97706]'
                    }`}
                  >
                    {selected.adminDomainAligned ? 'Aligned' : 'Mismatch'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#737373]">Registration / CIN</span>
                  <span className="font-mono text-[#171717]">
                    {selected.registrationNumber || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#737373]">Headquarters</span>
                  <span className="text-[#171717]">{selected.headquarters || '—'}</span>
                </div>
              </div>

              {selected.verificationDocument?.originalName && (
                <a
                  href={getCompanyDocumentUrl(selected._id)}
                  className="flex items-center justify-between p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-xs hover:border-[#171717] transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#F97316] shrink-0" />
                    <span className="truncate font-mono text-[11px]">
                      {selected.verificationDocument.originalName}
                    </span>
                  </span>
                  <Download className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                </a>
              )}

              <div className="pt-2 border-t border-[#E5E5E5] space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1">
                    Written Decision Reason (Required)
                  </label>
                  <textarea
                    rows={3}
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="Record verification findings or rejection reason..."
                    className="w-full p-2.5 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('verified')}
                    className="flex-1 h-9 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
                  >
                    Approve Company
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('rejected')}
                    className="px-3 h-9 border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-60 text-xs font-medium rounded transition-colors"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
