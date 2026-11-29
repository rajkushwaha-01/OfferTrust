import { AlertTriangle, CheckCircle2, CopyCheck, Lock } from 'lucide-react';

const MATCH_TYPE_LABELS = {
  exact_hash: 'Exact Hash Match',
  reused_offer_id: 'Reused Offer ID',
  same_candidate_company_role: 'Same Candidate + Company + Role',
  fuzzy_match: 'Fuzzy Match',
};

function severityBadge(severity) {
  if (severity === 'critical') {
    return 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]';
  }
  if (severity === 'warning') {
    return 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]';
  }
  return 'bg-[#FAFAFA] text-[#525252] border-[#E5E5E5]';
}

export default function DuplicateWarningsPanel({ duplicates = [] }) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CopyCheck className="w-4 h-4 text-[#F97316]" />
          <h3 className="text-xs font-semibold text-[#171717]">
            Duplicate &amp; Collision Analysis
          </h3>
        </div>

        <span
          className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
            duplicates.length > 0
              ? 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
              : 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]'
          }`}
        >
          {duplicates.length === 0
            ? '0 Collisions'
            : `${duplicates.length} Match${duplicates.length > 1 ? 'es' : ''}`}
        </span>
      </div>

      {duplicates.length === 0 ? (
        <div className="p-4 flex items-center gap-2 text-xs text-[#737373]">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span>
            No duplicate document hashes, reused Offer IDs, or fuzzy offer collisions detected.
          </span>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]">
          {duplicates.map((dup, idx) => (
            <div key={`${dup.matchType}-${idx}`} className="p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 ${
                      dup.severity === 'critical'
                        ? 'text-[#DC2626]'
                        : dup.severity === 'warning'
                        ? 'text-[#D97706]'
                        : 'text-[#737373]'
                    }`}
                  />
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded border ${severityBadge(
                      dup.severity
                    )}`}
                  >
                    {MATCH_TYPE_LABELS[dup.matchType] || dup.matchType}
                  </span>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[#171717]">
                  {dup.similarityScore}% match
                </span>
              </div>

              <p className="text-[#171717] leading-relaxed">{dup.message}</p>

              {dup.redacted || !dup.reference ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[11px] font-mono text-[#737373]">
                  <Lock className="w-3 h-3" />
                  <span>Confidential peer record redacted</span>
                </div>
              ) : (
                <div className="px-2.5 py-1.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[11px] font-mono text-[#525252]">
                  Matching record: <strong className="text-[#171717]">{dup.reference.offerId}</strong> ·{' '}
                  {dup.reference.companyName} ({dup.reference.jobRole})
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
