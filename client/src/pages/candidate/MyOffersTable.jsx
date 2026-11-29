import { Clock, Download, Eye } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { getOfferPdfUrl } from '../../services/offerService';
import { offerStatusToBadge } from './OfferStatusHistoryPanel';

function verificationToBadge(status) {
  if (status === 'Verified') return 'verified';
  if (status === 'Pending Verification') return 'pending';
  return 'rejected';
}

export default function MyOffersTable({
  loading,
  filtered,
  selectedIds,
  onToggleCompare,
  onStatusChange,
  onSelectReport,
  onSelectHistory,
}) {
  return (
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
                      onChange={() => onToggleCompare(offer.offerId)}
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
                          onClick={() => onStatusChange(offer.offerId, 'Accepted')}
                          className="px-2 py-1 bg-[#171717] hover:bg-[#262626] text-white rounded text-[11px] font-medium"
                        >
                          Accept
                        </button>
                      )}
                      {(offer.status === 'Offered' || offer.status === 'Accepted') && (
                        <button
                          type="button"
                          onClick={() => onStatusChange(offer.offerId, 'Declined')}
                          className="px-2 py-1 border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] rounded text-[11px] font-medium"
                        >
                          Decline
                        </button>
                      )}
                      {offer.report && (
                        <button
                          type="button"
                          onClick={() => onSelectReport(offer)}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#E5E5E5] rounded hover:bg-white text-[11px] font-medium"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Report</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectHistory(offer)}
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
  );
}
