import { Copy, UserPlus } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';

/**
 * HR onboarding, invite generation, and HR member approval table.
 *
 * @param {Object} props
 */
export default function HrTeamSection({
  company,
  hrMembers,
  invites,
  inviteEmail,
  setInviteEmail,
  inviteDesignation,
  setInviteDesignation,
  inviting,
  hrMsg,
  hrErr,
  copiedCode,
  onInviteHr,
  onReviewHr,
  onCopyCode,
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#171717]">
            HR Onboarding &amp; Team Access
          </h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Invite HR recruiters using your official domain or approve pending affiliation requests.
          </p>
        </div>

        {company && (
          <form onSubmit={onInviteHr} className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder={`hr@${company.officialDomain}`}
              className="w-48 h-8 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
            <input
              type="text"
              value={inviteDesignation}
              onChange={(e) => setInviteDesignation(e.target.value)}
              placeholder="Designation"
              className="w-40 h-8 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
            <button
              type="submit"
              disabled={inviting}
              className="h-8 px-3 bg-[#171717] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-medium rounded inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{inviting ? 'Inviting...' : 'Generate Invite'}</span>
            </button>
          </form>
        )}
      </div>

      {hrMsg && (
        <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#16A34A]">
          {hrMsg}
        </div>
      )}
      {hrErr && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
          {hrErr}
        </div>
      )}

      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th className="py-2.5 px-4">HR Name</th>
                <th className="py-2.5 px-4">Official Email</th>
                <th className="py-2.5 px-4">Designation</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] text-xs">
              {!company ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#737373]">
                    Register your company first to manage HR recruiters.
                  </td>
                </tr>
              ) : hrMembers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#737373]">
                    No HR recruiters have requested access or redeemed an invite yet.
                  </td>
                </tr>
              ) : (
                hrMembers.map((member) => (
                  <tr key={member._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-medium text-[#171717]">{member.name}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#525252]">
                      {member.email}
                    </td>
                    <td className="py-3 px-4 text-[#737373]">
                      {member.profile?.designation || 'HR Recruiter'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={member.hrApprovalStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {member.hrApprovalStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => onReviewHr(member._id, 'approved')}
                            className="px-2.5 py-1 text-[11px] font-medium bg-[#171717] hover:bg-[#262626] text-white rounded"
                          >
                            Approve
                          </button>
                        )}
                        {member.hrApprovalStatus !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => onReviewHr(member._id, 'rejected')}
                            className="px-2.5 py-1 text-[11px] font-medium border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] rounded"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {invites.length > 0 && (
        <div className="bg-white border border-[#E5E5E5] rounded p-4">
          <h3 className="text-xs font-semibold text-[#171717] mb-3">Recent HR Invite Codes</h3>
          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv._id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[#171717]">{inv.email}</span>
                  <span className="text-[#737373]">{inv.designation}</span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="px-2 py-0.5 bg-white border border-[#E5E5E5] rounded font-mono text-[11px]">
                    {inv.inviteCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => onCopyCode(inv.inviteCode)}
                    className="p-1 text-[#737373] hover:text-[#171717]"
                    title="Copy invite code"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {copiedCode === inv.inviteCode && (
                    <span className="text-[10px] text-[#16A34A]">Copied</span>
                  )}
                  <StatusBadge status={inv.status === 'accepted' ? 'approved' : inv.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
