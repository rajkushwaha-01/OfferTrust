import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import VerificationReportView from '../../components/VerificationReportView';
import { extractErrorMessage } from '../../services/api';
import { getMyOffers, updateOfferStatus } from '../../services/offerService';
import MyOffersTable from './MyOffersTable';
import OfferStatusHistoryPanel from './OfferStatusHistoryPanel';
import OfferComparisonTable from './OfferComparisonTable';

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
  const tabs = [
    { id: 'all', label: `All (${offers.length})` },
    { id: 'issued', label: `Official (${offers.filter((o) => o.source === 'issued').length})` },
    { id: 'uploaded', label: `Uploaded (${offers.filter((o) => o.source === 'uploaded').length})` },
    { id: 'verified', label: `Verified (${offers.filter((o) => o.verificationStatus === 'Verified').length})` },
    { id: 'pending', label: `Pending (${offers.filter((o) => o.verificationStatus === 'Pending Verification').length})` },
  ];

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

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {tabs.map((tab) => (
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

      <MyOffersTable
        loading={loading}
        filtered={filtered}
        selectedIds={selectedIds}
        onToggleCompare={toggleCompare}
        onStatusChange={handleStatusChange}
        onSelectReport={setActiveOffer}
        onSelectHistory={setHistoryOffer}
      />

      <OfferStatusHistoryPanel
        offer={historyOffer}
        onClose={() => setHistoryOffer(null)}
      />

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

      <OfferComparisonTable
        comparedOffers={comparedOffers}
        onClear={() => setSelectedIds([])}
      />
    </div>
  );
}
