import { Eye, Lock } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import {
  ALL_SHAREABLE_FIELDS,
  OFFER_FIELD_LABELS,
} from '../../services/consentService';

function statusToBadge(status) {
  if (status === 'approved') return 'verified';
  if (status === 'pending') return 'pending';
  if (status === 'expired') return 'expired';
  return 'rejected';
}

export default function SentConsentRequestsTable({
  requests,
  viewedConsent,
  onViewApproved,
}) {
  return (
    <>
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-[#171717]">
          My Sent Consent Requests
        </h2>

        <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  <th className="py-2.5 px-4">Candidate</th>
                  <th className="py-2.5 px-4">Offer ID</th>
                  <th className="py-2.5 px-4">Purpose</th>
                  <th className="py-2.5 px-4">Expiry</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#737373]">
                      No consent requests sent yet.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req._id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                        {req.candidateEmail}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                        {req.offerId}
                      </td>
                      <td className="py-3 px-4 text-[#525252] max-w-xs truncate">
                        {req.purpose}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#737373]">
                        {new Date(req.expiresAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          status={statusToBadge(req.status)}
                          label={req.status}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {req.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => onViewApproved(req._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F97316] hover:bg-[#EA580C] text-white text-[11px] font-medium rounded"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Approved Fields</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#737373]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {viewedConsent && (
        <section className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#FAFAFA]">
            <div>
              <h3 className="text-sm font-semibold text-[#171717]">
                Consented Offer Data ({viewedConsent.offerData.offerId})
              </h3>
              <p className="text-[11px] text-[#737373]">
                Candidate: {viewedConsent.offerData.candidateEmail}
              </p>
            </div>
            <StatusBadge status="verified" label="Active Consent" />
          </div>

          <div className="divide-y divide-[#E5E5E5] text-xs">
            {ALL_SHAREABLE_FIELDS.map((field) => {
              const isMasked = viewedConsent.maskedFields.includes(field);
              let displayVal = viewedConsent.offerData[field];
              if (!isMasked && (field === 'joiningDate' || field === 'expiryDate') && displayVal) {
                displayVal = new Date(displayVal).toLocaleDateString();
              }
              if (!isMasked && ['ctc', 'fixedSalary', 'variableSalary'].includes(field) && displayVal !== undefined) {
                displayVal = Number(displayVal).toLocaleString();
              }

              return (
                <div
                  key={field}
                  className="px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                >
                  <span className="text-[#737373]">{OFFER_FIELD_LABELS[field]}</span>
                  {isMasked ? (
                    <span className="sm:col-span-2 inline-flex items-center gap-1.5 text-[#737373] italic">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Hidden by candidate privacy policy</span>
                    </span>
                  ) : (
                    <span className="sm:col-span-2 font-medium text-[#171717]">
                      {displayVal ?? '—'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
