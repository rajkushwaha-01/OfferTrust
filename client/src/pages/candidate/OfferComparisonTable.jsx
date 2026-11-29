export default function OfferComparisonTable({ comparedOffers, onClear }) {
  if (comparedOffers.length < 2) return null;

  const rows = [
    ['Offer ID', (o) => o.offerId],
    ['Job Role', (o) => o.jobRole],
    ['Location', (o) => o.location],
    [
      'Total CTC',
      (o) =>
        o.ctc
          ? `${o.currency || 'INR'} ${Number(o.ctc).toLocaleString()}`
          : '—',
    ],
    [
      'Fixed Salary',
      (o) => (o.fixedSalary ? Number(o.fixedSalary).toLocaleString() : '—'),
    ],
    [
      'Variable Salary',
      (o) => (o.variableSalary ? Number(o.variableSalary).toLocaleString() : '0'),
    ],
    [
      'Joining Date',
      (o) =>
        o.joiningDate ? new Date(o.joiningDate).toLocaleDateString() : '—',
    ],
    ['Verification Status', (o) => o.verificationStatus],
    [
      'Fraud Score',
      (o) => (o.report ? `${o.report.fraudScore} / 100` : 'Official Issue'),
    ],
  ];

  return (
    <section className="bg-white border border-[#E5E5E5] rounded overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#171717]">
          Compare Selected Offers ({comparedOffers.length})
        </h2>
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-[#737373] hover:text-[#171717]"
        >
          Clear selection
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E5E5E5] bg-[#FAFAFA]">
              <th className="py-2.5 px-4 text-[#737373] font-medium">Attribute</th>
              {comparedOffers.map((o) => (
                <th key={o.offerId} className="py-2.5 px-4 font-semibold text-[#171717]">
                  {o.companyName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5E5]">
            {rows.map(([label, getter]) => (
              <tr key={label}>
                <td className="py-2.5 px-4 text-[#737373]">{label}</td>
                {comparedOffers.map((o) => (
                  <td key={`${o.offerId}-${label}`} className="py-2.5 px-4 text-[#171717]">
                    {getter(o)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
