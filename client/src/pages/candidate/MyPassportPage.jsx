import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, ShieldCheck } from 'lucide-react';
import { extractErrorMessage } from '../../services/api';
import {
  createPassportPresentation,
  getMyPassports,
  revokePassportPresentation,
} from '../../services/passportService';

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

function displayClaim(value) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

export default function MyPassportPage() {
  const [passports, setPassports] = useState([]);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [selectedClaims, setSelectedClaims] = useState([]);
  const [presentation, setPresentation] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadPassports = useCallback(async () => {
    try {
      setLoading(true);
      const list = await getMyPassports();
      setPassports(list);
      setSelectedOfferId((current) =>
        list.some((passport) => passport.offerId === current)
          ? current
          : list[0]?.offerId || ''
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load your offer passports'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPassports();
  }, [loadPassports]);

  const passport = passports.find((item) => item.offerId === selectedOfferId);
  const claims = passport?.claims || [];
  const claimValues = useMemo(
    () => new Map(claims.map(({ name, value }) => [name, value])),
    [claims]
  );

  const toggleClaim = (name) => {
    setSelectedClaims((current) =>
      current.includes(name)
        ? current.filter((claim) => claim !== name)
        : [...current, name]
    );
    setPresentation(null);
    setMessage('');
  };

  const handleCreate = async () => {
    setError('');
    setMessage('');
    setPresentation(null);
    setBusy(true);
    try {
      const result = await createPassportPresentation(selectedOfferId, selectedClaims);
      setPresentation(result);
      await loadPassports();
      setMessage('A short-lived selective-disclosure presentation was created.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create the presentation'));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (presentationId) => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await revokePassportPresentation(presentationId);
      if (presentation?.presentation.presentationId === presentationId) {
        setPresentation(null);
      }
      await loadPassports();
      setMessage('The presentation has been revoked.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not revoke the presentation'));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(presentation.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (_error) {
      setError('Clipboard access is unavailable. Copy the presentation link manually.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E5E5E5] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[#171717]">My Passport</h1>
        <p className="mt-1 text-xs text-[#737373]">
          Share only the offer claims you choose. Presentations expire after ten minutes.
        </p>
      </header>

      {error && <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {message && <div role="status" className="rounded border border-green-200 bg-green-50 p-3 text-xs text-green-700">{message}</div>}

      {loading ? (
        <p className="text-sm text-[#737373]">Loading your passports...</p>
      ) : passports.length === 0 ? (
        <section className="rounded border border-[#E5E5E5] bg-white p-6 text-sm text-[#737373]">
          You do not have an official offer passport yet. Passports are created for official company-issued offers.
        </section>
      ) : (
        <>
          <label className="block max-w-xl space-y-1.5 text-xs font-medium text-[#525252]">
            Offer passport
            <select
              value={selectedOfferId}
              onChange={(event) => {
                setSelectedOfferId(event.target.value);
                setSelectedClaims([]);
                setPresentation(null);
              }}
              className="w-full rounded border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#171717]"
            >
              {passports.map((item) => (
                <option key={item.offerId} value={item.offerId}>
                  {item.companyName} — {item.jobRole} ({item.offerId})
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-3 rounded border border-[#E5E5E5] bg-white p-5">
              <h2 className="text-sm font-semibold">Choose claims to disclose</h2>
              {claims.map(({ name }) => (
                <label key={name} className="flex items-center gap-2 text-xs text-[#404040]">
                  <input
                    type="checkbox"
                    checked={selectedClaims.includes(name)}
                    onChange={() => toggleClaim(name)}
                    className="accent-[#F97316]"
                  />
                  <span>{CLAIM_LABELS[name] || name}</span>
                </label>
              ))}
              <button
                type="button"
                disabled={!selectedClaims.length || busy}
                onClick={handleCreate}
                className="mt-2 rounded bg-[#F97316] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Creating...' : 'Create presentation & QR'}
              </button>
            </section>

            <section className="space-y-3 rounded border border-[#E5E5E5] bg-[#FAFAFA] p-5">
              <h2 className="text-sm font-semibold">Verifier preview</h2>
              <p className="text-[11px] text-[#737373]">Only checked values are included in the presentation.</p>
              <dl className="space-y-2 text-xs">
                {claims.map(({ name }) => (
                  <div key={name} className="flex justify-between gap-4 border-b border-[#E5E5E5] pb-2">
                    <dt className="text-[#737373]">{CLAIM_LABELS[name] || name}</dt>
                    <dd className="text-right font-medium text-[#171717]">
                      {selectedClaims.includes(name)
                        ? displayClaim(claimValues.get(name))
                        : 'Not disclosed'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          {presentation && (
            <section className="flex flex-col gap-5 rounded border border-[#BBF7D0] bg-[#F0FDF4] p-5 sm:flex-row sm:items-start">
              <img src={presentation.qrCodeDataUrl} alt="QR code for the passport presentation" className="h-48 w-48 border border-[#E5E5E5] bg-white p-2" />
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#166534]">
                  <ShieldCheck className="h-4 w-4" /> Presentation ready
                </div>
                <p className="text-xs text-[#525252]">
                  Expires {new Date(presentation.presentation.expiresAt).toLocaleString()}.
                </p>
                <div className="flex gap-2">
                  <input readOnly value={presentation.url} aria-label="Presentation link" className="min-w-0 flex-1 rounded border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs" />
                  <button type="button" onClick={copyLink} className="inline-flex items-center gap-1 rounded border border-[#E5E5E5] bg-white px-2.5 text-xs">
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRevoke(presentation.presentation.presentationId)}
                  className="rounded border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  Revoke presentation
                </button>
              </div>
            </section>
          )}

          {passport?.presentations?.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Recent presentations</h2>
              {passport.presentations.map((item) => {
                const revoked = Boolean(item.revokedAt);
                const expired = new Date(item.expiresAt) <= new Date();
                return (
                  <div key={item.presentationId} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E5E5E5] bg-white px-3 py-2 text-xs">
                    <span className="text-[#525252]">
                      {(item.disclosedClaimNames || []).map((name) => CLAIM_LABELS[name] || name).join(', ')}
                      {' · '}
                      {revoked ? 'Revoked' : expired ? 'Expired' : `Expires ${new Date(item.expiresAt).toLocaleString()}`}
                    </span>
                    {!revoked && !expired && (
                      <button type="button" disabled={busy} onClick={() => handleRevoke(item.presentationId)} className="text-red-700 hover:underline">
                        Revoke
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
