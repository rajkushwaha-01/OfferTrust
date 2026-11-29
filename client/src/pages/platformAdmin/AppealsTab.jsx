import { Download } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { getEvidenceDownloadUrl } from '../../services/governanceService';

/**
 * Appeals review queue for Platform Admins.
 *
 * @param {Object} props
 */
export default function AppealsTab({
  appeals,
  appealReasonMap,
  setAppealReasonMap,
  onDecideAppeal,
  statusToBadge,
}) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
      {appeals.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#737373]">No appeals in queue.</div>
      ) : (
        appeals.map((a) => (
          <div key={a._id} className="p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <code className="font-mono font-semibold">{a.appealCode}</code>
                <span className="text-[#737373]">by {a.appellantEmail}</span>
                <span className="font-mono text-[#171717]">Target: {a.targetIdentifier}</span>
              </div>
              <StatusBadge status={statusToBadge(a.status)} label={a.status} />
            </div>

            <p className="text-[#525252]">{a.reason}</p>

            {a.evidence?.originalName && (
              <a
                href={getEvidenceDownloadUrl('appeal', a._id)}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#171717] hover:text-[#F97316]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{a.evidence.originalName}</span>
              </a>
            )}

            {a.status === 'pending' ? (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E5E5]">
                <input
                  type="text"
                  placeholder="Written decision reason (required)..."
                  value={appealReasonMap[a._id] || ''}
                  onChange={(e) =>
                    setAppealReasonMap((p) => ({ ...p, [a._id]: e.target.value }))
                  }
                  className="flex-1 min-w-[220px] h-8 px-3 text-xs border border-[#E5E5E5] rounded"
                />
                <button
                  type="button"
                  onClick={() => onDecideAppeal(a._id, 'approved')}
                  className="h-8 px-3 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium rounded"
                >
                  Approve &amp; Revoke
                </button>
                <button
                  type="button"
                  onClick={() => onDecideAppeal(a._id, 'rejected')}
                  className="h-8 px-3 border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium rounded"
                >
                  Reject
                </button>
              </div>
            ) : (
              <p className="text-[#737373]">Decision: {a.decisionReason}</p>
            )}
          </div>
        ))
      )}
    </div>
  );
}
