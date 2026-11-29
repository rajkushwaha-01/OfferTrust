import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import DuplicateWarningsPanel from './DuplicateWarningsPanel';
import { getOfferPdfUrl } from '../services/offerService';

function statusToBadge(status) {
  if (status === 'Verified') return 'verified';
  if (status === 'Pending Verification') return 'pending';
  return 'rejected';
}

function riskBadgeClasses(riskLevel) {
  if (riskLevel === 'Low') return 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]';
  if (riskLevel === 'Medium') return 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]';
  return 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]';
}

function barColor(score) {
  if (score >= 65) return 'bg-[#DC2626]';
  if (score >= 30) return 'bg-[#D97706]';
  return 'bg-[#16A34A]';
}

function formatAmount(val) {
  return val !== null && val !== undefined ? Number(val).toLocaleString() : '—';
}

function buildExtractedRows(ext, offer) {
  return [
    ['Company Name', ext.companyName || offer?.companyName || '—'],
    ['Job Role', ext.jobRole || offer?.jobRole || '—'],
    ['Location', ext.location || offer?.location || '—'],
    ['Total CTC', formatAmount(ext.ctc)],
    ['Fixed Salary', formatAmount(ext.fixedSalary)],
    ['Variable Salary', formatAmount(ext.variableSalary)],
    ['Joining Date', ext.joiningDate || '—'],
    ['HR Name', ext.hrName || '—'],
    ['HR Email', ext.hrEmail || '—'],
    ['Document Offer ID', ext.offerId || '—'],
    ['Signatory', ext.signatory || '—'],
    [
      'Payment / Deposit Demands',
      ext.paymentOrDepositDemands
        ? `Yes (${ext.paymentDemandDetails || 'Fee requested'})`
        : 'None detected',
    ],
  ];
}

/**
 * Displays fraud score, explainable verification signals, and extracted offer metadata.
 *
 * @param {Object} props
 * @param {Object} [props.offer] - Associated offer object.
 * @param {Object} [props.report] - VerificationReport object.
 */
export default function VerificationReportView({ offer, report }) {
  if (!report) {
    return (
      <div className="p-6 border border-[#E5E5E5] rounded bg-white text-xs text-[#737373]">
        No AI verification report attached to this offer.
      </div>
    );
  }

  const extractedRows = buildExtractedRows(report.extracted || {}, offer);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Pane: Fraud Score & Explainable Signals */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#171717]">
              Fraud Score &amp; Risk
            </span>
            <StatusBadge
              status={statusToBadge(report.verificationStatus)}
              label={report.verificationStatus}
            />
          </div>

          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-3xl font-semibold font-mono text-[#171717]">
                {report.fraudScore}
              </span>
              <span className="text-xs font-mono text-[#737373]"> / 100</span>
            </div>
            <span
              className={`px-2.5 py-1 text-xs font-medium rounded border ${riskBadgeClasses(
                report.riskLevel
              )}`}
            >
              {report.riskLevel} Risk
            </span>
          </div>

          <div className="w-full h-2 bg-[#F4F4F5] rounded overflow-hidden">
            <div
              className={`h-full transition-all ${barColor(report.fraudScore)}`}
              style={{ width: `${Math.min(100, Math.max(4, report.fraudScore))}%` }}
            />
          </div>

          <div className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
              Recommended Next Action
            </span>
            <p className="text-xs text-[#171717] leading-relaxed">
              {report.recommendedAction}
            </p>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#737373] pt-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{report.disclaimer}</span>
          </div>
        </div>

        {/* Explainable Signals */}
        <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#171717]">
              Explainable Verification Signals
            </h3>
            <span className="text-[10px] font-mono text-[#737373]">
              {report.geminiStatus}
            </span>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {(report.signals || []).map((sig, idx) => (
              <div key={`${sig.code}-${idx}`} className="p-4 flex items-start gap-3">
                {sig.severity === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                ) : sig.severity === 'critical' ? (
                  <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#171717]">
                      {sig.label}
                    </span>
                    {sig.points !== 0 && (
                      <span className="text-[10px] font-mono text-[#737373]">
                        {sig.points > 0 ? `+${sig.points}` : sig.points} pts
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#737373] leading-relaxed">
                    {sig.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Pane: Extracted Structured Information */}
      <div className="lg:col-span-7 bg-white border border-[#E5E5E5] rounded overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#171717]">
              Extracted Offer Information
            </h3>
            <p className="text-[11px] text-[#737373] mt-0.5">
              Record ID: <span className="font-mono">{report.offerId}</span>
            </p>
          </div>
          {offer?.offerId && (
            <a
              href={getOfferPdfUrl(offer.offerId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded text-xs font-medium text-[#171717]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download File</span>
            </a>
          )}
        </div>

        {report.summary && (
          <div className="px-5 py-3 bg-[#FAFAFA] border-b border-[#E5E5E5] text-xs text-[#525252]">
            {report.summary}
          </div>
        )}

        <div className="divide-y divide-[#E5E5E5] text-xs">
          {extractedRows.map(([label, val]) => (
            <div
              key={label}
              className="px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <span className="text-[#737373]">{label}</span>
              <span className="sm:col-span-2 font-medium text-[#171717] break-words">
                {val}
              </span>
            </div>
          ))}
          <div className="px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#FAFAFA]">
            <span className="text-[#737373]">Document SHA-256</span>
            <span className="sm:col-span-2 font-mono text-[11px] text-[#171717] break-all">
              {report.fileHash}
            </span>
          </div>
        </div>

        {report.exactHashMatchOfferId && (
          <div className="px-5 py-3 border-t border-[#E5E5E5] bg-[#F0FDF4] flex items-center gap-2 text-xs text-[#16A34A]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Matched official OfferTrust PDF hash for Offer ID{' '}
              <strong className="font-mono">{report.exactHashMatchOfferId}</strong>
            </span>
          </div>
        )}

        {!report.exactHashMatchOfferId && report.matchedOfficialOfferId && (
          <div className="px-5 py-3 border-t border-[#E5E5E5] bg-[#FFFBEB] flex items-center gap-2 text-xs text-[#D97706]">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              Referenced official Offer ID{' '}
              <strong className="font-mono">{report.matchedOfficialOfferId}</strong>{' '}
              (file hash differs from original generated PDF)
            </span>
          </div>
        )}
      </div>

      {/* Full-width Duplicate & Collision Panel */}
      <div className="lg:col-span-12">
        <DuplicateWarningsPanel duplicates={report.duplicates || []} />
      </div>
    </div>
  );
}
