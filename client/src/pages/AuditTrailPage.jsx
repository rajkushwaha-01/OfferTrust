import { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { extractErrorMessage } from '../services/api';
import { getAuditLogs, verifyAuditIntegrity } from '../services/auditService';

const ACTION_OPTIONS = [
  'all',
  'USER_LOGIN',
  'OFFER_ISSUED',
  'OFFER_UPLOADED',
  'OFFER_STATUS_UPDATED',
  'PRIVACY_UPDATED',
  'CONSENT_REQUESTED',
  'CONSENT_GRANTED',
  'CONSENT_DENIED',
  'CONSENT_REVOKED',
  'HR_DATA_ACCESSED',
  'FRAUD_REPORT_SUBMITTED',
  'FRAUD_REPORT_DECIDED',
  'BLACKLIST_UPDATED',
  'APPEAL_SUBMITTED',
  'APPEAL_DECIDED',
];

export default function AuditTrailPage() {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [integrity, setIntegrity] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const list = await getAuditLogs({
        action: actionFilter,
        search,
      });
      setLogs(list || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load audit logs'));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleVerifyIntegrity = async () => {
    setError('');
    setVerifying(true);
    try {
      const report = await verifyAuditIntegrity();
      setIntegrity(report);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to verify audit log integrity'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Tamper-Evident Audit Trail
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Append-only SHA-256 hash-chained ledger. Records cannot be modified or deleted.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerifyIntegrity}
          disabled={verifying}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{verifying ? 'Recomputing Chain...' : 'Verify Log Integrity'}</span>
        </button>
      </div>

      {/* Integrity Verification Banner */}
      {integrity && (
        <div
          className={`p-4 rounded border flex flex-wrap items-center justify-between gap-3 text-xs ${
            integrity.valid
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#16A34A]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {integrity.valid ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold text-sm">
                {integrity.valid
                  ? 'Audit Chain Integrity Verified'
                  : `Tampering Detected at Sequence #${integrity.brokenAtSequence}`}
              </p>
              <p className="mt-0.5 opacity-90">{integrity.reason}</p>
            </div>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 bg-white/80 rounded border border-current/20">
            {integrity.totalRecords} Total Records Checked
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
        >
          {ACTION_OPTIONS.map((act) => (
            <option key={act} value={act}>
              {act === 'all' ? 'All Actions' : act}
            </option>
          ))}
        </select>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Entity ID, action, or hash..."
            className="w-full h-9 pl-8 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>

      {/* Audit Table */}
      <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                <th className="py-2.5 px-4">Seq</th>
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Actor &amp; Role</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Entity</th>
                <th className="py-2.5 px-4">Previous Hash</th>
                <th className="py-2.5 px-4">Current Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#737373]">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#737373]">
                    No audit entries found for the selected filter.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                      #{log.sequence}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#737373] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#171717]">{log.actorName}</div>
                      <div className="font-mono text-[10px] text-[#737373]">
                        {log.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[#171717]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#525252]">
                      {log.entityType} · {log.entityId}
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-[#737373]">
                      {log.previousHash?.slice(0, 10)}...
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-[#171717]">
                      {log.currentHash?.slice(0, 10)}...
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
