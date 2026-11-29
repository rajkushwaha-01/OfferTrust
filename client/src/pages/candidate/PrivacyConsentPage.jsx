import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import { getMyOffers } from '../../services/offerService';
import {
  ALL_SHAREABLE_FIELDS,
  decideConsentRequest,
  getCandidateConsentRequests,
  OFFER_FIELD_LABELS,
  revokeConsentRequest,
  updateOfferPrivacy,
} from '../../services/consentService';

const VISIBILITY_OPTIONS = [
  {
    id: 'private',
    label: 'Private',
    description: 'Hidden from HR email search and consent requests.',
  },
  {
    id: 'restricted',
    label: 'Restricted (Default)',
    description: 'HR can see offer ID only and request explicit field access.',
  },
  {
    id: 'verified_only',
    label: 'Verified Only',
    description: 'Visible as a verified record for field-level consent requests.',
  },
];

function consentStatusToBadge(status) {
  if (status === 'approved') return 'verified';
  if (status === 'pending') return 'pending';
  if (status === 'expired') return 'expired';
  return 'rejected';
}

export default function PrivacyConsentPage() {
  const [offers, setOffers] = useState([]);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [visibility, setVisibility] = useState('restricted');
  const [hiddenFields, setHiddenFields] = useState([]);

  const [requests, setRequests] = useState([]);
  const [approvedSelection, setApprovedSelection] = useState({});
  const [reqFilter, setReqFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [offerList, reqList] = await Promise.all([
        getMyOffers(),
        getCandidateConsentRequests(),
      ]);
      setOffers(offerList || []);
      setRequests(reqList || []);

      if (offerList?.length > 0) {
        const chosen =
          offerList.find((o) => o.offerId === selectedOfferId) || offerList[0];
        setSelectedOfferId(chosen.offerId);
        setVisibility(chosen.privacy?.visibility || 'restricted');
        setHiddenFields(chosen.privacy?.hiddenFields || []);
      }

      const initialFields = {};
      for (const r of reqList || []) {
        if (r.status === 'pending') {
          initialFields[r._id] = [...(r.requestedFields || [])];
        }
      }
      setApprovedSelection(initialFields);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load privacy settings'));
    } finally {
      setLoading(false);
    }
  }, [selectedOfferId]);

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectOffer = (offerId) => {
    setSelectedOfferId(offerId);
    const chosen = offers.find((o) => o.offerId === offerId);
    if (chosen) {
      setVisibility(chosen.privacy?.visibility || 'restricted');
      setHiddenFields(chosen.privacy?.hiddenFields || []);
    }
  };

  const toggleFieldVisible = (field) => {
    setHiddenFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    if (!selectedOfferId) return;
    setMessage('');
    setError('');
    setSavingPrivacy(true);
    try {
      await updateOfferPrivacy(selectedOfferId, { visibility, hiddenFields });
      setMessage(`Privacy policy updated for ${selectedOfferId}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save privacy settings'));
    } finally {
      setSavingPrivacy(false);
    }
  };

  const toggleRequestField = (reqId, field) => {
    setApprovedSelection((prev) => {
      const current = prev[reqId] || [];
      const next = current.includes(field)
        ? current.filter((f) => f !== field)
        : [...current, field];
      return { ...prev, [reqId]: next };
    });
  };

  const handleDecide = async (reqId, decision) => {
    setMessage('');
    setError('');
    try {
      await decideConsentRequest(reqId, {
        decision,
        approvedFields:
          decision === 'approve' ? approvedSelection[reqId] || [] : [],
      });
      setMessage(
        decision === 'approve'
          ? 'Consent granted for selected fields.'
          : 'Access request denied.'
      );
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit consent decision'));
    }
  };

  const handleRevoke = async (reqId) => {
    setMessage('');
    setError('');
    try {
      await revokeConsentRequest(reqId);
      setMessage('Consent revoked immediately. Further HR access is blocked.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to revoke consent'));
    }
  };

  const filteredRequests = requests.filter((r) =>
    reqFilter === 'all' ? true : r.status === reqFilter
  );

  if (loading) {
    return (
      <div className="py-16 text-center text-xs font-mono text-[#737373]">
        Loading privacy &amp; consent controls...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            Privacy &amp; Consent Controls
          </h1>
          <p className="mt-1 text-xs text-[#737373]">
            Configure per-offer field visibility and approve, deny, or immediately revoke HR access requests.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-mono text-[#737373]">
          <Lock className="w-3.5 h-3.5 text-[#F97316]" />
          <span>Backend Field-Level Masking Active</span>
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

      {/* Per-Offer Visibility & Field Controls */}
      <section className="bg-white border border-[#E5E5E5] rounded p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E5E5]">
          <div>
            <h2 className="text-sm font-semibold text-[#171717]">
              Per-Offer Privacy Configuration
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Unchecked fields remain masked by backend policy even if previously requested.
            </p>
          </div>

          {offers.length > 0 && (
            <select
              value={selectedOfferId}
              onChange={(e) => handleSelectOffer(e.target.value)}
              className="h-9 px-3 text-xs font-mono bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            >
              {offers.map((o) => (
                <option key={o.offerId} value={o.offerId}>
                  {o.offerId} · {o.companyName} ({o.jobRole})
                </option>
              ))}
            </select>
          )}
        </div>

        {offers.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#737373]">
            You have no offers yet. Received or uploaded offers can be configured here.
          </div>
        ) : (
          <form onSubmit={handleSavePrivacy} className="space-y-5">
            <div>
              <span className="block text-xs font-medium text-[#171717] mb-2">
                Offer Visibility Mode
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {VISIBILITY_OPTIONS.map((opt) => (
                  <label
                    key={opt.id}
                    className={`p-3.5 border rounded cursor-pointer transition-colors ${
                      visibility === opt.id
                        ? 'border-[#F97316] bg-[#FFF7ED]'
                        : 'border-[#E5E5E5] bg-white hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="visibility"
                        checked={visibility === opt.id}
                        onChange={() => setVisibility(opt.id)}
                        className="accent-[#F97316]"
                      />
                      <span className="text-xs font-semibold text-[#171717]">
                        {opt.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#737373] leading-relaxed">
                      {opt.description}
                    </p>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#171717] mb-2">
                Field-Level Visibility (checked = allowed when consent granted)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {ALL_SHAREABLE_FIELDS.map((field) => {
                  const isVisible = !hiddenFields.includes(field);
                  return (
                    <label
                      key={field}
                      className="flex items-center gap-2 px-3 py-2 border border-[#E5E5E5] rounded bg-[#FAFAFA] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={() => toggleFieldVisible(field)}
                        className="accent-[#F97316]"
                      />
                      <span className={isVisible ? 'text-[#171717]' : 'text-[#737373] line-through'}>
                        {OFFER_FIELD_LABELS[field]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPrivacy}
                className="px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded"
              >
                {savingPrivacy ? 'Saving...' : 'Save Privacy Settings'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* HR Access Requests & Grants */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#171717]">
              HR Access Requests &amp; Active Grants
            </h2>
            <p className="text-xs text-[#737373]">
              Review incoming HR requests, choose exact fields to share, or revoke access at any time.
            </p>
          </div>

          <div className="inline-flex flex-wrap p-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-xs">
            {['all', 'pending', 'approved', 'denied', 'revoked', 'expired'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setReqFilter(tab)}
                className={`px-2.5 py-1 rounded capitalize font-medium ${
                  reqFilter === tab
                    ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                    : 'text-[#737373] hover:text-[#171717]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredRequests.length === 0 ? (
            <div className="p-8 bg-white border border-[#E5E5E5] rounded text-center text-xs text-[#737373]">
              No consent requests found in this filter.
            </div>
          ) : (
            filteredRequests.map((req) => (
              <div
                key={req._id}
                className="p-5 bg-white border border-[#E5E5E5] rounded space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#F97316]" />
                      <span className="text-sm font-semibold text-[#171717]">
                        {req.requesterCompanyName}
                      </span>
                      <span className="text-xs text-[#737373]">
                        ({req.requesterHrName} · {req.requesterHrEmail})
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#525252]">
                      Offer: <code className="font-mono">{req.offerId}</code> · Purpose:{' '}
                      {req.purpose}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-[#737373]">
                      Expires {new Date(req.expiresAt).toLocaleDateString()}
                    </span>
                    <StatusBadge status={consentStatusToBadge(req.status)} label={req.status} />
                  </div>
                </div>

                {req.status === 'pending' ? (
                  <div className="p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded space-y-3">
                    <span className="block text-[11px] font-medium text-[#171717]">
                      Select fields to approve:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {req.requestedFields.map((f) => {
                        const checked = (approvedSelection[req._id] || []).includes(f);
                        return (
                          <label
                            key={f}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E5E5E5] rounded text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRequestField(req._id, f)}
                              className="accent-[#F97316]"
                            />
                            <span>{OFFER_FIELD_LABELS[f] || f}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDecide(req._id, 'approve')}
                        className="px-3 py-1.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded"
                      >
                        Approve Selected Fields
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecide(req._id, 'deny')}
                        className="px-3 py-1.5 border border-[#E5E5E5] hover:bg-[#FEF2F2] hover:text-[#DC2626] text-xs font-medium rounded"
                      >
                        Deny Request
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E5E5] text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[#737373]">
                        {req.status === 'approved' ? 'Approved fields:' : 'Requested fields:'}
                      </span>
                      {(req.status === 'approved' ? req.approvedFields : req.requestedFields).map(
                        (f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[11px] text-[#171717]"
                          >
                            {OFFER_FIELD_LABELS[f] || f}
                          </span>
                        )
                      )}
                    </div>

                    {req.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(req._id)}
                        className="px-3 py-1.5 border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium rounded"
                      >
                        Revoke Immediately
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
