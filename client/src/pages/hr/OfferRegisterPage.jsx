import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Download, ExternalLink, Plus, Search, X } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import {
  getCompanyOffers,
  getOfferPdfUrl,
  updateOfferStatus,
} from '../../services/offerService';

const STATUS_TABS = ['all', 'Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined'];

function statusToBadgeType(status) {
  switch (status) {
    case 'Accepted':
    case 'Joined':
      return 'verified';
    case 'Offered':
      return 'pending';
    case 'Declined':
      return 'rejected';
    case 'Withdrawn':
    default:
      return 'expired';
  }
}

export default function OfferRegisterPage() {
  const { user } = useAuth();
  const [offers, setOffers] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    Offered: 0,
    Accepted: 0,
    Declined: 0,
    Withdrawn: 0,
    Joined: 0,
  });
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [historyOffer, setHistoryOffer] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOffers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getCompanyOffers(statusFilter, search);
      setOffers(res.offers || []);
      setCounts(res.counts || { all: 0, Offered: 0, Accepted: 0, Declined: 0, Withdrawn: 0, Joined: 0 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load company offer register'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const handleStatusUpdate = async (offerId, status) => {
    setError('');
    setStatusMsg('');
    try {
      await updateOfferStatus(offerId, { status });
      setStatusMsg(`Offer ${offerId} updated to ${status}.`);
      await loadOffers();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update offer status'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Company Offer Register
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Official offers issued under your organization with SHA-256 hashes and QR verification links.
          </p>
        </div>

        {user?.role === 'hr' && (
          <Link
            to="/dashboard/hr/issue"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Issue Offer</span>
          </Link>
        )}
      </div>

      {/* Real Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
          <span className="text-[11px] text-[#737373]">Total Issued</span>
          <p className="mt-1 text-xl font-semibold font-mono text-[#171717]">
            {counts.all}
          </p>
        </div>
        <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
          <span className="text-[11px] text-[#737373]">Awaiting Response</span>
          <p className="mt-1 text-xl font-semibold font-mono text-[#171717]">
            {counts.Offered}
          </p>
        </div>
        <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
          <span className="text-[11px] text-[#737373]">Accepted / Joined</span>
          <p className="mt-1 text-xl font-semibold font-mono text-[#16A34A]">
            {counts.Accepted + counts.Joined}
          </p>
        </div>
        <div className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
          <span className="text-[11px] text-[#737373]">Declined / Withdrawn</span>
          <p className="mt-1 text-xl font-semibold font-mono text-[#737373]">
            {counts.Declined + counts.Withdrawn}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373] hover:text-[#171717]'
              }`}
            >
              {tab === 'all' ? `All (${counts.all})` : `${tab} (${counts[tab] || 0})`}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by Offer ID, email, or role..."
            className="w-full h-8 pl-8 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>

      {statusMsg && (
        <div role="status" aria-live="polite" className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#16A34A]">
          {statusMsg}
        </div>
      )}

      {error && (
        <div role="alert" aria-live="polite" className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Offer Table */}
      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th scope="col" className="py-2.5 px-4">Offer ID</th>
                <th scope="col" className="py-2.5 px-4">Candidate</th>
                <th scope="col" className="py-2.5 px-4">Role &amp; Location</th>
                <th scope="col" className="py-2.5 px-4">Compensation</th>
                <th scope="col" className="py-2.5 px-4">SHA-256</th>
                <th scope="col" className="py-2.5 px-4">Status</th>
                <th scope="col" className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#737373]">
                    Loading company offers...
                  </td>
                </tr>
              ) : offers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#737373]">
                    No offers found matching the current filters.
                  </td>
                </tr>
              ) : (
                offers.map((offer) => (
                  <tr key={offer._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono text-[11px] font-medium text-[#171717]">
                      {offer.offerId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#171717]">
                        {offer.candidateName || '—'}
                      </div>
                      <div className="text-[11px] text-[#737373]">
                        {offer.candidateEmail}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#171717]">{offer.jobRole}</div>
                      <div className="text-[11px] text-[#737373]">{offer.location}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      <div className="font-medium text-[#171717]">
                        {offer.currency} {Number(offer.ctc).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#737373]">
                        {Number(offer.fixedSalary).toLocaleString()} +{' '}
                        {Number(offer.variableSalary).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-[#737373]">
                      {offer.document?.sha256Hash
                        ? `${offer.document.sha256Hash.slice(0, 12)}...`
                        : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={statusToBadgeType(offer.status)}
                        label={offer.status}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                        {offer.status === 'Accepted' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(offer.offerId, 'Joined')}
                            className="px-2 py-1 bg-[#171717] hover:bg-[#262626] text-white rounded text-[11px] font-medium"
                          >
                            Mark Joined
                          </button>
                        )}
                        {(offer.status === 'Offered' || offer.status === 'Accepted') && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(offer.offerId, 'Withdrawn')}
                            className="px-2 py-1 border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] rounded text-[11px] font-medium"
                          >
                            Withdraw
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
                          title="Download Official PDF"
                          className="p-1.5 border border-[#E5E5E5] rounded hover:bg-white text-[#171717]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <Link
                          to={`/verify/${offer.offerId}`}
                          target="_blank"
                          title="Public Verification Page"
                          className="p-1.5 border border-[#E5E5E5] rounded hover:bg-white text-[#171717]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
          <div className="space-y-2 text-xs">
            {(historyOffer.statusHistory || []).map((h, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAFAFA] border border-[#E5E5E5] rounded"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge status={statusToBadgeType(h.status)} label={h.status} />
                  <span className="text-[#525252]">by {h.changedByRole}</span>
                </div>
                <span className="font-mono text-[11px] text-[#737373]">
                  {new Date(h.changedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
