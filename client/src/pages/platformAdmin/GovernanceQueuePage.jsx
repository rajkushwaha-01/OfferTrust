import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Download,
  Flag,
  Scale,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import {
  addBlacklistEntry,
  decideAppeal,
  decideFraudReport,
  getAdminAppeals,
  getAdminFraudReports,
  getBlacklistEntries,
  getEvidenceDownloadUrl,
  revokeBlacklistEntry,
} from '../../services/governanceService';

function statusToBadge(status) {
  if (status === 'approved' || status === 'dismissed' || status === 'revoked')
    return 'verified';
  if (status === 'pending' || status === 'investigating') return 'pending';
  return 'rejected';
}

export default function GovernanceQueuePage() {
  const [tab, setTab] = useState('reports'); // 'reports' | 'blacklist' | 'appeals'
  const [reports, setReports] = useState([]);
  const [blacklist, setBlacklist] = useState([]);
  const [appeals, setAppeals] = useState([]);

  const [selectedReport, setSelectedReport] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [blacklistOnConfirm, setBlacklistOnConfirm] = useState(true);

  const [blType, setBlType] = useState('domain');
  const [blValue, setBlValue] = useState('');
  const [blReason, setBlReason] = useState('');
  const [revokeReasonMap, setRevokeReasonMap] = useState({});
  const [appealReasonMap, setAppealReasonMap] = useState({});

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [repList, blList, apList] = await Promise.all([
        getAdminFraudReports('all'),
        getBlacklistEntries('all'),
        getAdminAppeals('all'),
      ]);
      setReports(repList || []);
      setBlacklist(blList || []);
      setAppeals(apList || []);
      if (repList?.length > 0 && !selectedReport) {
        setSelectedReport(repList[0]);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load governance queue'));
    }
  }, [selectedReport]);

  useEffect(() => {
    loadAll();
  }, []);

  const handleReportDecision = async (status) => {
    if (!selectedReport) return;
    setError('');
    setMessage('');
    if (reportReason.trim().length < 3) {
      setError('Written decision reason is required.');
      return;
    }
    try {
      await decideFraudReport(selectedReport._id, {
        status,
        decisionReason: reportReason,
        blacklistTarget: status === 'confirmed_fraud' ? blacklistOnConfirm : false,
      });
      setReportReason('');
      setMessage(`Report ${selectedReport.reportCode} updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to record decision'));
    }
  };

  const handleAddBlacklist = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const entry = await addBlacklistEntry({
        entityType: blType,
        entityValue: blValue,
        reason: blReason,
      });
      setBlValue('');
      setBlReason('');
      setMessage(`Added ${entry.entityValue} to blacklist (${entry.entryCode}).`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to blacklist entity'));
    }
  };

  const handleRevokeBlacklist = async (entryId) => {
    setError('');
    setMessage('');
    const reason = (revokeReasonMap[entryId] || '').trim();
    if (reason.length < 3) {
      setError('Enter a written revocation reason first.');
      return;
    }
    try {
      await revokeBlacklistEntry(entryId, reason);
      setMessage('Blacklist entry revoked.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to revoke blacklist'));
    }
  };

  const handleDecideAppeal = async (appealId, status) => {
    setError('');
    setMessage('');
    const reason = (appealReasonMap[appealId] || '').trim();
    if (reason.length < 3) {
      setError('Enter a written appeal decision reason.');
      return;
    }
    try {
      await decideAppeal(appealId, { status, decisionReason: reason });
      setMessage(`Appeal marked ${status}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to decide appeal'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Fraud, Blacklist &amp; Appeals Governance
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Investigate fraud reports, enforce platform blacklists, and review appeals with written audit reasons.
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
          {[
            { id: 'reports', label: `Fraud Reports (${reports.length})`, icon: Flag },
            { id: 'blacklist', label: `Blacklist (${blacklist.length})`, icon: Ban },
            { id: 'appeals', label: `Appeals (${appeals.length})`, icon: Scale },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded font-medium inline-flex items-center gap-1.5 ${
                  tab === item.id
                    ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                    : 'text-[#737373]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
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

      {/* TAB 1: FRAUD REPORTS */}
      {tab === 'reports' && (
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

                <p className="text-xs text-[#525252] leading-relaxed">
                  {selectedReport.description}
                </p>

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
                      onClick={() => handleReportDecision('confirmed_fraud')}
                      className="h-8 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-medium rounded"
                    >
                      Confirm Fraud
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportDecision('investigating')}
                      className="h-8 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-[11px] font-medium rounded"
                    >
                      Investigating
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportDecision('dismissed')}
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
      )}

      {/* TAB 2: BLACKLIST */}
      {tab === 'blacklist' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddBlacklist}
            className="bg-white border border-[#E5E5E5] rounded p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1">
                Entity Type
              </label>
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
              <label className="block text-xs font-medium text-[#171717] mb-1">
                Entity Value *
              </label>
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
              <label className="block text-xs font-medium text-[#171717] mb-1">
                Written Reason *
              </label>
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
              <div className="p-8 text-center text-xs text-[#737373]">
                No blacklist entries recorded.
              </div>
            ) : (
              blacklist.map((b) => (
                <div
                  key={b._id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-[11px] font-semibold">
                        {b.entryCode}
                      </code>
                      <span className="px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded font-mono text-[10px]">
                        {b.entityType}
                      </span>
                      <span className="font-mono font-medium text-[#171717]">
                        {b.entityValue}
                      </span>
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
                        onClick={() => handleRevokeBlacklist(b._id)}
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
      )}

      {/* TAB 3: APPEALS */}
      {tab === 'appeals' && (
        <div className="bg-white border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
          {appeals.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#737373]">
              No appeals in queue.
            </div>
          ) : (
            appeals.map((a) => (
              <div key={a._id} className="p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <code className="font-mono font-semibold">{a.appealCode}</code>
                    <span className="text-[#737373]">by {a.appellantEmail}</span>
                    <span className="font-mono text-[#171717]">
                      Target: {a.targetIdentifier}
                    </span>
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
                      onClick={() => handleDecideAppeal(a._id, 'approved')}
                      className="h-8 px-3 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium rounded"
                    >
                      Approve &amp; Revoke
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecideAppeal(a._id, 'rejected')}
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
      )}
    </div>
  );
}
