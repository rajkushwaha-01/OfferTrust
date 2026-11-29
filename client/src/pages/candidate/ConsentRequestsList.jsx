import { ShieldCheck } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { OFFER_FIELD_LABELS } from '../../services/consentService';

function consentStatusToBadge(status) {
  if (status === 'approved') return 'verified';
  if (status === 'pending') return 'pending';
  if (status === 'expired') return 'expired';
  return 'rejected';
}

export default function ConsentRequestsList({
  filteredRequests,
  reqFilter,
  approvedSelection,
  onChangeFilter,
  onToggleRequestField,
  onDecide,
  onRevoke,
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#171717]">
            HR Access Requests &amp; Active Grants
          </h2>
          <p className="text-xs text-[#737373]">
            Review incoming HR requests, choose exact fields to share, or revoke access at any time.
          </p>
        </div>

        <div className="inline-flex flex-wrap p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {['all', 'pending', 'approved', 'denied', 'revoked', 'expired'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeFilter(tab)}
              className={`px-2.5 py-1 rounded capitalize font-medium ${
                reqFilter === tab
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373] hover:text-[#171717]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filteredRequests.length === 0 ? (
          <div className="p-8 bg-white border border-[#E5E5E5] rounded text-center text-xs text-[#737373]">
            No consent requests found in this filter.
          </div>
        ) : (
          filteredRequests.map((req) => (
            <div
              key={req._id}
              className="p-5 bg-white border border-[#E5E5E5] rounded space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#F97316]" />
                    <span className="text-sm font-semibold text-[#171717]">
                      {req.requesterCompanyName}
                    </span>
                    <span className="text-xs text-[#737373]">
                      ({req.requesterHrName} · {req.requesterHrEmail})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#525252]">
                    Offer: <code className="font-mono">{req.offerId}</code> · Purpose:{' '}
                    {req.purpose}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-[#737373]">
                    Expires {new Date(req.expiresAt).toLocaleDateString()}
                  </span>
                  <StatusBadge status={consentStatusToBadge(req.status)} label={req.status} />
                </div>
              </div>

              {req.status === 'pending' ? (
                <div className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded space-y-3">
                  <span className="block text-[11px] font-medium text-[#171717]">
                    Select fields to approve:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {req.requestedFields.map((f) => {
                      const checked = (approvedSelection[req._id] || []).includes(f);
                      return (
                        <label
                          key={f}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E5E5E5] rounded text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleRequestField(req._id, f)}
                            className="accent-[#F97316]"
                          />
                          <span>{OFFER_FIELD_LABELS[f] || f}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDecide(req._id, 'approve')}
                      className="px-3 py-1.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded"
                    >
                      Approve Selected Fields
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecide(req._id, 'deny')}
                      className="px-3 py-1.5 border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] text-xs font-medium rounded"
                    >
                      Deny Request
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E5E5] text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[#737373]">
                      {req.status === 'approved' ? 'Approved fields:' : 'Requested fields:'}
                    </span>
                    {(req.status === 'approved' ? req.approvedFields : req.requestedFields).map(
                      (f) => (
                        <span
                          key={f}
                          className="px-2 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[11px] text-[#171717]"
                        >
                          {OFFER_FIELD_LABELS[f] || f}
                        </span>
                      )
                    )}
                  </div>

                  {req.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => onRevoke(req._id)}
                      className="px-3 py-1.5 border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium rounded"
                    >
                      Revoke Immediately
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
