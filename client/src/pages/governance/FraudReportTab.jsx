import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import {
  getEvidenceDownloadUrl,
  submitFraudReport,
} from '../../services/governanceService';

export function statusToBadge(status) {
  if (status === 'approved' || status === 'dismissed') return 'verified';
  if (status === 'pending' || status === 'investigating') return 'pending';
  return 'rejected';
}

export default function FraudReportTab({
  reports,
  onSuccess,
  onError,
  onReload,
}) {
  const [targetType, setTargetType] = useState('offer');
  const [targetIdentifier, setTargetIdentifier] = useState('');
  const [category, setCategory] = useState('registration_fee_demand');
  const [description, setDescription] = useState('');
  const [fraudEvidence, setFraudEvidence] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFraudSubmit = async (e) => {
    e.preventDefault();
    onError('');
    onSuccess('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('targetType', targetType);
      fd.append('targetIdentifier', targetIdentifier);
      fd.append('category', category);
      fd.append('description', description);
      if (fraudEvidence) fd.append('evidence', fraudEvidence);

      const created = await submitFraudReport(fd);
      setTargetIdentifier('');
      setDescription('');
      setFraudEvidence(null);
      onSuccess(`Fraud report ${created.reportCode} submitted for review.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'Failed to submit fraud report'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleFraudSubmit}
        className="bg-white border border-[#E5E5E5] rounded p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#171717]">
          Submit Fraudulent Offer Report
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1">
              Target Type
            </label>
            <select
              value={targetType}
              onChange={(e) => setTargetType(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            >
              <option value="offer">Offer ID</option>
              <option value="company">Company Name</option>
              <option value="domain">Domain</option>
              <option value="recruiter">Recruiter Email</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1">
              Target Identifier *
            </label>
            <input
              type="text"
              required
              value={targetIdentifier}
              onChange={(e) => setTargetIdentifier(e.target.value)}
              placeholder="e.g. OT-UP-2026-... or fake-hr@gmail.com"
              className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            >
              <option value="registration_fee_demand">Registration / Fee Demand</option>
              <option value="impersonation">Company Impersonation</option>
              <option value="forged_offer">Forged Offer Letter</option>
              <option value="domain_spoofing">Domain Spoofing</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1">
            Incident Description *
          </label>
          <textarea
            rows={3}
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened, payment/deposit demands, or suspicious sender details..."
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
              {fraudEvidence ? fraudEvidence.name : 'Attach screenshot or PDF proof'}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setFraudEvidence(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded"
          >
            {submitting ? 'Submitting...' : 'Submit Fraud Report'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5E5]">
          <h3 className="text-sm font-semibold text-[#171717]">
            My Submitted Reports
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th className="py-2.5 px-4">Report ID</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Decision Reason</th>
                <th className="py-2.5 px-4 text-right">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#737373]">
                    No fraud reports submitted.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono text-[11px]">{r.reportCode}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {r.targetType}: {r.targetIdentifier}
                    </td>
                    <td className="py-3 px-4">{r.category.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={statusToBadge(r.status)}
                        label={r.status.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="py-3 px-4 text-[#525252]">
                      {r.decisionReason || 'Pending review'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.evidence?.originalName ? (
                        <a
                          href={getEvidenceDownloadUrl('report', r._id)}
                          className="inline-flex items-center gap-1 text-[#171717] hover:text-[#F97316]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        '—'
                      )}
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
