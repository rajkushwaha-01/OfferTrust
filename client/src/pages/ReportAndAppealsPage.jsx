import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Flag,
  Scale,
  Upload,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import {
  getEvidenceDownloadUrl,
  getMyAppeals,
  getMyFraudReports,
  submitAppeal,
  submitFraudReport,
} from '../services/governanceService';

function statusToBadge(status) {
  if (status === 'approved' || status === 'dismissed') return 'verified';
  if (status === 'pending' || status === 'investigating') return 'pending';
  return 'rejected';
}

export default function ReportAndAppealsPage() {
  const { user } = useAuth();
  const canReportFraud = user?.role === 'candidate' || user?.role === 'hr';
  const [tab, setTab] = useState(canReportFraud ? 'fraud' : 'appeals');

  // Fraud form state
  const [targetType, setTargetType] = useState('offer');
  const [targetIdentifier, setTargetIdentifier] = useState('');
  const [category, setCategory] = useState('registration_fee_demand');
  const [description, setDescription] = useState('');
  const [fraudEvidence, setFraudEvidence] = useState(null);

  // Appeal form state
  const [appealTarget, setAppealTarget] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [appealEvidence, setAppealEvidence] = useState(null);

  const [reports, setReports] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [myAppeals, myReports] = await Promise.all([
        getMyAppeals(),
        canReportFraud ? getMyFraudReports() : Promise.resolve([]),
      ]);
      setAppeals(myAppeals || []);
      setReports(myReports || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load reports and appeals'));
    }
  }, [canReportFraud]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFraudSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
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
      setMessage(`Fraud report ${created.reportCode} submitted for review.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit fraud report'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAppealSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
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
      setMessage(`Appeal ${created.appealCode} submitted for Platform Admin review.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit appeal'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Trust, Fraud Reports &amp; Appeals
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Report suspicious offers or submit formal appeals against blacklist decisions.
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {canReportFraud && (
            <button
              type="button"
              onClick={() => setTab('fraud')}
              className={`px-3 py-1.5 rounded font-medium inline-flex items-center gap-1.5 ${
                tab === 'fraud'
                  ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                  : 'text-[#737373]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report Fraud ({reports.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('appeals')}
            className={`px-3 py-1.5 rounded font-medium inline-flex items-center gap-1.5 ${
              tab === 'appeals'
                ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                : 'text-[#737373]'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Appeals ({appeals.length})</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'fraud' && canReportFraud ? (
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

          {/* My Submitted Reports */}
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
      ) : (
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

          {/* My Appeals */}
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
      )}
    </div>
  );
}
