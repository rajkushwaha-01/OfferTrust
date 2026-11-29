import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Download, Eye, Plus, Search, X } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import VerificationReportView from '../../components/VerificationReportView';
import { extractErrorMessage } from '../../services/api';
import {
  getMyOffers,
  getOfferPdfUrl,
  updateOfferStatus,
} from '../../services/offerService';

function verificationToBadge(status) {
  if (status === 'Verified') return 'verified';
  if (status === 'Pending Verification') return 'pending';
  return 'rejected';
}

function offerStatusToBadge(status) {
  if (status === 'Accepted' || status === 'Joined') return 'verified';
  if (status === 'Offered') return 'pending';
  if (status === 'Declined') return 'rejected';
  return 'expired';
}

export default function MyOffersPage() {
  const [offers, setOffers] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeOffer, setActiveOffer] = useState(null);
  const [historyOffer, setHistoryOffer] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOffers = useCallback(async () => {
    try {
      setLoading(true);
      const list = await getMyOffers();
      setOffers(list || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your offers'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const filtered = offers.filter((o) => {
    if (filter === 'issued' && o.source !== 'issued') return false;
    if (filter === 'uploaded' && o.source !== 'uploaded') return false;
    if (filter === 'verified' && o.verificationStatus !== 'Verified') return false;
    if (filter === 'pending' && o.verificationStatus !== 'Pending Verification')
      return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        o.offerId?.toLowerCase().includes(q) ||
        o.companyName?.toLowerCase().includes(q) ||
        o.jobRole?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleCompare = (offerId) => {
    setSelectedIds((prev) => {
      if (prev.includes(offerId)) return prev.filter((id) => id !== offerId);
      if (prev.length >= 3) return [...prev.slice(1), offerId];
      return [...prev, offerId];
    });
  };

  const handleStatusChange = async (offerId, status) => {
    setError('');
    setStatusMessage('');
    try {
      await updateOfferStatus(offerId, { status });
      setStatusMessage(`Offer ${offerId} marked as ${status}.`);
      await loadOffers();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update offer status'));
    }
  };

  const comparedOffers = offers.filter((o) => selectedIds.includes(o.offerId));

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            My Offers
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            View official offers received from verified companies, inspect AI verification reports, and compare terms.
          </p>
        </div>

        <Link
          to="/dashboard/candidate/verify"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Upload &amp; Verify Offer</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {[
            { id: 'all', label: `All (${offers.length})` },
            {
              id: 'issued',
              label: `Official (${offers.filter((o) => o.source === 'issued').length})`,
            },
            {
              id: 'uploaded',
              label: `Uploaded (${offers.filter((o) => o.source === 'uploaded').length})`,
            },
            {
              id: 'verified',
              label: `Verified (${
                offers.filter((o) => o.verificationStatus === 'Verified').length
              })`,
            },
            {
              id: 'pending',
              label: `Pending (${
                offers.filter((o) => o.verificationStatus === 'Pending Verification')
                  .length
              })`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded font-medium ${
                filter === tab.id
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373] hover:text-[#171717]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter company, role, or ID..."
            className="w-full h-8 pl-8 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>

      {statusMessage && (
        <div role="status" aria-live="polite" className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#16A34A]">
          {statusMessage}
        </div>
      )}

      {error && (
        <div role="alert" aria-live="polite" className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Offers Table */}
      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th scope="col" className="py-2.5 px-4 w-10">Cmp</th>
                <th scope="col" className="py-2.5 px-4">Offer ID</th>
                <th scope="col" className="py-2.5 px-4">Company &amp; Role</th>
                <th scope="col" className="py-2.5 px-4">Source</th>
                <th scope="col" className="py-2.5 px-4">CTC</th>
                <th scope="col" className="py-2.5 px-4">Verification</th>
                <th scope="col" className="py-2.5 px-4">Offer Status</th>
                <th scope="col" className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#737373]">
                    Loading your offers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#737373]">
                    No offers found. Upload an offer letter or await official offers sent to your email.
                  </td>
                </tr>
              ) : (
                filtered.map((offer) => (
                  <tr key={offer._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(offer.offerId)}
                        onChange={() => toggleCompare(offer.offerId)}
                        className="accent-[#F97316]"
                        aria-label={`Select ${offer.offerId} to compare`}
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                      {offer.offerId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#171717]">
                        {offer.companyName}
                      </div>
                      <div className="text-[11px] text-[#737373]">
                        {offer.jobRole} · {offer.location}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 text-[10px] font-mono uppercase border border-[#E5E5E5] bg-[#FAFAFA] rounded text-[#525252]">
                        {offer.source === 'issued' ? 'Official' : 'Uploaded'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                      {offer.ctc ? `${offer.currency || 'INR'} ${Number(offer.ctc).toLocaleString()}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          status={verificationToBadge(offer.verificationStatus)}
                          label={offer.verificationStatus}
                        />
                        {offer.report && (
                          <span className="font-mono text-[10px] text-[#737373]">
                            {offer.report.fraudScore}/100
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={offerStatusToBadge(offer.status)}
                        label={offer.status}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                        {offer.status === 'Offered' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(offer.offerId, 'Accepted')}
                            className="px-2 py-1 bg-[#171717] hover:bg-[#262626] text-white rounded text-[11px] font-medium"
                          >
                            Accept
                          </button>
                        )}
                        {(offer.status === 'Offered' || offer.status === 'Accepted') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(offer.offerId, 'Declined')}
                            className="px-2 py-1 border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] rounded text-[11px] font-medium"
                          >
                            Decline
                          </button>
                        )}
                        {offer.report && (
                          <button
                            type="button"
                            onClick={() => setActiveOffer(offer)}
                            className="inline-flex items-center gap-1 px-2 py-1 border border-[#E5E5E5] rounded hover:bg-white text-[11px] font-medium"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setHistoryOffer(offer)}
                          title="Status History"
                          className="p-1.5 border border-[#E5E5E5] rounded hover:bg-white text-[#737373] hover:text-[#171717]"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={getOfferPdfUrl(offer.offerId)}
                          title="Download PDF"
                          className="p-1.5 border border-[#E5E5E5] rounded hover:bg-white text-[#171717]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status History Panel */}
      {historyOffer && (
        <section className="p-5 bg-white border border-[#E5E5E5] rounded space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#171717]">
              Status History — {historyOffer.offerId}
            </h2>
            <button
              type="button"
              onClick={() => setHistoryOffer(null)}
              className="p-1 text-[#737373] hover:text-[#171717]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {(historyOffer.statusHistory || []).length === 0 ? (
            <p className="text-xs text-[#737373]">Initial status: {historyOffer.status}</p>
          ) : (
            <div className="space-y-2 text-xs">
              {historyOffer.statusHistory.map((h, i) => (
                <div
                  key={i}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAFAFA] border border-[#E5E5E5] rounded"
                >
                  <div className="flex items-center gap-2">
                    <StatusBadge status={offerStatusToBadge(h.status)} label={h.status} />
                    <span className="text-[#525252]">by {h.changedByRole}</span>
                    {h.reason && <span className="text-[#737373]">· {h.reason}</span>}
                  </div>
                  <span className="font-mono text-[11px] text-[#737373]">
                    {new Date(h.changedAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Selected Report Modal / Inline Detail */}
      {activeOffer && (
        <section className="p-6 bg-[#FAFAFA] border border-[#E5E5E5] rounded space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#171717]">
              Verification Report: {activeOffer.companyName} ({activeOffer.offerId})
            </h2>
            <button
              type="button"
              onClick={() => setActiveOffer(null)}
              className="p-1 text-[#737373] hover:text-[#171717]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <VerificationReportView offer={activeOffer} report={activeOffer.report} />
        </section>
      )}

      {/* Side-by-Side Offer Comparison */}
      {comparedOffers.length >= 2 && (
        <section className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#171717]">
              Compare Selected Offers ({comparedOffers.length})
            </h2>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-[#737373] hover:text-[#171717]"
            >
              Clear selection
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA]">
                  <th className="py-2.5 px-4 text-[#737373] font-medium">Attribute</th>
                  {comparedOffers.map((o) => (
                    <th key={o.offerId} className="py-2.5 px-4 font-semibold text-[#171717]">
                      {o.companyName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {[
                  ['Offer ID', (o) => o.offerId],
                  ['Job Role', (o) => o.jobRole],
                  ['Location', (o) => o.location],
                  [
                    'Total CTC',
                    (o) =>
                      o.ctc
                        ? `${o.currency || 'INR'} ${Number(o.ctc).toLocaleString()}`
                        : '—',
                  ],
                  [
                    'Fixed Salary',
                    (o) =>
                      o.fixedSalary ? Number(o.fixedSalary).toLocaleString() : '—',
                  ],
                  [
                    'Variable Salary',
                    (o) =>
                      o.variableSalary
                        ? Number(o.variableSalary).toLocaleString()
                        : '0',
                  ],
                  [
                    'Joining Date',
                    (o) =>
                      o.joiningDate
                        ? new Date(o.joiningDate).toLocaleDateString()
                        : '—',
                  ],
                  ['Verification Status', (o) => o.verificationStatus],
                  [
                    'Fraud Score',
                    (o) => (o.report ? `${o.report.fraudScore} / 100` : 'Official Issue'),
                  ],
                ].map(([label, getter]) => (
                  <tr key={label}>
                    <td className="py-2.5 px-4 text-[#737373]">{label}</td>
                    {comparedOffers.map((o) => (
                      <td key={`${o.offerId}-${label}`} className="py-2.5 px-4 text-[#171717]">
                        {getter(o)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
