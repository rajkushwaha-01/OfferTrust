import StatusBadge from '../../components/StatusBadge';

/**
 * Platform blacklist creation form and active/revoked entries list.
 *
 * @param {Object} props
 */
export default function BlacklistTab({
  blacklist,
  blType,
  setBlType,
  blValue,
  setBlValue,
  blReason,
  setBlReason,
  revokeReasonMap,
  setRevokeReasonMap,
  onAddBlacklist,
  onRevokeBlacklist,
  statusToBadge,
}) {
  return (
    <div className="space-y-6">
      <form
        onSubmit={onAddBlacklist}
        className="bg-white border border-[#E5E5E5] rounded p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">Entity Type</label>
          <select
            value={blType}
            onChange={(e) => setBlType(e.target.value)}
            className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded"
          >
            <option value="domain">Domain</option>
            <option value="company">Company Name</option>
            <option value="email">Recruiter Email</option>
            <option value="offer_id">Offer ID</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">Entity Value *</label>
          <input
            type="text"
            required
            value={blValue}
            onChange={(e) => setBlValue(e.target.value)}
            placeholder="e.g. scam-jobs.com"
            className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">Written Reason *</label>
          <input
            type="text"
            required
            value={blReason}
            onChange={(e) => setBlReason(e.target.value)}
            placeholder="Confirmed registration fee scam"
            className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded"
          />
        </div>
        <button
          type="submit"
          className="h-9 px-4 bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium rounded"
        >
          Add to Blacklist
        </button>
      </form>

      <div className="bg-white border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
        {blacklist.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#737373]">No blacklist entries recorded.</div>
        ) : (
          blacklist.map((b) => (
            <div
              key={b._id}
              className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[11px] font-semibold">{b.entryCode}</code>
                  <span className="px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded font-mono text-[10px]">
                    {b.entityType}
                  </span>
                  <span className="font-mono font-medium text-[#171717]">{b.entityValue}</span>
                  <StatusBadge status={statusToBadge(b.status)} label={b.status} />
                </div>
                <p className="text-[#525252]">Reason: {b.reason}</p>
                {b.status === 'revoked' && b.revokedReason && (
                  <p className="text-[#16A34A]">Revoked: {b.revokedReason}</p>
                )}
              </div>

              {b.status === 'active' && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Revocation reason..."
                    value={revokeReasonMap[b._id] || ''}
                    onChange={(e) =>
                      setRevokeReasonMap((p) => ({ ...p, [b._id]: e.target.value }))
                    }
                    className="h-8 px-2.5 text-xs border border-[#E5E5E5] rounded"
                  />
                  <button
                    type="button"
                    onClick={() => onRevokeBlacklist(b._id)}
                    className="h-8 px-3 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium rounded"
                  >
                    Revoke
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
