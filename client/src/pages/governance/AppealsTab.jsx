import { useState } from 'react';
import { Upload } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import { submitAppeal } from '../../services/governanceService';
import { statusToBadge } from './FraudReportTab';

export default function AppealsTab({
  appeals,
  onSuccess,
  onError,
  onReload,
}) {
  const [appealTarget, setAppealTarget] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [appealEvidence, setAppealEvidence] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAppealSubmit = async (e) => {
    e.preventDefault();
    onError('');
    onSuccess('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('targetIdentifier', appealTarget);
      fd.append('reason', appealReason);
      if (appealEvidence) fd.append('evidence', appealEvidence);

      const created = await submitAppeal(fd);
      setAppealTarget('');
      setAppealReason('');
      setAppealEvidence(null);
      onSuccess(`Appeal ${created.appealCode} submitted for Platform Admin review.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'Failed to submit appeal'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAppealSubmit}
        className="bg-white border border-[#E5E5E5] rounded p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#171717]">
          Submit Blacklist or Flag Appeal
        </h2>

        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">
            Blacklist Code, Domain, Company, or Offer ID *
          </label>
          <input
            type="text"
            required
            value={appealTarget}
            onChange={(e) => setAppealTarget(e.target.value)}
            placeholder="e.g. BL-849201 or acme.io"
            className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">
            Appeal Explanation *
          </label>
          <textarea
            rows={3}
            required
            minLength={10}
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            placeholder="Provide clear context and corrective verification details..."
            className="w-full p-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">
            Supporting Evidence (Optional PDF/Image)
          </label>
          <label className="flex items-center gap-2 px-4 py-3 border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] hover:bg-[#F4F4F5] cursor-pointer text-xs">
            <Upload className="w-4 h-4 text-[#737373]" />
            <span>
              {appealEvidence ? appealEvidence.name : 'Attach supporting document'}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setAppealEvidence(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-[#171717] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-medium rounded"
          >
            {submitting ? 'Submitting...' : 'Submit Appeal'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5E5]">
          <h3 className="text-sm font-semibold text-[#171717]">My Appeals</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th className="py-2.5 px-4">Appeal ID</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Admin Decision Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {appeals.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#737373]">
                    No appeals submitted.
                  </td>
                </tr>
              ) : (
                appeals.map((a) => (
                  <tr key={a._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono text-[11px]">{a.appealCode}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {a.targetIdentifier}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={statusToBadge(a.status)} label={a.status} />
                    </td>
                    <td className="py-3 px-4 text-[#525252]">
                      {a.decisionReason || 'Pending Platform Admin review'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
