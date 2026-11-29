import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Flag, Scale } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { getMyAppeals, getMyFraudReports } from '../services/governanceService';
import FraudReportTab from './governance/FraudReportTab';
import AppealsTab from './governance/AppealsTab';

export default function ReportAndAppealsPage() {
  const { user } = useAuth();
  const canReportFraud = user?.role === 'candidate' || user?.role === 'hr';
  const [tab, setTab] = useState(canReportFraud ? 'fraud' : 'appeals');

  const [reports, setReports] = useState([]);
  const [appeals, setAppeals] = useState([]);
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
        <FraudReportTab
          reports={reports}
          onSuccess={setMessage}
          onError={setError}
          onReload={loadData}
        />
      ) : (
        <AppealsTab
          appeals={appeals}
          onSuccess={setMessage}
          onError={setError}
          onReload={loadData}
        />
      )}
    </div>
  );
}
