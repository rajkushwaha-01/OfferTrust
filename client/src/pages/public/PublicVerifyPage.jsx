import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import jsQR from 'jsqr';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Fingerprint,
  Lock,
  QrCode,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import StatusBadge from '../../components/StatusBadge';
import api from '../../services/api';

function extractOfferIdFromInput(raw) {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/\/verify\/([^/?#]+)/i);
  if (match) return decodeURIComponent(match[1]);
  return trimmed;
}

async function computeFileSha256Hex(file) {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function PublicVerifyPage() {
  const { offerId } = useParams();
  const navigate = useNavigate();

  const [queryInput, setQueryInput] = useState(offerId || '');
  const [loading, setLoading] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [qrError, setQrError] = useState('');

  // Client-side SHA-256 PDF verification
  const [hashChecking, setHashChecking] = useState(false);
  const [hashResult, setHashResult] = useState(null); // { fileName, sha256, match }
  const [hashError, setHashError] = useState('');

  const fetchVerification = useCallback(async (id) => {
    const clean = extractOfferIdFromInput(id);
    if (!clean) {
      setResultData(null);
      setNotFoundState(false);
      return;
    }

    setLoading(true);
    setNotFoundState(false);
    setResultData(null);
    setHashResult(null);
    setHashError('');

    try {
      const { data } = await api.get(`/public/verify/${encodeURIComponent(clean)}`);
      setResultData(data.data);
    } catch (err) {
      if (err?.response?.status === 404) {
        setNotFoundState(true);
        setResultData(err.response.data?.data || { result: 'Not Found', offerId: clean });
      } else {
        setQrError('Unable to verify offer right now. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQueryInput(offerId || '');
    if (offerId) {
      fetchVerification(offerId);
    } else {
      setResultData(null);
      setNotFoundState(false);
    }
  }, [offerId, fetchVerification]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setQrError('');
    const extracted = extractOfferIdFromInput(queryInput);
    if (!extracted) return;
    navigate(`/verify/${encodeURIComponent(extracted)}`);
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (!decoded?.data) {
          setQrError('No QR code was detected in the uploaded image.');
          return;
        }
        const extracted = extractOfferIdFromInput(decoded.data);
        if (!extracted) {
          setQrError('QR code did not contain a valid Offer ID.');
          return;
        }
        setQueryInput(extracted);
        navigate(`/verify/${encodeURIComponent(extracted)}`);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setQrError('Could not read the selected image file.');
    };
    img.src = objectUrl;
  };

  const handlePdfIntegrityCheck = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !resultData?.offerId) return;

    setHashChecking(true);
    setHashError('');
    setHashResult(null);

    try {
      const sha256Hash = await computeFileSha256Hex(file);
      const { data } = await api.post(
        `/public/verify/${encodeURIComponent(resultData.offerId)}/hash`,
        { sha256Hash }
      );
      setHashResult({
        fileName: file.name,
        sha256: sha256Hash,
        match: Boolean(data.data?.hashMatch),
      });
    } catch (_err) {
      setHashError('Failed to verify PDF digest against the official record.');
    } finally {
      setHashChecking(false);
    }
  };

  const isGenuine = resultData?.result === 'Genuine' && !notFoundState;

  return (
    <div className="min-h-screen bg-white text-[#171717] flex flex-col">
      <header className="w-full h-14 border-b border-[#E5E5E5] px-4 sm:px-8 flex items-center justify-between">
        <BrandMark to="/" showTag />
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="text-xs font-medium text-[#171717] border border-[#E5E5E5] px-3 py-1.5 rounded hover:bg-[#FAFAFA]"
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 py-10 px-4 sm:px-6">
        <div className="max-w-[640px] mx-auto space-y-6">
          {/* Header Block */}
          <div>
            <span className="inline-block text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[#737373]">
              Public Record Verification
            </span>
            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#171717]">
              Verify Employment Offer
            </h1>
            <p className="mt-1 text-xs text-[#737373] leading-relaxed">
              Confirm whether an Offer ID or QR code corresponds to an official offer issued by a verified organization.
            </p>
          </div>

          {/* Search & QR Scan Card */}
          <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-3">
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#737373] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Enter Offer ID (e.g. OT-2026-849201) or paste verify link"
                  className="w-full h-9 pl-9 pr-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-4 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded transition-colors shrink-0"
              >
                Verify Offer
              </button>
              <label className="h-9 px-3 border border-[#E5E5E5] hover:bg-[#FAFAFA] text-[#171717] text-xs font-medium rounded inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                <QrCode className="w-3.5 h-3.5 text-[#737373]" />
                <span>Scan QR Image</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrImageUpload}
                  className="hidden"
                />
              </label>
            </form>

            {qrError && (
              <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{qrError}</span>
              </div>
            )}
          </div>

          {/* Loading State */}
          {loading && (
            <div className="p-8 bg-white border border-[#E5E5E5] rounded text-center text-xs font-mono text-[#737373]">
              Querying public verification ledger...
            </div>
          )}

          {/* Genuine or Not Found Result */}
          {!loading && resultData && (
            <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
              <div
                className={`px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between ${
                  isGenuine ? 'bg-[#F0FDF4]' : 'bg-[#FEF2F2]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isGenuine ? (
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[#DC2626]" />
                  )}
                  <span
                    className={`text-sm font-semibold ${
                      isGenuine ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {isGenuine ? 'Genuine Official Offer' : 'Not Found / Unverified'}
                  </span>
                </div>
                <StatusBadge
                  status={isGenuine ? 'genuine' : 'rejected'}
                  label={resultData.result}
                />
              </div>

              {isGenuine ? (
                <div className="divide-y divide-[#E5E5E5] text-xs">
                  <div className="px-6 py-3 flex items-center justify-between">
                    <span className="text-[#737373]">Offer ID</span>
                    <span className="font-mono font-medium text-[#171717]">
                      {resultData.offerId}
                    </span>
                  </div>
                  <div className="px-6 py-3 flex items-center justify-between">
                    <span className="text-[#737373]">Issuing Company</span>
                    <span className="font-semibold text-[#171717]">
                      {resultData.issuingCompany}
                    </span>
                  </div>
                  <div className="px-6 py-3 flex items-center justify-between">
                    <span className="text-[#737373]">Verification Status</span>
                    <StatusBadge
                      status="verified"
                      label={resultData.verificationStatus}
                    />
                  </div>
                  <div className="px-6 py-3 flex items-center justify-between">
                    <span className="text-[#737373]">Issue Date</span>
                    <span className="font-mono text-[#171717]">
                      {resultData.issueDate
                        ? new Date(resultData.issueDate).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                          })
                        : '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-xs text-[#525252] space-y-2">
                  <p>
                    No active verified official offer was found for ID{' '}
                    <code className="font-mono px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
                      {resultData.offerId}
                    </code>
                    .
                  </p>
                  <p className="text-[#737373]">
                    {resultData.issuingCompany
                      ? `Record status: ${resultData.verificationStatus}`
                      : 'Verify the Offer ID on the document or ask the candidate to upload the offer inside OfferTrust for AI fraud analysis.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Optional Client-Side SHA-256 Document Integrity Check */}
          {!loading && isGenuine && (
            <div className="p-5 bg-[#FAFAFA] border border-[#E5E5E5] rounded space-y-3">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-[#F97316]" />
                <h2 className="text-xs font-semibold text-[#171717]">
                  Verify PDF Document Integrity (Client-Side SHA-256)
                </h2>
              </div>
              <p className="text-xs text-[#737373] leading-relaxed">
                Select the offer PDF to compute its SHA-256 fingerprint locally inside your browser. The document itself is never uploaded publicly.
              </p>

              <label className="flex items-center justify-center gap-2 px-4 py-3 bg-white border border-dashed border-[#E5E5E5] hover:border-[#171717] rounded cursor-pointer text-xs font-medium text-[#171717] transition-colors">
                <Upload className="w-4 h-4 text-[#737373]" />
                <span>
                  {hashChecking ? 'Computing SHA-256...' : 'Select PDF to check exact hash match'}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfIntegrityCheck}
                  className="hidden"
                />
              </label>

              {hashResult && (
                <div
                  className={`p-3 rounded border text-xs space-y-1 ${
                    hashResult.match
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#16A34A]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <FileCheck2 className="w-4 h-4" />
                    <span>
                      {hashResult.match
                        ? `Exact SHA-256 Match (${hashResult.fileName})`
                        : `Hash Mismatch (${hashResult.fileName} differs from issued PDF)`}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] break-all opacity-90">
                    {hashResult.sha256}
                  </div>
                </div>
              )}

              {hashError && (
                <p className="text-xs text-[#DC2626]">{hashError}</p>
              )}
            </div>
          )}

          {/* Privacy Guarantee Callout */}
          <div className="p-4 bg-[#FAFAFA] border border-[#E5E5E5] rounded flex items-start gap-2.5 text-xs text-[#737373]">
            <Lock className="w-4 h-4 text-[#171717] shrink-0 mt-0.5" />
            <span>
              Privacy guarantee: Public verification exposes only issuing company, verification status, issue date, and authenticity result. Candidate name, email, and salary are never exposed publicly.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
