import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { extractErrorMessage } from '../../services/api';
import {
  createConsentRequest,
  getConsentedOfferData,
  getHrConsentRequests,
  searchCandidateByEmail,
} from '../../services/consentService';
import CandidateSearchConsentForm from './CandidateSearchConsentForm';
import SentConsentRequestsTable from './SentConsentRequestsTable';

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

      <CandidateSearchConsentForm
        searchEmail={searchEmail}
        searching={searching}
        searchResult={searchResult}
        selectedOfferId={selectedOfferId}
        purpose={purpose}
        requestedFields={requestedFields}
        expiresInDays={expiresInDays}
        sending={sending}
        onChangeSearchEmail={setSearchEmail}
        onSearch={handleSearch}
        onChangeSelectedOfferId={setSelectedOfferId}
        onChangeExpiresInDays={setExpiresInDays}
        onChangePurpose={setPurpose}
        onToggleField={toggleField}
        onSendRequest={handleSendRequest}
      />

      <SentConsentRequestsTable
        requests={requests}
        viewedConsent={viewedConsent}
        onViewApproved={handleViewApproved}
      />
    </div>
  );
}
