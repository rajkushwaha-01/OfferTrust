import { ALL_SHAREABLE_FIELDS, OFFER_FIELD_LABELS } from '../../services/consentService';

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

export default function OfferPrivacyConfigPanel({
  offers,
  selectedOfferId,
  visibility,
  hiddenFields,
  savingPrivacy,
  onSelectOffer,
  onChangeVisibility,
  onToggleFieldVisible,
  onSubmit,
}) {
  return (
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
            onChange={(e) => onSelectOffer(e.target.value)}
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
        <form onSubmit={onSubmit} className="space-y-5">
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
                      onChange={() => onChangeVisibility(opt.id)}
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
                      onChange={() => onToggleFieldVisible(field)}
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
  );
}
