import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, Ban, CheckCircle2, Flag, Scale } from 'lucide-react';
import FraudReportsTab from './FraudReportsTab';
import BlacklistTab from './BlacklistTab';
import AppealsTab from './AppealsTab';
import { extractErrorMessage } from '../../services/api';
import {
  addBlacklistEntry,
  decideAppeal,
  decideFraudReport,
  getAdminAppeals,
  getAdminFraudReports,
  getBlacklistEntries,
  revokeBlacklistEntry,
} from '../../services/governanceService';

function statusToBadge(status) {
  if (status === 'approved' || status === 'dismissed' || status === 'revoked') return 'verified';
  if (status === 'pending' || status === 'investigating') return 'pending';
  return 'rejected';
}

export default function GovernanceQueuePage() {
  const [tab, setTab] = useState('reports');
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

  const tabs = [
    { id: 'reports', label: `Fraud Reports (${reports.length})`, icon: Flag },
    { id: 'blacklist', label: `Blacklist (${blacklist.length})`, icon: Ban },
    { id: 'appeals', label: `Appeals (${appeals.length})`, icon: Scale },
  ];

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
          {tabs.map((item) => {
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

      {tab === 'reports' && (
        <FraudReportsTab
          reports={reports}
          selectedReport={selectedReport}
          setSelectedReport={setSelectedReport}
          reportReason={reportReason}
          setReportReason={setReportReason}
          blacklistOnConfirm={blacklistOnConfirm}
          setBlacklistOnConfirm={setBlacklistOnConfirm}
          onDecision={handleReportDecision}
          statusToBadge={statusToBadge}
        />
      )}

      {tab === 'blacklist' && (
        <BlacklistTab
          blacklist={blacklist}
          blType={blType}
          setBlType={setBlType}
          blValue={blValue}
          setBlValue={setBlValue}
          blReason={blReason}
          setBlReason={setBlReason}
          revokeReasonMap={revokeReasonMap}
          setRevokeReasonMap={setRevokeReasonMap}
          onAddBlacklist={handleAddBlacklist}
          onRevokeBlacklist={handleRevokeBlacklist}
          statusToBadge={statusToBadge}
        />
      )}

      {tab === 'appeals' && (
        <AppealsTab
          appeals={appeals}
          appealReasonMap={appealReasonMap}
          setAppealReasonMap={setAppealReasonMap}
          onDecideAppeal={handleDecideAppeal}
          statusToBadge={statusToBadge}
        />
      )}
    </div>
  );
}
