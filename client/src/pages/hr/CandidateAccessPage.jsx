import { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  Search,
  Send,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import {
  ALL_SHAREABLE_FIELDS,
  createConsentRequest,
  getConsentedOfferData,
  getHrConsentRequests,
  OFFER_FIELD_LABELS,
  searchCandidateByEmail,
} from '../../services/consentService';

function statusToBadge(status) {
  if (status === 'approved') return 'verified';
  if (status === 'pending') return 'pending';
  if (status === 'expired') return 'expired';
  return 'rejected';
}

export default function CandidateAccessPage() {
  const [searchEmail, setSearchEmail] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [requestedFields, setRequestedFields] = useState([
    'companyName',
    'jobRole',
    'verificationStatus',
  ]);
  const [expiresInDays, setExpiresInDays] = useState(14);

  const [requests, setRequests] = useState([]);
  const [viewedConsent, setViewedConsent] = useState(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const list = await getHrConsentRequests();
      setRequests(list || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load consent requests'));
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleSearch = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSearching(true);
    try {
      const res = await searchCandidateByEmail(searchEmail);
      setSearchResult(res);
      setSelectedOfferId(res.offers?.[0]?.offerId || '');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to search candidate'));
      setSearchResult(null);
    } finally {
      setSearching(false);
    }
  };

  const toggleField = (field) => {
    setRequestedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!selectedOfferId) {
      setError('Select an offer to request access for.');
      return;
    }

    setSending(true);
    try {
      await createConsentRequest({
        candidateEmail: searchResult?.candidate?.email || searchEmail,
        offerId: selectedOfferId,
        purpose,
        requestedFields,
        expiresInDays: Number(expiresInDays),
      });
      setPurpose('');
      setMessage(`Access request sent for offer ${selectedOfferId}.`);
      await loadRequests();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to send access request'));
    } finally {
      setSending(false);
    }
  };

  const handleViewApproved = async (requestId) => {
    setError('');
    setViewedConsent(null);
    try {
      const data = await getConsentedOfferData(requestId);
      setViewedConsent(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Access blocked or expired'));
      await loadRequests();
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E5E5E5]">
        <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
          Candidate Access &amp; Consented Data
        </h1>
        <p className="mt-1 text-xs text-[#737373]">
          Look up candidates by email, submit consent access requests with purpose &amp; expiry, and view approved fields only.
        </p>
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

      {/* Search Candidate & Request Access */}
      <section className="bg-white border border-[#E5E5E5] rounded p-6 space-y-5">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-2.5" />
            <input
              type="email"
              required
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              placeholder="Search candidate by email (e.g. student@college.edu)"
              className="w-full h-9 pl-9 pr-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-9 px-4 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded"
          >
            {searching ? 'Searching...' : 'Search Candidate'}
          </button>
        </form>

        {searchResult && (
          <div className="pt-4 border-t border-[#E5E5E5] space-y-5">
            {!searchResult.found || searchResult.offers.length === 0 ? (
              <p className="text-xs text-[#737373]">
                No discoverable (non-private) offers found for this candidate email.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Candidate:{' '}
                    <strong className="text-[#171717]">
                      {searchResult.candidate?.name || searchResult.candidate?.email}
                    </strong>{' '}
                    ({searchResult.candidate?.email})
                  </span>
                  <span className="text-[#737373]">
                    {searchResult.offers.length} discoverable offer(s)
                  </span>
                </div>

                <form onSubmit={handleSendRequest} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#171717] mb-1">
                        Target Offer
                      </label>
                      <select
                        value={selectedOfferId}
                        onChange={(e) => setSelectedOfferId(e.target.value)}
                        className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                      >
                        {searchResult.offers.map((o) => (
                          <option key={o.offerId} value={o.offerId}>
                            {o.offerId} — {o.verificationStatus} ({o.visibility})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#171717] mb-1">
                        Consent Expiry
                      </label>
                      <select
                        value={expiresInDays}
                        onChange={(e) => setExpiresInDays(Number(e.target.value))}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                      >
                        <option value={7}>7 days</option>
                        <option value={14}>14 days</option>
                        <option value={30}>30 days</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#171717] mb-1">
                      Purpose of Access *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="e.g. Pre-joining background and offer verification"
                      className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#171717] mb-2">
                      Requested Offer Fields
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ALL_SHAREABLE_FIELDS.map((f) => (
                        <label
                          key={f}
                          className="flex items-center gap-2 px-2.5 py-1.5 border border-[#E5E5E5] rounded bg-[#FAFAFA] text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={requestedFields.includes(f)}
                            onChange={() => toggleField(f)}
                            className="accent-[#F97316]"
                          />
                          <span>{OFFER_FIELD_LABELS[f]}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171717] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-medium rounded"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sending ? 'Sending...' : 'Send Access Request'}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        )}
      </section>

      {/* Sent Consent Requests */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-[#171717]">
          My Sent Consent Requests
        </h2>

        <div className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  <th className="py-2.5 px-4">Candidate</th>
                  <th className="py-2.5 px-4">Offer ID</th>
                  <th className="py-2.5 px-4">Purpose</th>
                  <th className="py-2.5 px-4">Expiry</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#737373]">
                      No consent requests sent yet.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req._id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                        {req.candidateEmail}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#171717]">
                        {req.offerId}
                      </td>
                      <td className="py-3 px-4 text-[#525252] max-w-xs truncate">
                        {req.purpose}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#737373]">
                        {new Date(req.expiresAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          status={statusToBadge(req.status)}
                          label={req.status}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {req.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => handleViewApproved(req._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F97316] hover:bg-[#EA580C] text-white text-[11px] font-medium rounded"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Approved Fields</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#737373]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Expanded Consented Offer View */}
      {viewedConsent && (
        <section className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#FAFAFA]">
            <div>
              <h3 className="text-sm font-semibold text-[#171717]">
                Consented Offer Data ({viewedConsent.offerData.offerId})
              </h3>
              <p className="text-[11px] text-[#737373]">
                Candidate: {viewedConsent.offerData.candidateEmail}
              </p>
            </div>
            <StatusBadge status="verified" label="Active Consent" />
          </div>

          <div className="divide-y divide-[#E5E5E5] text-xs">
            {ALL_SHAREABLE_FIELDS.map((field) => {
              const isMasked = viewedConsent.maskedFields.includes(field);
              let displayVal = viewedConsent.offerData[field];
              if (!isMasked && (field === 'joiningDate' || field === 'expiryDate') && displayVal) {
                displayVal = new Date(displayVal).toLocaleDateString();
              }
              if (!isMasked && ['ctc', 'fixedSalary', 'variableSalary'].includes(field) && displayVal !== undefined) {
                displayVal = Number(displayVal).toLocaleString();
              }

              return (
                <div
                  key={field}
                  className="px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                >
                  <span className="text-[#737373]">{OFFER_FIELD_LABELS[field]}</span>
                  {isMasked ? (
                    <span className="sm:col-span-2 inline-flex items-center gap-1.5 text-[#737373] italic">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Hidden by candidate privacy policy</span>
                    </span>
                  ) : (
                    <span className="sm:col-span-2 font-medium text-[#171717]">
                      {displayVal ?? '—'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
