import { Search, Send } from 'lucide-react';
import {
  ALL_SHAREABLE_FIELDS,
  OFFER_FIELD_LABELS,
} from '../../services/consentService';

export default function CandidateSearchConsentForm({
  searchEmail,
  searching,
  searchResult,
  selectedOfferId,
  purpose,
  requestedFields,
  expiresInDays,
  sending,
  onChangeSearchEmail,
  onSearch,
  onChangeSelectedOfferId,
  onChangeExpiresInDays,
  onChangePurpose,
  onToggleField,
  onSendRequest,
}) {
  return (
    <section className="bg-white border border-[#E5E5E5] rounded p-6 space-y-5">
      <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#737373] absolute left-3 top-2.5" />
          <input
            type="email"
            required
            value={searchEmail}
            onChange={(e) => onChangeSearchEmail(e.target.value)}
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

              <form onSubmit={onSendRequest} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#171717] mb-1">
                      Target Offer
                    </label>
                    <select
                      value={selectedOfferId}
                      onChange={(e) => onChangeSelectedOfferId(e.target.value)}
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
                      onChange={(e) => onChangeExpiresInDays(Number(e.target.value))}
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
                    onChange={(e) => onChangePurpose(e.target.value)}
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
                          onChange={() => onToggleField(f)}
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
  );
}
