import { Download } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { getEvidenceDownloadUrl } from '../../services/governanceService';

/**
 * Fraud reports queue table and investigation decision panel.
 *
 * @param {Object} props
 */
export default function FraudReportsTab({
  reports,
  selectedReport,
  setSelectedReport,
  reportReason,
  setReportReason,
  blacklistOnConfirm,
  setBlacklistOnConfirm,
  onDecision,
  statusToBadge,
}) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
      <div className="xl:col-span-2 bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Reporter</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#737373]">
                    No fraud reports in queue.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr
                    key={r._id}
                    onClick={() => setSelectedReport(r)}
                    className={`cursor-pointer ${
                      selectedReport?._id === r._id ? 'bg-[#FFF7ED]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-[11px]">{r.reportCode}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {r.targetType}: {r.targetIdentifier}
                    </td>
                    <td className="py-3 px-4">{r.category.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4 text-[#525252]">{r.reporterEmail}</td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={statusToBadge(r.status)}
                        label={r.status.replace(/_/g, ' ')}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
        {!selectedReport ? (
          <p className="text-xs text-[#737373] text-center py-8">
            Select a fraud report to investigate.
          </p>
        ) : (
          <>
            <div className="pb-3 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] text-[#737373]">
                  {selectedReport.reportCode}
                </span>
                <h2 className="text-sm font-semibold text-[#171717]">
                  {selectedReport.targetIdentifier}
                </h2>
              </div>
              <StatusBadge
                status={statusToBadge(selectedReport.status)}
                label={selectedReport.status.replace(/_/g, ' ')}
              />
            </div>

            <p className="text-xs text-[#525252] leading-relaxed">{selectedReport.description}</p>

            {selectedReport.evidence?.originalName && (
              <a
                href={getEvidenceDownloadUrl('report', selectedReport._id)}
                className="flex items-center justify-between p-2.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-xs hover:border-[#171717]"
              >
                <span className="font-mono text-[11px] truncate">
                  {selectedReport.evidence.originalName}
                </span>
                <Download className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}

            <div className="pt-2 border-t border-[#E5E5E5] space-y-3">
              <textarea
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Written investigation decision reason (required)..."
                className="w-full p-2.5 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />

              <label className="flex items-center gap-2 text-xs text-[#171717]">
                <input
                  type="checkbox"
                  checked={blacklistOnConfirm}
                  onChange={(e) => setBlacklistOnConfirm(e.target.checked)}
                  className="accent-[#F97316]"
                />
                <span>Blacklist target when confirming fraud</span>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onDecision('confirmed_fraud')}
                  className="h-8 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-medium rounded"
                >
                  Confirm Fraud
                </button>
                <button
                  type="button"
                  onClick={() => onDecision('investigating')}
                  className="h-8 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-[11px] font-medium rounded"
                >
                  Investigating
                </button>
                <button
                  type="button"
                  onClick={() => onDecision('dismissed')}
                  className="h-8 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-[11px] font-medium rounded"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
