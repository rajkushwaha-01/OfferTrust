import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import jsQR from 'jsqr';
import { extractErrorMessage } from '../../services/api';
import SkipLink from '../../components/SkipLink';
import {
  getCompanyPassportKey,
  getPassportPresentation,
  recordPassportVerification,
} from '../../services/passportService';
import { verifyPassportPresentation } from '../../utils/passportCrypto';

const CLAIM_LABELS = {
  company: 'Company',
  role: 'Role',
  ctc: 'CTC',
  fixed: 'Fixed salary',
  variable: 'Variable salary',
  joiningDate: 'Joining date',
  status: 'Offer status',
  ctc_ge_5L: 'CTC at least INR 5 lakh',
  ctc_ge_8L: 'CTC at least INR 8 lakh',
  ctc_ge_12L: 'CTC at least INR 12 lakh',
  ctc_ge_15L: 'CTC at least INR 15 lakh',
  ctc_ge_20L: 'CTC at least INR 20 lakh',
  status_accepted: 'Offer accepted',
  company_verified: 'Company verified',
};

function getPresentationId(value) {
  const input = value.trim();
  if (!input) return '';
  try {
    const url = new URL(input, window.location.origin);
    const match = url.pathname.match(/\/passport\/verify\/([^/]+)\/?$/);
    if (match) return decodeURIComponent(match[1]);
  } catch (_error) {
    return input;
  }
  return /^[a-f0-9]{32}$/i.test(input) ? input : '';
}

export default function PassportVerifyPage() {
  const { presentationId: routePresentationId } = useParams();
  const [input, setInput] = useState(routePresentationId ? `${window.location.origin}/passport/verify/${routePresentationId}` : '');
  const [presentation, setPresentation] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const frameRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const verify = async (inputPresentation) => {
    setBusy(true);
    setError('');
    setResult(null);
    setPresentation(inputPresentation);
    let proofResult;
    try {
      const keyData = await getCompanyPassportKey(inputPresentation.companyId);
      proofResult = await verifyPassportPresentation(inputPresentation, keyData.publicKey);
      let activeStatus;
      try {
        activeStatus = await recordPassportVerification(
          inputPresentation.presentationId,
          inputPresentation,
          proofResult.valid,
          proofResult.reason
        );
      } catch (err) {
        setResult({
          valid: false,
          reason: `Could not check presentation expiry or revocation: ${extractErrorMessage(err)}`,
          companyName: inputPresentation.companyName,
          claims: [],
        });
        return;
      }
      if (!activeStatus.active) {
        proofResult = { valid: false, reason: activeStatus.reason };
      }
      setResult({
        valid: proofResult.valid,
        reason: proofResult.reason,
        companyName: keyData.companyName,
        claims: proofResult.valid ? inputPresentation.disclosedClaims || [] : [],
      });
    } catch (err) {
      let reason = extractErrorMessage(err, 'Could not retrieve the company public key');
      try {
        await recordPassportVerification(
          inputPresentation.presentationId,
          inputPresentation,
          false,
          reason
        );
      } catch (auditError) {
        reason = `${reason} (audit logging failed: ${extractErrorMessage(auditError)})`;
      }
      setResult({
        valid: false,
        reason,
        companyName: inputPresentation.companyName,
        claims: [],
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (value = input) => {
    setError('');
    let parsed;
    try {
      if (value.trim().startsWith('{')) {
        parsed = JSON.parse(value);
        if (!parsed.presentationId) throw new Error('Presentation ID is missing');
      } else {
        const id = getPresentationId(value);
        if (!id) throw new Error('Paste a passport link, presentation ID, or presentation JSON');
        const fetched = await getPassportPresentation(id);
        if (!fetched.active) {
          await recordPassportVerification(id, null, false, fetched.reason);
          setPresentation(null);
          setResult({ valid: false, reason: fetched.reason, companyName: '', claims: [] });
          return;
        }
        parsed = fetched.presentation;
      }
      await verify(parsed);
    } catch (err) {
      setPresentation(null);
      setResult(null);
      setError(extractErrorMessage(err, err.message || 'Invalid passport presentation'));
    }
  };

  const runTamperTest = async () => {
    if (!presentation?.disclosedClaims?.length) return;
    const changed = structuredClone(presentation);
    const claim = changed.disclosedClaims[0];
    if (typeof claim.value === 'boolean') claim.value = !claim.value;
    else if (typeof claim.value === 'number') claim.value += 1;
    else claim.value = `${claim.value} (edited)`;
    await verify(changed);
  };

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          const context = canvas.getContext('2d', { willReadFrequently: true });
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, image.width, image.height);
          if (code?.data) {
            setInput(code.data);
            stopCamera();
            handleVerify(code.data);
            return;
          }
        }
        frameRef.current = requestAnimationFrame(scanFrame);
      };
      frameRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      stopCamera();
      setError(extractErrorMessage(err, 'Camera access is unavailable'));
    }
  };

  return (
    <main id="main-content" className="min-h-screen bg-[#FAFAFA] px-4 py-10 text-[#171717]">
      <SkipLink />
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#C2410C]">OfferTrust · Offer Passport</p>
          <h1 className="text-2xl font-semibold">Verify a presentation</h1>
          <p className="text-sm text-[#737373]">
            The browser checks the company signature and disclosed claims. Undisclosed claims are not shown.
          </p>
        </header>

        <section className="space-y-3 rounded border border-[#E5E5E5] bg-white p-5">
          <label htmlFor="presentation-input" className="block text-xs font-medium text-[#525252]">Paste a presentation link, ID, or JSON</label>
          <textarea
            id="presentation-input"
            rows={4}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="https://.../passport/verify/<presentation-id>"
            className="w-full rounded border border-[#E5E5E5] p-3 text-xs outline-none focus:border-[#F97316]"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !input.trim()} onClick={() => handleVerify()} className="rounded bg-[#171717] px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
              {busy ? 'Verifying...' : 'Verify presentation'}
            </button>
            <button type="button" disabled={scanning} onClick={startCamera} className="rounded border border-[#E5E5E5] px-4 py-2 text-xs font-medium disabled:opacity-50">
              {scanning ? 'Scanning...' : 'Scan QR with camera'}
            </button>
            {scanning && <button type="button" onClick={stopCamera} className="rounded border border-[#E5E5E5] px-4 py-2 text-xs">Stop scan</button>}
          </div>
          {scanning && (
            <div className="space-y-2">
              <video
                ref={videoRef}
                muted
                playsInline
                aria-label="Camera preview for scanning a passport QR code"
                className="max-h-72 w-full bg-black object-contain"
              />
              <canvas ref={canvasRef} className="hidden" />
              <p className="text-[11px] text-[#737373]">Point the camera at the candidate's QR code.</p>
            </div>
          )}
        </section>

        {error && <div role="alert" aria-live="assertive" className="rounded border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]">{error}</div>}
        {result && (
          <section aria-live="polite" className={`space-y-4 rounded border p-5 ${result.valid ? 'border-green-300 bg-green-50' : 'border-red-300 bg-red-50'}`}>
            <div>
              <h2 className={`text-lg font-semibold ${result.valid ? 'text-green-800' : 'text-red-800'}`}>
                {result.valid ? `Verified by ${result.companyName}` : 'Tampered'}
              </h2>
              {!result.valid && <p className="mt-1 text-sm text-red-700">{result.reason}</p>}
              {result.valid && <p className="mt-1 text-xs text-green-800">Offer {presentation?.offerId} · Expires {new Date(presentation?.expiresAt).toLocaleString()}</p>}
            </div>
            {result.valid && (
              <dl className="space-y-2 rounded border border-green-200 bg-white p-4 text-xs">
                {result.claims.map((claim) => (
                  <div key={claim.name} className="flex justify-between gap-4 border-b border-[#F0F0F0] pb-2 last:border-0 last:pb-0">
                    <dt className="text-[#737373]">{CLAIM_LABELS[claim.name] || claim.name}</dt>
                    <dd className="text-right font-medium text-[#171717]">{typeof claim.value === 'boolean' ? (claim.value ? 'Yes' : 'No') : String(claim.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {presentation?.disclosedClaims?.length > 0 && (
              <button type="button" disabled={busy} onClick={runTamperTest} className="rounded border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                Tamper test
              </button>
            )}
          </section>
        )}
        <p className="text-[11px] text-[#737373]">
          Verification requires an online expiry/revocation check. Signature and commitment verification runs in this browser.
        </p>
      </div>
    </main>
  );
}
