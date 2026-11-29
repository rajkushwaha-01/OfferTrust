import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { extractErrorMessage } from '../../services/api';
import { getMyOffers } from '../../services/offerService';
import {
  decideConsentRequest,
  getCandidateConsentRequests,
  revokeConsentRequest,
  updateOfferPrivacy,
} from '../../services/consentService';
import OfferPrivacyConfigPanel from './OfferPrivacyConfigPanel';
import ConsentRequestsList from './ConsentRequestsList';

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
      <div className="pb-4 border-b border-[#E5E5E5]">
        <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
          Privacy &amp; Consent
        </h1>
        <p className="mt-1 text-xs text-[#737373]">
          Configure per-offer field visibility and manage HR access requests.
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

      <OfferPrivacyConfigPanel
        offers={offers}
        selectedOfferId={selectedOfferId}
        visibility={visibility}
        hiddenFields={hiddenFields}
        savingPrivacy={savingPrivacy}
        onSelectOffer={handleSelectOffer}
        onChangeVisibility={setVisibility}
        onToggleFieldVisible={toggleFieldVisible}
        onSubmit={handleSavePrivacy}
      />

      <ConsentRequestsList
        filteredRequests={filteredRequests}
        reqFilter={reqFilter}
        approvedSelection={approvedSelection}
        onChangeFilter={setReqFilter}
        onToggleRequestField={toggleRequestField}
        onDecide={handleDecide}
        onRevoke={handleRevoke}
      />
    </div>
  );
}
