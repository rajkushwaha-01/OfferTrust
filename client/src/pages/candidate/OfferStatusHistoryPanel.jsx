import { X } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';

export function offerStatusToBadge(status) {
  if (status === 'Accepted' || status === 'Joined') return 'verified';
  if (status === 'Offered') return 'pending';
  if (status === 'Declined') return 'rejected';
  return 'expired';
}

export default function OfferStatusHistoryPanel({ offer, onClose }) {
  if (!offer) return null;

  return (
    <section className="p-5 bg-white border border-[#E5E5E5] rounded space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold text-[#171717]">
          Status History — {offer.offerId}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#737373] hover:text-[#171717]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {(offer.statusHistory || []).length === 0 ? (
        <p className="text-xs text-[#737373]">Initial status: {offer.status}</p>
      ) : (
        <div className="space-y-2 text-xs">
          {offer.statusHistory.map((h, i) => (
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
  );
}
