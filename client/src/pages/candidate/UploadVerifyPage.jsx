import { useState } from 'react';
import { AlertCircle, FileText, ShieldCheck, Upload } from 'lucide-react';
import VerificationReportView from '../../components/VerificationReportView';
import { extractErrorMessage } from '../../services/api';
import { uploadAndVerifyOffer } from '../../services/offerService';

export default function UploadVerifyPage() {
  const [file, setFile] = useState(null);
  const [claimedOfferId, setClaimedOfferId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!file) {
      setError('Please select a PDF, PNG, or JPG offer document.');
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append('document', file);
      if (claimedOfferId.trim()) {
        formData.append('claimedOfferId', claimedOfferId.trim());
      }
      const res = await uploadAndVerifyOffer(formData);
      setResult(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to analyze offer document'));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Upload &amp; Verify Offer Letter
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Run SHA-256 hash checks, Gemini AI extraction, domain validation, and fraud signal scoring.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-mono text-[#737373]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
          <span>Untrusted Document Sandbox Active</span>
        </div>
      </div>

      {/* Upload Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E5E5E5] rounded p-6 space-y-5"
      >
        {error && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Offer Document (PDF, PNG, JPG — max 10MB)
            </label>
            <label className="flex flex-col items-center justify-center gap-2 px-6 py-8 border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] hover:bg-[#F4F4F5] cursor-pointer transition-colors">
              {file ? (
                <FileText className="w-6 h-6 text-[#F97316]" />
              ) : (
                <Upload className="w-6 h-6 text-[#737373]" />
              )}
              <span className="text-xs font-medium text-[#171717]">
                {file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : 'Select or drop your offer letter file'}
              </span>
              <span className="text-[11px] text-[#737373]">
                Uploaded files are stored privately with randomized IDs and hashed via SHA-256
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Offer ID (Optional)
              </label>
              <input
                type="text"
                value={claimedOfferId}
                onChange={(e) => setClaimedOfferId(e.target.value)}
                placeholder="e.g. OT-2026-849201"
                className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
              />
              <p className="mt-1 text-[11px] text-[#737373]">
                If printed on the offer letter, OfferTrust cross-checks it against the official registry.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={analyzing}
                className="flex-1 h-9 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
              >
                {analyzing ? 'Analyzing Document...' : 'Analyze & Verify Document'}
              </button>
              {file && (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setError('');
                  }}
                  className="h-9 px-3 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium rounded"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Explainable Verification Report */}
      {result && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#171717]">
            Explainable Verification Report
          </h2>
          <VerificationReportView offer={result.offer} report={result.report} />
        </section>
      )}
    </div>
  );
}
